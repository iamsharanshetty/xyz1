// lib/services/browserScraper.ts - COMPLETE FIX FOR TRIGGER.DEV
import puppeteer, { Browser, Page } from "puppeteer";
import { ContentParser, ParsedContent } from "./contentParser";
import { config } from "../config";
import { logger } from "@/lib/utils/logger";
import { getRandomUserAgent, STANDARD_HEADERS } from "@/lib/utils/userAgents";

export interface BrowserScrapedPage {
  url: string;
  title: string;
  content: string;
  parsedContent: ParsedContent;
  links: string[];
  qualityScore: number;
}

export interface ScrapingProgress {
  pagesScraped: number;
  totalPages: number;
  currentUrl: string;
  percentage: number;
  status: 'scraping' | 'processing' | 'completed' | 'failed';
}

export type ProgressCallback = (progress: ScrapingProgress) => void | Promise<void>;

interface QueueItem {
  url: string;
  priority: number;
}

class PriorityQueue {
  private items: QueueItem[] = [];

  enqueue(url: string, priority: number): void {
    this.items.push({ url, priority });
    this.items.sort((a, b) => b.priority - a.priority);
  }

  dequeue(): string | undefined {
    return this.items.shift()?.url;
  }

  isEmpty(): boolean {
    return this.items.length === 0;
  }

  get length(): number {
    return this.items.length;
  }
}

export class BrowserScraper {
  private visited: Set<string> = new Set();
  private maxPages: number;
  private baseUrl: string;
  private baseHostname: string;
  private contentParser: ContentParser;
  private minQualityScore: number = config.ingestion.minQualityScore;
  private browser: Browser | null = null;
  private onProgress?: ProgressCallback;
  private onPageScraped?: (page: any) => void | Promise<void>;

  // Regex for junk or bot-related paths that should be ignored
  private readonly junkPathRegex = /\/(captcha|botdetect|\.well-known|wp-login|wp-signup|wp-json|xmlrpc|admin|login|logout|cgi-bin|autodiscover|bin|dev|etc|lib|usr|var|tmp|private|backup|config|settings|secret|protected)\//i;

  // Regex to detect bot detection or captcha content
  private readonly botContentRegex = /(might be a robot|prove you're a human|complete the captcha|enable cookies|access denied|bot detection|detected unusual activity)/i;

  constructor(
    baseUrl: string,
    maxPages: number = config.ingestion.maxPages,
    onProgress?: ProgressCallback,
    onPageScraped?: (page: any) => void | Promise<void>
  ) {
    this.baseUrl = this.normalizeUrl(baseUrl);
    this.maxPages = maxPages;
    this.baseHostname = new URL(this.baseUrl).hostname.toLowerCase().replace("www.", "");
    this.contentParser = new ContentParser();
    this.onProgress = onProgress;
    this.onPageScraped = onPageScraped;
  }

  private normalizeUrl(url: string): string {
    try {
      const urlObj = new URL(url);
      return `${urlObj.protocol}//${urlObj.host}`;
    } catch (error) {
      throw new Error(`Invalid URL provided: ${url}`);
    }
  }

  private isValidUrl(url: string): boolean {
    try {
      const urlObj = new URL(url);
      const hostname = urlObj.hostname.toLowerCase().replace("www.", "");
      const pathname = urlObj.pathname.toLowerCase();

      const assetExtensions = /\.(png|jpg|jpeg|gif|svg|ico|css|js|pdf|zip|gz|mp4|mp3|wav|woff|woff2|ttf|eot)$/i;

      // Filter out junk paths and non-matching hostnames/assets
      return hostname === this.baseHostname &&
        !assetExtensions.test(pathname) &&
        !this.junkPathRegex.test(pathname);
    } catch {
      return false;
    }
  }

  /**
   * Calculate priority score for a URL
   */
  private getUrlPriority(url: string): number {
    const lowerUrl = url.toLowerCase();

    // Tier 1: Critical Business Info (10 points)
    if (
      lowerUrl.includes('/pricing') ||
      lowerUrl.includes('/about') ||
      lowerUrl.includes('/features') ||
      lowerUrl.includes('/product') ||
      lowerUrl.includes('/solutions') ||
      lowerUrl.includes('/contact') ||
      lowerUrl.includes('/services')
    ) {
      return 10;
    }

    // Tier 2: Helpful Support Info (5 points)
    if (
      lowerUrl.includes('/docs') ||
      lowerUrl.includes('/documentation') ||
      lowerUrl.includes('/support') ||
      lowerUrl.includes('/faq') ||
      lowerUrl.includes('/help') ||
      lowerUrl.includes('/careers') ||
      lowerUrl.includes('/jobs')
    ) {
      return 5;
    }

    // Tier 3: Low Priority (1 point)
    if (
      lowerUrl.includes('/blog') ||
      lowerUrl.includes('/news') ||
      lowerUrl.includes('/press') ||
      /\/\d{4}\//.test(lowerUrl)
    ) {
      return 1;
    }

    // Default Priority
    return 3;
  }

  /**
   * Initialize browser with proper environment detection
   */
  private async initBrowser(): Promise<Browser> {
    if (this.browser) {
      return this.browser;
    }

    const isProduction = process.env.NODE_ENV === "production";

    try {
      this.browser = await puppeteer.launch({
        headless: true,
        args: [
          "--no-sandbox",
          "--disable-setuid-sandbox",
          "--disable-dev-shm-usage",
        ],
      });

      logger.info(`Browser launched (${isProduction ? "production" : "local"})`);
    } catch (error) {
      logger.error("Failed to launch browser", { error });
      throw new Error(
        `Failed to initialize browser: ${error instanceof Error ? error.message : String(error)}`
      );
    }

    if (!this.browser) {
      throw new Error("Failed to launch browser");
    }

    return this.browser;
  }

  /**
   * Configure page with stealth settings
   */
  private async configurePage(page: Page): Promise<void> {
    await page.setBypassCSP(true);
    await page.setViewport({ width: 1920, height: 1080 });
    const userAgent = getRandomUserAgent();
    await page.setUserAgent(userAgent);

    await page.evaluateOnNewDocument(() => {
      Object.defineProperty(navigator, "webdriver", {
        get: () => false,
      });
    });

    await page.evaluateOnNewDocument(() => {
      (window.navigator as any).chrome = {
        runtime: {},
      };
    });

    // Advanced stealth overrides
    await page.evaluateOnNewDocument(() => {
      // Mask webdriver
      Object.defineProperty(navigator, 'webdriver', {
        get: () => false,
      });

      // Mask languages
      Object.defineProperty(navigator, 'languages', {
        get: () => ['en-US', 'en'],
      });

      // Mask plugins
      Object.defineProperty(navigator, 'plugins', {
        get: () => [1, 2, 3, 4, 5],
      });

      // Mock chrome object
      (window as any).chrome = {
        runtime: {},
        loadTimes: function () { },
        csi: function () { },
        app: {}
      };

      // Mask permissions
      const originalQuery = window.navigator.permissions.query;
      (window.navigator.permissions as any).query = (parameters: any) => (
        parameters.name === 'notifications' ?
          Promise.resolve({ state: Notification.permission }) :
          originalQuery(parameters)
      );

      // Mask Hardware Concurrency
      Object.defineProperty(navigator, 'hardwareConcurrency', {
        get: () => 4,
      });

      // Mask Device Memory
      Object.defineProperty(navigator, 'deviceMemory', {
        get: () => 8,
      });
    });

    await page.setExtraHTTPHeaders({
      ...STANDARD_HEADERS,
      "User-Agent": userAgent,
      "Referer": "https://www.google.com/",
    });
  }

  /**
   * Scrape a single page using Puppeteer with improved error handling
   */
  async scrapePage(url: string): Promise<BrowserScrapedPage | null> {
    if (this.visited.has(url) || this.visited.size >= this.maxPages) {
      return null;
    }

    this.visited.add(url);
    let page: Page | null = null;

    try {
      logger.debug("Fetching with browser", { url });

      const browser = await this.initBrowser();
      page = await browser.newPage();

      await this.configurePage(page);

      try {
        const response = await page.goto(url, {
          waitUntil: "networkidle2",
          timeout: config.scraping.browserTimeout,
        });

        // Check for SiteGround or similar protection pages
        const title = await page.title();
        const content = await page.content();

        if (content.includes('sgcaptcha') || content.includes('verify you are a human') || title.includes('Robot')) {
          logger.info("Detected protection page, waiting for challenge to resolve...", { url });
          // Wait up to 15 seconds for a potential automatic refresh or challenge completion
          await new Promise(resolve => setTimeout(resolve, 15000));

          // 🔄 AUTO-RELOAD STRATEGY
          // Some challenges require a manual reload to clear the "checking" state
          logger.info("Reloading page to clear potential challenge...", { url });
          try {
            await page.reload({ waitUntil: "networkidle2", timeout: 15000 });
          } catch (reloadError) {
            logger.warn("Reload failed or timed out", { url });
          }

          // Re-check after waiting
          const newTitle = await page.title();
          if (newTitle.includes('Robot')) {
            logger.warn("Still blocked after wait and reload", { url });
          }
        }

        // ✅ IMPROVED: Only skip if explicitly non-HTML.
        const contentType = response?.headers()?.["content-type"] || "";
        if (contentType && !contentType.includes("text/html") && !contentType.includes("application/xhtml+xml")) {
          logger.warn("Skipping non-HTML content", { url, contentType });
          return null;
        }
      } catch (navError) {
        logger.warn("Navigation timeout or error, but page may have loaded partially", {
          url,
          error: navError instanceof Error ? navError.message : String(navError)
        });
      }

      try {
        await page.evaluate(async () => {
          await new Promise<void>((resolve) => {
            let totalHeight = 0;
            const distance = 100;
            const timer = setInterval(() => {
              const scrollHeight = document.body.scrollHeight;
              window.scrollBy(0, distance);
              totalHeight += distance;

              if (totalHeight >= scrollHeight) {
                clearInterval(timer);
                resolve();
              }
            }, 100);
          });
        });
      } catch (evalError) {
        logger.warn("Scroll evaluation interrupted, likely due to navigation or context destruction", {
          url,
          error: evalError instanceof Error ? evalError.message : String(evalError)
        });
        // Continue anyway as the page might still have usable content or the new context might be valid
      }

      await Promise.race([
        page.waitForSelector("#root > *", { timeout: 30000 }).catch(() => null),
        page.waitForSelector("main", { timeout: 30000 }).catch(() => null),
        page.waitForFunction("document.body.innerText.length > 200", {
          timeout: 30000,
        }).catch(() => null),
        new Promise((resolve) => setTimeout(resolve, 20000)),
      ]);

      // Additional wait for dynamic content
      await new Promise((resolve) => setTimeout(resolve, 10000));

      const html = await page.content();
      logger.debug("Browser fetch complete", { url, htmlLength: html.length });
      const visibleText = await page.evaluate(
        () => document.body.innerText || document.body.textContent || ""
      );

      // ✅ CONTENT-BASED BOT DETECTION
      if (this.botContentRegex.test(visibleText)) {
        logger.warn("Bot detection content detected on page", { url });
        return null;
      }

      if (visibleText.length < 100) {
        logger.warn("Very little visible text", { url });
      }

      const links = await page.evaluate((baseHostname, junkRegexStr) => {
        const anchors = Array.from(document.querySelectorAll("a[href]"));
        const assetExtensions = /\.(png|jpg|jpeg|gif|svg|ico|css|js|pdf|zip|gz|mp4|mp3|wav|woff|woff2|ttf|eot)$/i;
        const junkRegex = new RegExp(junkRegexStr, 'i');

        return anchors
          .map((a) => (a as HTMLAnchorElement).href)
          .filter((href) => {
            try {
              const url = new URL(href);
              const hostname = url.hostname.toLowerCase().replace("www.", "");
              const pathname = url.pathname;
              const currentUrl = new URL(window.location.href);
              const isSamePageAnchor = url.origin === currentUrl.origin &&
                url.pathname === currentUrl.pathname &&
                url.hash.length > 0;

              return hostname === baseHostname &&
                !assetExtensions.test(pathname) &&
                !junkRegex.test(pathname) &&
                !isSamePageAnchor;
            } catch {
              return false;
            }
          });
      }, this.baseHostname, this.junkPathRegex.source);

      // Close page immediately after extracting links and html
      await page.close();
      page = null;

      logger.info(`Discovered ${links.length} potential links on page`, { url });

      const parsedContent = this.contentParser.parse(html, url);

      // ✅ ENHANCEMENT: Prepend Title and Meta-Description
      const metaContext = `Title: ${parsedContent.title}${parsedContent.description ? `\nDescription: ${parsedContent.description}` : ""}\n\n`;

      const parsedLength = parsedContent.mainContent.length;
      const visibleLength = visibleText.length;
      let fallbackUsed = false;

      if (visibleLength > parsedLength && (parsedLength < 500 || visibleLength > parsedLength * 2)) {
        logger.info("Using visible text fallback", { url, visibleLength, parsedLength });
        const cleanText = visibleText.replace(/\s+/g, " ").trim();
        parsedContent.mainContent = metaContext + cleanText;
        fallbackUsed = true;
      } else {
        if (!parsedContent.mainContent.includes(parsedContent.title)) {
          parsedContent.mainContent = metaContext + parsedContent.mainContent;
        }
      }

      // Update word count
      const words = parsedContent.mainContent.split(/\s+/).filter(w => w.length > 0);
      parsedContent.metadata.wordCount = words.length;

      const qualityScore = this.contentParser.calculateQualityScore(parsedContent);

      logger.info("Parsed page", {
        url,
        quality: qualityScore,
        words: parsedContent.metadata.wordCount,
        fallbackUsed
      });

      return {
        url,
        title: parsedContent.title,
        content: parsedContent.mainContent,
        parsedContent,
        links: links.filter((link) => !this.visited.has(link)),
        qualityScore,
      };
    } catch (error) {
      logger.error("Error scraping page", { url, error });
      return null;
    } finally {
      if (page) {
        try {
          await page.close();
        } catch (closeError) {
          logger.error("Error closing page", { url, error: closeError });
        }
      }
    }
  }

  /**
   * Emit progress update to callback if provided
   */
  private async emitProgress(
    pagesScraped: number,
    currentUrl: string,
    status: ScrapingProgress['status'] = 'scraping'
  ): Promise<void> {
    if (this.onProgress) {
      const percentage = Math.round((pagesScraped / this.maxPages) * 100);
      await this.onProgress({
        pagesScraped,
        totalPages: this.maxPages,
        currentUrl,
        percentage,
        status
      });
    }
  }


  /**
   * Scrape entire website using browser with priority queue
   */
  async scrapeWebsite(seedUrls: string[] = []): Promise<BrowserScrapedPage[]> {
    const pages: BrowserScrapedPage[] = [];
    const queue = new PriorityQueue();

    // Add seed URLs first if available
    if (seedUrls.length > 0) {
      logger.info(`Seeding browser scraper with ${seedUrls.length} URLs from sitemap`);
      for (const url of seedUrls) {
        if (this.isValidUrl(url)) {
          queue.enqueue(url, this.getUrlPriority(url));
        }
      }
    }

    // Always ensure base URL is in queue
    if (queue.isEmpty()) {
      queue.enqueue(this.baseUrl, this.getUrlPriority(this.baseUrl));
    }

    const inQueue = new Set<string>(seedUrls.length > 0 ? seedUrls : [this.baseUrl]);
    let skippedLowQuality = 0;

    try {
      await this.initBrowser();

      const CONCURRENCY = 2; // Be conservative with browser resources

      while (!queue.isEmpty() && pages.length < this.maxPages) {
        const batch: string[] = [];

        // Fill batch
        while (batch.length < CONCURRENCY && !queue.isEmpty() && (pages.length + batch.length) < this.maxPages) {
          const url = queue.dequeue();
          if (url) batch.push(url);
        }

        if (batch.length === 0) break;

        // Scrape concurrent pages in the batch
        await Promise.all(batch.map(async (url) => {
          // Add random delay to avoid hitting the server too hard/regularly (500ms - 2500ms)
          const delay = Math.floor(Math.random() * 2000) + 500;
          await new Promise(resolve => setTimeout(resolve, delay));

          if (!url) return;

          logger.info(`Processing page ${pages.length + 1}/${this.maxPages}`, { url });
          // No need to add to visited here, scrapePage will handle it safely

          try {
            const page = await this.scrapePage(url);
            if (page) {
              if (page.qualityScore >= this.minQualityScore) {
                pages.push(page);
                logger.debug("Added page", { url, quality: page.qualityScore });

                // Emit progress
                await this.emitProgress(pages.length, url, 'scraping');

                // Emit page for real-time processing
                if (this.onPageScraped) {
                  await this.onPageScraped(page);
                }

                for (const link of page.links) {
                  if (!inQueue.has(link) && !this.visited.has(link)) {
                    const priority = this.getUrlPriority(link);
                    queue.enqueue(link, priority);
                    inQueue.add(link);
                  }
                }
              } else {
                skippedLowQuality++;
              }
            }
          } catch (e) {
            logger.error("Failed to scrape page in batch", { url, error: e });
          }
        }));
      }

      await new Promise((resolve) =>
        setTimeout(resolve, config.scraping.pageWaitTime)
      );

      logger.info("Browser scraping complete", {
        pagesCollected: pages.length,
        pagesVisited: this.visited.size,
        skippedLowQuality,
      });

      return pages;
    } catch (error) {
      logger.error("Browser scraping failed", { error });
      // Emit failure progress
      await this.emitProgress(pages.length, this.baseUrl, 'failed');
      throw error;
    } finally {
      await this.closeBrowser();
    }
  }

  /**
   * Use the browser to discover sitemap URLs (bypasses most bot protection)
   */
  async discoverSitemapUrls(): Promise<string[]> {
    let page: Page | null = null;
    try {
      const browser = await this.initBrowser();
      page = await browser.newPage();
      await this.configurePage(page);

      const { fetchSitemapUrls } = await import("@/lib/utils/sitemap");
      return await fetchSitemapUrls(this.baseUrl, page);
    } catch (error) {
      logger.error("Failed to discover sitemaps via browser", { error });
      return [];
    } finally {
      if (page) {
        await page.close().catch(() => null);
      }
    }
  }

  /**
   * Close the browser instance
   */
  async closeBrowser(): Promise<void> {
    if (this.browser) {
      logger.info("Closing browser");
      await this.browser.close().catch((err) => {
        logger.error("Error closing browser", { error: err });
      });
      this.browser = null;
    }
  }

  getStats() {
    return {
      pagesScraped: this.visited.size,
      pagesVisited: this.visited.size,
      maxPages: this.maxPages,
      minQualityScore: this.minQualityScore,
    };
  }
}