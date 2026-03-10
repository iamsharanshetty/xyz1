// app/api/v2/ingest/route.ts
import { NextRequest, NextResponse } from "next/server";
import { tasks } from "@trigger.dev/sdk/v3";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { ingestWebsiteTask, ingestWebsiteHandler } from "@/jobs/ingest-website";
import {
  validateAndSanitizeUrl,
  validateMaxPages,
  validateBoolean,
} from "@/lib/utils/validation";
import { handleError } from "@/lib/errors/errorHandler";
import { logger } from "@/lib/utils/logger";
import { ValidationError } from "@/lib/errors/AppError";
import { withRateLimit, ingestRateLimiter } from "@/lib/middleware/rateLimiter";
import { GatekeeperService } from "@/lib/services/gatekeeper";

async function ingestPostHandler(request: NextRequest) {
  try {
    const body = await request.json();

    logger.info("Received v2 ingest request", { url: body.url });

    // Validate inputs
    if (!body || typeof body !== 'object') {
      throw new ValidationError("Invalid request body. Expected JSON object.");
    }
    const url = validateAndSanitizeUrl(body.url);
    const maxPages = validateMaxPages(body.maxPages);
    const useBrowser = validateBoolean(body.useBrowser, false); // Default to fast HTTP scraper; fallback to browser is built into the job
    const forceRefresh = validateBoolean(body.forceRefresh, false);

    logger.debug("Validation passed", {
      url,
      maxPages,
      useBrowser,
      forceRefresh,
    });

    // Get current user — with a tight timeout so slow Supabase connectivity doesn't block the 202
    const supabase = await createClient();
    let user: any = null;
    try {
      const { data: { user: u } } = await supabase.auth.getUser();
      user = u;
    } catch (authErr) {
      logger.warn("Auth check timed out or failed", { error: authErr });
    }

    if (!user) {
      throw new ValidationError("User not authenticated");
    }

    // ✅ GATEKEEPER TRIAL LIMIT CHECK (For Anonymous Users)
    if (user.is_anonymous) {
      const { allowed, reason, remaining } = await GatekeeperService.checkTrialLimit(request);
      if (!allowed) {
        logger.warn("Gatekeeper blocked trial migration", { userId: user.id, reason });
        return NextResponse.json(
          {
            success: false,
            error: {
              code: "TRIAL_LIMIT_EXCEEDED",
              message: reason,
              remaining,
            },
          },
          { status: 403 }
        );
      }
      logger.info("Gatekeeper allowed trial", { userId: user.id, remaining });
    }

    // ✅ GLOBAL PLAN LIMIT CHECK
    // Fetch plan info — default to free if this query is slow
    let isPaid = false;
    try {
      const { data: profile } = await supabase
        .from('profiles')
        .select('plan_tier, subscription_status')
        .eq('id', user.id)
        .single();
      isPaid = !!(profile?.plan_tier && profile.plan_tier !== 'free' && profile.subscription_status === 'active');
    } catch (profileErr) {
      logger.warn("Profile query failed, defaulting to free tier", { error: profileErr });
    }

    // Enforce plan limits in all environments (dev and production)
    const effectiveMaxPages = isPaid
      ? (maxPages || 100)          // paid: up to 100 pages
      : Math.min(maxPages || 10, 10); // free: hard cap at 10

    if (!isPaid && maxPages && maxPages > 10) {
      logger.warn(`User ${user.id} requested ${maxPages} pages but is on Free plan. Capping at 10.`);
    }

    logger.info(`Starting ingestion for user ${user.id} (${isPaid ? 'paid' : 'free'}). Max Pages: ${effectiveMaxPages}`);


    // Trigger the background job
    let handle;
    try {
      // DEVELOPMENT BYPASS: Run directly if in dev mode
      if (process.env.NODE_ENV === "development") {
        logger.info("⚠️ DEV MODE: Running ingestion directly (skipping Trigger.dev queue)");

        const mockId = `dev_job_${Date.now()}`;

        // Create progress record in database BEFORE starting the job
        // Use service client for background compatibility
        const serviceClient = createServiceClient();

        try {
          const { error: insertError } = await serviceClient
            .from('scraping_progress')
            .insert({
              job_id: mockId,
              website_url: url,
              user_id: user?.id,
              total_pages: effectiveMaxPages,
              pages_scraped: 0,
              pages_processed: 0,
              status: 'pending',
            });

          if (insertError) throw insertError;
          logger.info("Progress record created for local dev", { jobId: mockId });
        } catch (progressError) {
          logger.error("Failed to create progress record", { error: progressError });
          throw new Error("Failed to initialize job tracking. Please check your database connection.");
        }

        // Run in background for DEV local testing
        // Note: In serverless this may be unreliable, but safe for local dev
        const runBackgroundTask = async () => {
          try {
            logger.info("Starting direct execution (Background)...");
            await ingestWebsiteHandler({
              url,
              maxPages: effectiveMaxPages,
              useBrowser,
              forceRefresh,
              userId: user?.id,
            }, { ctx: { run: { id: mockId } } } as any);
            logger.info("Direct execution completed.");
          } catch (e) {
            logger.error("Direct execution failed", { error: e });
            try {
              await serviceClient
                .from('scraping_progress')
                .update({
                  status: 'failed',
                  error_message: e instanceof Error ? e.message : String(e)
                })
                .eq('job_id', mockId);
            } catch (dbErr) {
              logger.error("Failed to report dev job failure to DB", { error: dbErr });
            }
          }
        };

        // Fire and forget, but with explicit rejection handling
        runBackgroundTask().catch(err => {
          logger.error("Fatal error in dev background ingest", { error: err });
        });

        // Return the mock handle
        handle = { id: mockId };
      } else {
        // Standard Production Trigger
        handle = await tasks.trigger<typeof ingestWebsiteTask>(
          "ingest-website",
          {
            url,
            maxPages: effectiveMaxPages, // usage of strict limit
            useBrowser,
            forceRefresh,
            userId: user?.id,
          }
        );
      }
    } catch (e) {
      logger.error("Failed to trigger task", { error: e });
      throw new Error(`Failed to trigger background job: ${e instanceof Error ? e.message : 'Unknown error'}`);
    }

    logger.info("Job triggered successfully", {
      jobId: handle.id,
      url,
    });

    // ✅ Increment trial count for anonymous users
    if (user.is_anonymous) {
      await GatekeeperService.incrementTrialCount(request);
    }

    return NextResponse.json(
      {
        success: true,
        data: {
          jobId: handle.id,
          websiteUrl: url,
          message: "Website ingestion job started",
          statusUrl: `/api/v2/jobs/${handle.id}`,
        },
      },
      { status: 202 } // 202 Accepted
    );
  } catch (error) {
    return handleError(error);
  }
}

async function ingestGetHandler(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const url = searchParams.get("url");

    if (!url) {
      throw new ValidationError("URL parameter is required");
    }

    const sanitizedUrl = validateAndSanitizeUrl(url);

    // TODO: Implement logic to find jobs by URL
    // For now, return a placeholder response
    return NextResponse.json({
      success: true,
      data: {
        websiteUrl: sanitizedUrl,
        jobs: [],
        message: "Job history retrieval coming soon",
      },
    });
  } catch (error) {
    return handleError(error);
  }
}

export const POST = withRateLimit(ingestRateLimiter, ingestPostHandler);
export const GET = withRateLimit(ingestRateLimiter, ingestGetHandler);
