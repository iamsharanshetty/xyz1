// lib/services/browserScraper.ts - COMPLETE FIX FOR TRIGGER.DEV
import puppeteer, { Browser, Page } from "puppeteer";
import { ContentParser, ParsedContent } from "./contentParser";
import { config } from "../config";
import { logger } from "@/lib/utils/logger";

export interface BrowserScrapedPage {
  url: string;
  title: string;
  content: string;
  parsedContent: ParsedContent;
  links: string[];
  qualityScore: number;
}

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

  constructor(baseUrl: string, maxPages: number = config.ingestion.maxPages) {
    this.baseUrl = this.normalizeUrl(baseUrl);
    this.maxPages = maxPages;
    this.baseHostname = new URL(this.baseUrl).hostname.replace("www.", "");
    this.contentParser = new ContentParser();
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
      const hostname = urlObj.hostname.replace("www.", "");
      return hostname === this.baseHostname;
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

    console.log("🚀 Launching browser...");

    const isProduction = process.env.NODE_ENV === "production";

    console.log("Environment:", {
      isProduction,
      nodeEnv: process.env.NODE_ENV
    });

    try {
      this.browser = await puppeteer.launch({
        headless: true,
        args: [
          "--no-sandbox",
          "--disable-setuid-sandbox",
          "--disable-dev-shm-usage",
        ],
      });

      console.log(`✅ Browser launched (${isProduction ? "production" : "local"})`);
    } catch (error) {
      console.error("❌ Failed to launch browser:", error);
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
    await page.setUserAgent(
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
    );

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

    await page.setExtraHTTPHeaders({
      "Accept-Language": "en-US,en;q=0.9",
      Accept:
        "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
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
        await page.goto(url, {
          waitUntil: "networkidle2",
          timeout: config.scraping.browserTimeout,
        });
      } catch (navError) {
        logger.warn("Navigation timeout, but page may have loaded partially", {
          url,
        });
      }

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

      await Promise.race([
        page.waitForSelector("#root > *", { timeout: 15000 }).catch(() => null),
        page.waitForSelector("main", { timeout: 15000 }).catch(() => null),
        page.waitForFunction("document.body.innerText.length > 500", {
          timeout: 15000,
        }).catch(() => null),
        new Promise((resolve) => setTimeout(resolve, 8000)),
      ]);

      await new Promise((resolve) => setTimeout(resolve, 2000));

      const html = await page.content();
      logger.debug("Browser fetch complete", { url, htmlLength: html.length });

      const visibleText = await page.evaluate(
        () => document.body.innerText || document.body.textContent || ""
      );

      logger.debug("Visible text extracted", {
        url,
        textLength: visibleText.length,
      });

      if (visibleText.length < 100) {
        logger.warn(
          "Very little visible text - page may not have loaded properly",
          { url }
        );
      }

      const links = await page.evaluate((baseHostname) => {
        const anchors = Array.from(document.querySelectorAll("a[href]"));
        return anchors
          .map((a) => (a as HTMLAnchorElement).href)
          .filter((href) => {
            try {
              const url = new URL(href);
              const hostname = url.hostname.replace("www.", "");
              return hostname === baseHostname;
            } catch {
              return false;
            }
          });
      }, this.baseHostname);

      await page.close();
      page = null;

      logger.info(`Discovered ${links.length} potential links on page`, { url });

      const parsedContent = this.contentParser.parse(html, url);

      // Check if parsed content is significantly poor compared to visible text
      // This handles cases where Readability/Cheerio fails on SPA apps but innerText is good
      const parsedLength = parsedContent.mainContent.length;
      const visibleLength = visibleText.length;
      const shouldUseVisibleText =
        (parsedContent.metadata.wordCount < 50 && visibleLength > 200) ||
        (parsedLength < visibleLength * 0.4 && visibleLength > 500);

      if (shouldUseVisibleText) {
        logger.info(
          "Parsed content poor, using visible text fallback",
          {
            url,
            parsedWords: parsedContent.metadata.wordCount,
            detailedStats: { parsedLength, visibleLength }
          }
        );

        const cleanText = visibleText.replace(/\s+/g, " ").trim();
        const words = cleanText.split(/\s+/).filter((w) => w.length > 0);

        parsedContent.mainContent = cleanText;
        parsedContent.metadata.wordCount = words.length;
        parsedContent.metadata.uniqueWordRatio =
          new Set(words.map((w) => w.toLowerCase())).size / words.length;
      }

      const qualityScore =
        this.contentParser.calculateQualityScore(parsedContent);

      logger.info("Parsed page", {
        url,
        quality: qualityScore,
        words: parsedContent.metadata.wordCount,
        fallbackUsed: shouldUseVisibleText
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
   * Scrape entire website using browser with priority queue
   */
  async scrapeWebsite(): Promise<BrowserScrapedPage[]> {
    const pages: BrowserScrapedPage[] = [];
    const queue = new PriorityQueue();
    queue.enqueue(this.baseUrl, this.getUrlPriority(this.baseUrl));

    const inQueue = new Set<string>([this.baseUrl]);
    let skippedLowQuality = 0;

    try {
      await this.initBrowser();

      while (!queue.isEmpty() && pages.length < this.maxPages) {
        const url = queue.dequeue();
        if (!url) break;

        logger.info(`Processing page ${pages.length + 1}/${this.maxPages}`, {
          url,
        });

        try {
          const page = await this.scrapePage(url);

          if (page) {
            if (page.qualityScore >= this.minQualityScore) {
              pages.push(page);
              logger.debug("Added page", { url, quality: page.qualityScore });

              for (const link of page.links) {
                if (!inQueue.has(link) && !this.visited.has(link)) {
                  const priority = this.getUrlPriority(link);
                  queue.enqueue(link, priority);
                  inQueue.add(link);
                }
              }
            } else {
              skippedLowQuality++;
              logger.debug("Skipped page (low quality)", {
                url,
                quality: page.qualityScore,
              });
            }
          }
        } catch (error) {
          logger.error("Error scraping page", { url, error });
        }

        await new Promise((resolve) =>
          setTimeout(resolve, config.scraping.pageWaitTime)
        );
      }

      logger.info("Browser scraping complete", {
        pagesCollected: pages.length,
        pagesVisited: this.visited.size,
        skippedLowQuality,
      });

      return pages;
    } catch (error) {
      logger.error("Browser scraping failed", { error });
      throw error;
    } finally {
      await this.closeBrowser();
    }
  }

  /**
   * Close the browser instance
   */
  async closeBrowser(): Promise<void> {
    if (this.browser) {
      console.log("🔒 Closing browser...");
      await this.browser.close().catch((err) => {
        console.error("Error closing browser:", err);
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