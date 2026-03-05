// app/api/v2/jobs/[jobId]/route.ts
import { NextRequest, NextResponse } from "next/server";
import { runs } from "@trigger.dev/sdk/v3";
import { handleError } from "@/lib/errors/errorHandler";
import { logger } from "@/lib/utils/logger";
import { ValidationError } from "@/lib/errors/AppError";

// GET /api/v2/jobs/[jobId] - Get job status
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ jobId: string }> }
) {
  try {
    // ⚠️ CRITICAL: Await params first!
    const params = await context.params;
    const jobId = params.jobId;

    if (!jobId || typeof jobId !== 'string') {
      throw new ValidationError("Job ID is required and must be a string");
    }

    if (jobId.length < 5 || jobId.length > 100 || !/^[a-zA-Z0-9_\-]+$/.test(jobId)) {
      throw new ValidationError("Invalid Job ID format");
    }

    logger.info("Fetching job status", { jobId });

    // 1. Prioritize Database (scraping_progress)
    const { createClient } = await import("@/lib/supabase/server");
    const supabase = await createClient();

    const { data: progressData } = await supabase
      .from('scraping_progress')
      .select('pages_scraped, pages_processed, total_pages, status, error_message, created_at, updated_at, completed_at, output')
      .eq('job_id', jobId)
      .single();

    if (progressData) {
      // Map database status to expected response status
      const status = progressData.status;
      let progress = 0;

      if (progressData.total_pages > 0) {
        progress = Math.round(((progressData.pages_scraped + progressData.pages_processed) / (progressData.total_pages * 2)) * 100);
      }

      if (status === "completed") progress = 100;
      else if (progress >= 100) progress = 99;

      return NextResponse.json({
        success: true,
        data: {
          jobId,
          status,
          progress,
          pagesScraped: progressData.pages_scraped,
          pagesProcessed: progressData.pages_processed,
          createdAt: progressData.created_at,
          updatedAt: progressData.updated_at,
          completedAt: progressData.completed_at,
          result: progressData.output, // Using the new column
          error: progressData.error_message ? { message: progressData.error_message } : undefined
        }
      });
    }

    // 2. Fallback to Trigger.dev for non-dev jobs not found in DB
    if (jobId.startsWith("dev_job_")) {
      return NextResponse.json({
        success: false,
        error: { message: "Local Dev Job not found", code: "JOB_NOT_FOUND" },
      }, { status: 404 });
    }

    // Standard Trigger.dev retrieval... (rest of the code handles this)

    // Retrieve the job run details
    const run = await runs.retrieve(jobId);

    if (!run) {
      return NextResponse.json(
        {
          success: false,
          error: {
            message: "Job not found",
            code: "JOB_NOT_FOUND",
          },
        },
        { status: 404 }
      );
    }

    // Map Trigger.dev status to our status
    const statusMap: Record<string, string> = {
      PENDING: "pending",
      QUEUED: "pending",
      EXECUTING: "running",
      WAITING: "running",
      DEQUEUED: "running",
      COMPLETED: "completed",
      FAILED: "failed",
      SYSTEM_FAILURE: "failed",
      CRASHED: "failed",
      CANCELED: "canceled",
      EXPIRED: "failed",
      TIMED_OUT: "failed",
      DELAYED: "pending",
      PENDING_VERSION: "pending",
    };

    const status = statusMap[run.status] || "unknown";

    // Fetch real progress from scraping_progress table
    let progress = 0;
    let pagesScraped = 0;
    let pagesProcessed = 0;
    try {
      const { createClient } = await import("@/lib/supabase/server");
      const supabase = await createClient();

      // Try to get real progress from database
      const { data: progressData } = await supabase
        .from('scraping_progress')
        .select('pages_scraped, pages_processed, total_pages')
        .eq('job_id', jobId)
        .single();

      if (progressData && progressData.total_pages > 0) {
        // ✅ NEW FORMULA: 
        // Scraping is the first 50%, Processing is the next 50%
        // If scraping is done, we have 50% base.
        // Then we add (pages_processed / total_pages) * 50

        const scrapingProgress = Math.min((progressData.pages_scraped / progressData.total_pages) * 50, 50);

        // Processing progress depends on how many pages we actually scraped
        // If we only scraped 10 pages but total was 100, we normalize total_pages in the job script
        // But here, we just use pages_processed / pages_scraped (if scraped > 0)

        let processingProgress = 0;
        const totalToProcess = progressData.pages_scraped || progressData.total_pages;

        if (totalToProcess > 0) {
          processingProgress = Math.min((progressData.pages_processed / totalToProcess) * 50, 50);
        }

        // If status is "scraping", we only count scraping progress
        // If status is "processing", we count scraping (full 50%) + processing

        // Simpler approach:
        // Progress = (Scraped + Processed) / (Total * 2) * 100
        // This assumes Total is updated to match actual scraped count, which we did in the job script.

        progress = Math.round(((progressData.pages_scraped + progressData.pages_processed) / (progressData.total_pages * 2)) * 100);

        // Store counts for response
        pagesScraped = progressData.pages_scraped;
        pagesProcessed = progressData.pages_processed;

        // Cap at 99% if running, 100% if completed
        if (status === "completed") progress = 100;
        else if (progress >= 100) progress = 99;

        logger.debug("Real progress from database", {
          jobId,
          progress,
          stats: progressData
        });
      } else {
        // Fallback to basic progress estimation
        if (status === "running") {
          progress = 0; // Don't artificially inflate progress
        } else if (status === "completed") {
          progress = 100;
        }
      }
    } catch (error) {
      // Fallback if database query fails
      logger.warn("Failed to fetch real progress, using fallback", { error });
      if (status === "running") {
        progress = 0;
      } else if (status === "completed") {
        progress = 100;
      }
    }

    const response = {
      success: true,
      data: {
        jobId: run.id,
        status,
        progress,
        pagesScraped,
        pagesProcessed,
        createdAt: run.createdAt,
        updatedAt: run.updatedAt,
        ...(run.finishedAt && { completedAt: run.finishedAt }),
        ...(status === "completed" && run.output && { result: run.output }),
        ...(status === "failed" &&
          run.error && {
          error: {
            message: run.error.message,
            name: run.error.name,
            stackTrace: run.error.stackTrace,
          },
        }),
      },
    };

    return NextResponse.json(response);
  } catch (error) {
    logger.error("Error fetching job status", { error });
    return handleError(error);
  }
}

// DELETE /api/v2/jobs/[jobId] - Cancel job
export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ jobId: string }> }
) {
  try {
    // ⚠️ CRITICAL: Await params first!
    const params = await context.params;
    const jobId = params.jobId;

    if (!jobId) {
      throw new ValidationError("Job ID is required");
    }

    logger.info("Canceling job", { jobId });

    await runs.cancel(jobId);

    // ✅ Manually update status in our DB to ensure immediate feedback
    // even if the job takes a moment to stop
    try {
      const { createClient } = await import("@/lib/supabase/server");
      const supabase = await createClient();

      await supabase
        .from('scraping_progress')
        .update({
          status: 'failed',
          updated_at: new Date().toISOString(),
          error: 'Job canceled by user'
        })
        .eq('job_id', jobId);

      logger.info("Updated job status to canceled in DB", { jobId });
    } catch (dbError) {
      logger.warn("Failed to update job status in DB during cancellation", { error: dbError });
    }

    return NextResponse.json({
      success: true,
      data: {
        jobId,
        message: "Job canceled successfully",
      },
    });
  } catch (error) {
    logger.error("Error canceling job", { error });
    return handleError(error);
  }
}
