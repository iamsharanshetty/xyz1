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

  logger.info("Starting website ingestion task", {
    url: payload.url,
  });

  // ✅ VALIDATION: URL security and format
  try {
    const { validateAndSanitizeUrl } = await import("@/lib/utils/validation");
    validateAndSanitizeUrl(payload.url);
  } catch (urlErr: any) {
    logger.error("Invalid ingestion URL", { url: payload.url, error: urlErr.message });
    return {
      success: false,
      websiteUrl: payload.url,
      pagesScraped: 0,
      pagesProcessed: 0,
      embeddingsCreated: 0,
      skippedDuplicates: 0,
      scraperUsed: "axios",
      duration: 0,
      error: `Invalid URL: ${urlErr.message}`,
      deduplication: { uniquePages: 0, duplicatesFound: 0, duplicateRate: 0 }
    };
  }

  const supabase = createServiceClient();
  let progressRecord: any = null;

  try {
    logger.info("✓ Supabase service client created");

    // Create or update progress tracking record (upsert to avoid race condition)
    const jobId = ctx?.run?.id || `progress_${Date.now()}`;
    const { data: createdRecord, error: progressError } = await supabase
      .from('scraping_progress')
      .upsert({
        job_id: jobId,
        website_url: payload.url,
        agent_id: payload.agentId,
        user_id: payload.userId,
        total_pages: payload.maxPages || 50,
        pages_scraped: 0,
        pages_processed: 0,
        status: 'pending',
      }, { onConflict: 'job_id' })
      .select()
      .single();

    progressRecord = createdRecord;

    if (progressError) {
      logger.warn("Failed to create progress record", { error: progressError });
    } else {
      logger.info("Progress tracking initialized", { progressId: progressRecord.id });
    }

    await logger.info("🔍 Step 1/4: Starting website data extraction...");

    let pages: any[] = [];
    let scraperUsed: "axios" | "puppeteer" = "axios";

    // Progress callback to update database
    const onProgress: ProgressCallback = async (progress) => {
      if (progressRecord) {
        // Log locally but only update DB occasionally to save calls? 
        // Actually for Trigger.dev duration, DB calls are fine.
        logger.debug(`🔄 Updating progress: ${progress.pagesScraped}/${progress.totalPages} (${progress.percentage}%)`);

        const { error: updateError } = await supabase
          .from('scraping_progress')
          .update({
            pages_scraped: progress.pagesScraped,
            status: progress.status === 'scraping' ? 'scraping' : progress.status,
            updated_at: new Date().toISOString(),
          })
          .eq('id', progressRecord.id);

        if (updateError) {
          logger.error('❌ Failed to update progress:', { updateError });
        }
      }
    };

    // 🔍 Step 0: Try to fetch sitemap via HTTP for fast URL discovery
    let sitemapUrls: string[] = [];
    try {
      const { fetchSitemapUrls } = await import("@/lib/utils/sitemap");
      sitemapUrls = await fetchSitemapUrls(payload.url);
    } catch (e) {
      logger.warn("Sitemap fetch failed (likely 403 or network error)", { error: e });
    }
    // Note: If sitemapUrls is still empty and useBrowser=true, browser-based sitemap
    // discovery happens inside the useBrowser block below using the SAME browser instance.

    const totalEmbeddingsRef = { count: 0 };
    const processedPagesRef = { count: 0 };
    const embeddingService = new EmbeddingService();
    const deduplicationService = new DeduplicationService();

    // ✅ PIPELINE CALLBACK: Process page immediately after it's scraped
    const onPageScraped = async (page: any) => {
      try {
        // 🛑 Check for cancellation
        if (ctx?.signal?.aborted) {
          logger.warn("Job canceled, skipping page processing", { url: page.url });
          return;
        }

        if (page?.content !== "FAILED_SCRAPE" && (!page?.content || typeof page.content !== "string" || page.content.length < 30)) {
          await logger.warn(`Skipping page with too little or invalid content: ${page?.url}`);
          return;
        }

        // Check for duplicates
        if (deduplicationService.isDuplicate(page.url, page.title, page.content)) {
          logger.debug(`Skipping duplicate page: ${page.url}`);
          return;
        }

        try {
          logger.info(`🔄 Pipelined Embedding: ${page.url}`);
          const result = await embeddingService.storeEmbeddings(
            payload.url,
            page.url,
            page.content,
            {
              title: page.title,
              scrapedAt: new Date().toISOString(),
              buttons: page.buttons || [],
              images: page.images || [],
            },
            supabase
          );

          totalEmbeddingsRef.count += result.chunksSaved;
          processedPagesRef.count++;

          // Update progress in DB in real-time
          if (progressRecord) {
            await supabase
              .from('scraping_progress')
              .update({
                pages_processed: processedPagesRef.count,
                updated_at: new Date().toISOString(),
              })
              .eq('id', progressRecord.id);
          }
        } catch (error) {
          logger.error(`Failed to process ${page.url} in pipeline`, { error });
        }
      } catch (fatalError) {
        logger.error(`Fatal error inside onPageScraped pipeline handler for ${page?.url}`, { error: fatalError });
      }
    };

    // Scrapers will use the shared variables defined above

    // Delete old embeddings first to avoid confusion
    await embeddingService.deleteWebsiteEmbeddings(payload.url, supabase);

    if (payload.useBrowser) {
      // ✅ Create ONE browser instance reused for both sitemap discovery AND scraping.
      // Previously: sitemap discovery closed browser, then scraping opened a SECOND browser (~15s wasted).
      const browserScraper = new BrowserScraper(
        payload.url,
        payload.maxPages,
        onProgress,
        onPageScraped
      );

      // 🔍 Browser-based sitemap discovery (only if HTTP sitemap failed)
      if (sitemapUrls.length === 0) {
        try {
          logger.info("Sitemap fetch returned 0 URLs, trying browser-based discovery (same browser instance)...");
          sitemapUrls = await browserScraper.discoverSitemapUrls();
          // NOTE: Do NOT call closeBrowser() here — the browser stays alive for scraping below

          if (sitemapUrls.length > 0) {
            logger.info(`Found ${sitemapUrls.length} URLs in sitemap via browser`);
            if (progressRecord && sitemapUrls.length > (payload.maxPages || 50)) {
              const newTotal = sitemapUrls.length;
              await supabase
                .from('scraping_progress')
                .update({ total_pages: newTotal })
                .eq('id', progressRecord.id);
              logger.info(`Updated total_pages to ${newTotal} based on browser sitemap`);
            }
          }
        } catch (browserError) {
          logger.warn("Browser sitemap discovery failed, continuing with base URL", { error: browserError });
        }
      }

      // 🔍 Main scrape — reuses the already-warm browser from sitemap step
      pages = await browserScraper.scrapeWebsite(sitemapUrls);
      scraperUsed = "puppeteer";
    } else {
      const scraper = new WebScraper(
        payload.url,
        payload.maxPages,
        onProgress,
        onPageScraped // Pass real-time callback
      );
      pages = await scraper.scrapeWebsite(sitemapUrls);
      scraperUsed = "axios";

      // Fallback logic remains basically the same but also uses callback
      const isBotProtectionPage = (content: string) => {
        const lower = content.toLowerCase();
        return lower.includes('sgcaptcha') ||
          lower.includes('verify you are a human') ||
          lower.includes('robot check') ||
          lower.includes('cloudflare') ||
          lower.includes('ddos protection');
      };

      const hasMeaningfulContent = pages && pages.some(p =>
        p.content && p.content.length > 500 && !isBotProtectionPage(p.content)
      );

      // ✅ Always fall back to browser when HTTP scraper returns bot-blocked / empty content
      if (!pages || pages.length === 0 || !hasMeaningfulContent) {
        await logger.warn(
          "Insufficient content found with fast extraction, auto-switching to deep extraction..."
        );
        const browserScraper = new BrowserScraper(
          payload.url,
          payload.maxPages,
          onProgress,
          onPageScraped
        );
        pages = await browserScraper.scrapeWebsite(sitemapUrls);
        scraperUsed = "puppeteer";
      }
    }

    if (!pages || pages.length === 0) {
      logger.error("Data extraction restricted or blocked. No meaningful content could be extracted.");
      throw new Error("Data extraction restricted or blocked. No meaningful content could be extracted.");
    }

    logger.info(`✅ Learned and Indexed ${pages.length} pages using ${scraperUsed}`);
    await logger.info(
      `✅ Learned and Indexed ${pages.length} pages using ${scraperUsed}`
    );

    const processedPages = processedPagesRef.count;
    const totalEmbeddings = totalEmbeddingsRef.count;
    const skippedDuplicates = pages.length - processedPages;

    const duration = Date.now() - startTime;
    const dedupStats = deduplicationService.getStats();

    await logger.info("✅ Step 3/4: Embeddings generated successfully");
    await logger.info("🎉 Step 4/4: Task completed!");

    // ✅ Final status update
    if (progressRecord) {
      const finalResult: IngestWebsiteResult = {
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

      await supabase
        .from('scraping_progress')
        .update({
          status: 'completed',
          updated_at: new Date().toISOString(),
          completed_at: new Date().toISOString(),
          pages_processed: processedPages, // Ensure final count is accurate
          output: finalResult as any, // Store JSON result
        })
        .eq('id', progressRecord.id);
    }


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
      logger.error("Failed to log analytics event", { error: logError });
    }

    logger.info("Website ingestion completed", result);

    return result;
  } catch (error) {
    const duration = Date.now() - startTime;
    const errorMessage = error instanceof Error ? error.message : "Unknown error";

    await logger.error("❌ Task failed", { error: errorMessage });

    // Mark progress as failed
    if (progressRecord) {
      await supabase
        .from('scraping_progress')
        .update({
          status: 'failed',
          updated_at: new Date().toISOString(),
          error_message: errorMessage
        })
        .eq('id', progressRecord.id);
    }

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
  machine: "medium-2x", // upgraded to medium-2x for puppeteer performance
  maxDuration: 3600,
  retry: {
    maxAttempts: 3,
    factor: 2,
    minTimeoutInMs: 1000,
    maxTimeoutInMs: 10000,
  },
  run: ingestWebsiteHandler,
});
