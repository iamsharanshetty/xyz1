// app/api/v2/scraping/progress/[jobId]/route.ts
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { handleError } from "@/lib/errors/errorHandler";
import { logger } from "@/lib/utils/logger";
import { ValidationError } from "@/lib/errors/AppError";
import { isValidUUID } from "@/lib/utils/validation";
import { withRateLimit, scrapingProgressRateLimiter } from "@/lib/middleware/rateLimiter";

interface ScrapingProgressResponse {
    success: boolean;
    data?: {
        jobId: string;
        websiteUrl: string;
        agentId: string | null;
        totalPages: number;
        pagesScraped: number;
        pagesProcessed: number;
        percentage: number;
        status: 'pending' | 'scraping' | 'processing' | 'completed' | 'failed';
        error: string | null;
        createdAt: string;
        updatedAt: string;
        completedAt: string | null;
    };
    error?: string;
}

async function scrapingProgressGetHandler(
    request: NextRequest,
    { params }: { params: Promise<{ jobId: string }> }
): Promise<NextResponse<ScrapingProgressResponse>> {
    try {
        const { jobId } = await params;

        if (!jobId) {
            throw new ValidationError("Job ID is required");
        }

        // Validate UUID format to prevent malformed queries hitting the database
        if (!isValidUUID(jobId)) {
            throw new ValidationError("Invalid job ID format");
        }

        logger.debug("Fetching scraping progress", { jobId });

        const supabase = await createClient();

        // Get current user
        const {
            data: { user },
        } = await supabase.auth.getUser();

        if (!user) {
            throw new ValidationError("Unauthorized");
        }

        // Fetch progress from database
        const { data, error } = await supabase
            .from('scraping_progress')
            .select('*')
            .eq('job_id', jobId)
            .eq('user_id', user.id)
            .single();

        if (error) {
            if (error.code === 'PGRST116') {
                // Record not found — job either already completed (and was cleaned up)
                // or the jobId is stale. Either way, treat as completed so the banner hides.
                logger.debug("Progress record not found, treating as completed", { jobId });
                return NextResponse.json({
                    success: true,
                    data: {
                        jobId: jobId,
                        websiteUrl: '',
                        agentId: null,
                        totalPages: 0,
                        pagesScraped: 0,
                        pagesProcessed: 0,
                        percentage: 100,
                        status: 'completed' as const,
                        error: null,
                        createdAt: new Date().toISOString(),
                        updatedAt: new Date().toISOString(),
                        completedAt: new Date().toISOString(),
                    },
                });
            }
            throw new Error(`Database error: ${error.message}`);
        }

        const percentage = data.total_pages > 0
            ? Math.round(((data.pages_scraped + data.pages_processed) / (data.total_pages * 2)) * 100)
            : 0;

        // Cap at 99% if not completed to avoid confusion
        const finalPercentage = data.status === 'completed' ? 100 : Math.min(percentage, 99);

        logger.debug("Progress fetched successfully", {
            jobId,
            status: data.status,
            progress: `${data.pages_scraped}/${data.total_pages}`,
        });

        return NextResponse.json({
            success: true,
            data: {
                jobId: data.job_id,
                websiteUrl: data.website_url,
                agentId: data.agent_id,
                totalPages: data.total_pages,
                pagesScraped: data.pages_scraped,
                pagesProcessed: data.pages_processed,
                percentage: finalPercentage,
                status: data.status as 'pending' | 'scraping' | 'processing' | 'completed' | 'failed',
                error: data.error_message,
                createdAt: data.created_at,
                updatedAt: data.updated_at,
                completedAt: data.completed_at,
            },
        });
    } catch (error) {
        return handleError(error);
    }
}

export function GET(
    request: NextRequest,
    context: { params: Promise<{ jobId: string }> }
) {
    return withRateLimit(scrapingProgressRateLimiter, (req) =>
        scrapingProgressGetHandler(req, context)
    )(request);
}
