// jobs/ingest-website.ts - FINAL FIXED VERSION
import { task, logger } from "@trigger.dev/sdk/v3";
import { WebScraper } from "@/lib/services/scraper";
import { BrowserScraper, ProgressCallback } from "@/lib/services/browserScraper";
import { EmbeddingService } from "@/lib/services/embeddings";
import { DeduplicationService } from "@/lib/services/deduplication";
import { createServiceClient } from "@/lib/supabase/service";

export interface IngestWebsitePayload {
  url: string;
  maxPages?: number;
  useBrowser?: boolean;
  forceRefresh?: boolean;
  userId?: string;
  agentId?: string;
  earlyRedirect?: boolean;
  earlyRedirectThreshold?: number;
}

export interface IngestWebsiteResult {
  success: boolean;
  websiteUrl: string;
  pagesScraped: number;
  pagesProcessed: number;
  embeddingsCreated: number;
  skippedDuplicates: number;
  scraperUsed: "axios" | "puppeteer";
  duration: number;
  error?: string;
  deduplication: {
    uniquePages: number;
    duplicatesFound: number;
    duplicateRate: number;
  };
  [key: string]: unknown;
}

// Export the handler for direct execution
export const ingestWebsiteHandler = async (payload: IngestWebsitePayload, { ctx }: { ctx?: any } = {}): Promise<IngestWebsiteResult> => {
  const startTime = Date.now();
  const deduplicationService = new DeduplicationService();

  console.log("Starting website ingestion task", {
    url: payload.url,
  });

  try {
    const supabase = createServiceClient();
    logger.info("✓ Supabase service client created");

    // Create progress tracking record
    const progressId = `progress_${Date.now()}`;
    const { data: progressRecord, error: progressError } = await supabase
      .from('scraping_progress')
      .insert({
        job_id: ctx?.run?.id || progressId,
        website_url: payload.url,
        agent_id: payload.agentId,
        user_id: payload.userId,
        total_pages: payload.maxPages || 50,
        pages_scraped: 0,
        pages_processed: 0,
        status: 'pending',
      })
      .select()
      .single();

    if (progressError) {
      logger.warn("Failed to create progress record", { error: progressError });
    } else {
      logger.info("Progress tracking initialized", { progressId: progressRecord.id });
    }

    await logger.info("🔍 Step 1/4: Starting website scraping...");

    let pages;
    let scraperUsed: "axios" | "puppeteer";

    // Progress callback to update database
    const onProgress: ProgressCallback = async (progress) => {
      if (progressRecord) {
        console.log(`🔄 Updating progress: ${progress.pagesScraped}/${progress.totalPages} (${progress.percentage}%)`);

        const { error: updateError } = await supabase
          .from('scraping_progress')
          .update({
            pages_scraped: progress.pagesScraped,
            status: progress.status === 'scraping' ? 'scraping' : progress.status,
            updated_at: new Date().toISOString(),
          })
          .eq('id', progressRecord.id);

        if (updateError) {
          console.error('❌ Failed to update progress:', updateError);
        } else {
          console.log(`✅ Progress updated in DB: ${progress.pagesScraped}/${progress.totalPages}`);
        }

        logger.info(`Progress: ${progress.pagesScraped}/${progress.totalPages} pages (${progress.percentage}%)`);
      }
    };

    if (payload.useBrowser) {
      const browserScraper = new BrowserScraper(
        payload.url,
        payload.maxPages,
        onProgress
      );
      pages = await browserScraper.scrapeWebsite();
      scraperUsed = "puppeteer";
    } else {
      const scraper = new WebScraper(payload.url, payload.maxPages);
      pages = await scraper.scrapeWebsite();
      scraperUsed = "axios";

      // ✅ IMPROVED: Check for meaningful content, not just page count
      // SPAs often return 1 page (index.html) with no content via Axios
      const hasMeaningfulContent = pages && pages.some(p => p.content && p.content.length > 500);

      if (!pages || pages.length === 0 || !hasMeaningfulContent) {
        await logger.warn(
          "Insufficient content found with HTTP scraper (likely SPA), switching to browser..."
        );
        const browserScraper = new BrowserScraper(
          payload.url,
          payload.maxPages,
          onProgress
        );
        pages = await browserScraper.scrapeWebsite();
        scraperUsed = "puppeteer";
      }
    }

    if (!pages || pages.length === 0) {
      console.error("No content found on the website");
      throw new Error("No content found on the website");
    }

    console.log(`✅ Scraped ${pages.length} pages using ${scraperUsed}`);
    await logger.info(
      `✅ Scraped ${pages.length} pages using ${scraperUsed}`
    );

    console.log("🧠 Step 2/4: Generating embeddings...");
    await logger.info("🧠 Step 2/4: Generating embeddings...");

    // Update progress to processing status
    if (progressRecord) {
      await supabase
        .from('scraping_progress')
        .update({
          status: 'processing',
          pages_scraped: pages.length,
        })
        .eq('id', progressRecord.id);
    }

    const embeddingService = new EmbeddingService();
    await embeddingService.deleteWebsiteEmbeddings(payload.url, supabase);

    let processedPages = 0;
    let skippedDuplicates = 0;
    let totalEmbeddings = 0;
    const errors: string[] = [];

    for (let i = 0; i < pages.length; i++) {
      const page = pages[i];

      if (page.content.length < 30) {
        await logger.warn(`Skipping page with too little content (${page.content.length} chars): ${page.url}`);
        continue;
      }

      // Check for duplicates
      if (
        deduplicationService.isDuplicate(page.url, page.title, page.content)
      ) {
        skippedDuplicates++;
        await logger.info(`Skipping duplicate page: ${page.url}`);
        continue;
      }

      try {
        console.log(`Processing page ${i + 1}/${pages.length}: ${page.url}`);
        await logger.info(
          `Processing page ${i + 1}/${pages.length}: ${page.url}`
        );

        const result = await embeddingService.storeEmbeddings(
          payload.url,
          page.url,
          page.content,
          {
            title: page.title,
            scrapedAt: new Date().toISOString(),
          },
          supabase
        );

        totalEmbeddings += result.chunksSaved;
        processedPages++;
      } catch (error) {
        const errorMessage =
          error instanceof Error ? error.message : "Unknown error";
        errors.push(`Failed to process ${page.url}: ${errorMessage}`);
        await logger.error(`Error processing ${page.url}`, {
          error: errorMessage,
        });
      }

      // Update pages_processed in progress
      if (progressRecord) {
        await supabase
          .from('scraping_progress')
          .update({
            pages_processed: processedPages,
          })
          .eq('id', progressRecord.id);
      }
    }

    const duration = Date.now() - startTime;
    const dedupStats = deduplicationService.getStats();

    await logger.info("✅ Step 3/4: Embeddings generated successfully");
    await logger.info("🎉 Step 4/4: Task completed!");

    const result: IngestWebsiteResult = {
      success: true,
      websiteUrl: payload.url,
      pagesScraped: pages.length,
      pagesProcessed: processedPages,
      skippedDuplicates,
      embeddingsCreated: totalEmbeddings,
      scraperUsed: scraperUsed || "axios",
      duration,
      deduplication: dedupStats,
    };

    // ✅ Log Analytics Event
    try {
      const { AnalyticsService } = await import("@/lib/services/analytics");
      await AnalyticsService.logEvent("agent_created", {
        // simple session ID or just omit if not available in job
        userId: payload.userId,
        websiteUrl: payload.url,
        metadata: {
          pagesProcessed: processedPages,
          embeddingsCreated: totalEmbeddings,
          duration,
          scraperUsed,
        },
      }, true);
    } catch (logError) {
      // Don't fail the job if analytics fails
      logger.error("Failed to log analytics event", { error: logError });
    }

    // Mark progress as completed
    if (progressRecord) {
      await supabase
        .from('scraping_progress')
        .update({
          status: 'completed',
          pages_processed: processedPages,
          completed_at: new Date().toISOString(),
        })
        .eq('id', progressRecord.id);
    }

    logger.info("Website ingestion completed", result);

    return result;
  } catch (error) {
    const duration = Date.now() - startTime;
    const errorMessage =
      error instanceof Error ? error.message : "Unknown error";

    await logger.error("❌ Task failed", { error: errorMessage });

    const failureResult: IngestWebsiteResult = {
      success: false,
      websiteUrl: payload.url,
      pagesScraped: 0,
      pagesProcessed: 0,
      skippedDuplicates: 0,
      embeddingsCreated: 0,
      scraperUsed: "axios",
      duration,
      error: errorMessage,
      deduplication: {
        uniquePages: 0,
        duplicatesFound: 0,
        duplicateRate: 0,
      },
    };

    return failureResult;
  }
};

export const ingestWebsiteTask = task({
  id: "ingest-website",
  maxDuration: 1200,
  retry: {
    maxAttempts: 3,
    factor: 2,
    minTimeoutInMs: 1000,
    maxTimeoutInMs: 10000,
  },
  run: ingestWebsiteHandler,
});
