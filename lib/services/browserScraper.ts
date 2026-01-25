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
   * Initialize browser with proper environment detection
   * FIXED: Simplified for Trigger.dev v3 with Puppeteer extension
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
      // ✅ Use standard puppeteer.launch for both local and production
      // The Trigger.dev Puppeteer extension handles the environment in production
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
    // Ignore HTTPS errors
    await page.setBypassCSP(true);

    // Set a realistic viewport
    await page.setViewport({ width: 1920, height: 1080 });

    // Set a realistic user agent
    await page.setUserAgent(
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
    );

    // Remove webdriver flag
    await page.evaluateOnNewDocument(() => {
      Object.defineProperty(navigator, "webdriver", {
        get: () => false,
      });
    });

    // Add realistic browser properties
    await page.evaluateOnNewDocument(() => {
      (window.navigator as any).chrome = {
        runtime: {},
      };
    });

    // Set extra headers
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

      // Configure page with stealth settings
      await this.configurePage(page);

      // Navigate with longer timeout and better wait condition for SPAs
      try {
        await page.goto(url, {
          waitUntil: "networkidle2", // Ensure SPA content is loaded
          timeout: config.scraping.browserTimeout,
        });
      } catch (navError) {
        logger.warn("Navigation timeout, but page may have loaded partially", {
          url,
        });
      }

      // ✅ NEW: Scroll to bottom to trigger lazy loading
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

      // Wait for content with better SPA support
      await Promise.race([
        page.waitForSelector("#root > *", { timeout: 15000 }).catch(() => null),
        page.waitForSelector("main", { timeout: 15000 }).catch(() => null),
        page.waitForFunction("document.body.innerText.length > 500", {
          timeout: 15000,
        }).catch(() => null),
        new Promise((resolve) => setTimeout(resolve, 8000)),
      ]);

      // Additional wait for dynamic content
      await new Promise((resolve) => setTimeout(resolve, 2000));

      // Get the HTML after JavaScript execution
      const html = await page.content();

      logger.debug("Browser fetch complete", { url, htmlLength: html.length });

      // Extract visible text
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

      // Extract all links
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

      // Close the page before processing content
      await page.close();
      page = null; // Clear reference

      logger.info(`Discovered ${links.length} potential links on page`, { url });

      // Parse content
      const parsedContent = this.contentParser.parse(html, url);

      // If parsing failed, use visible text directly
      if (parsedContent.metadata.wordCount === 0 && visibleText.length > 100) {
        logger.debug(
          "HTML parsing returned 0 words, using visible text directly",
          { url }
        );

        const cleanText = visibleText.replace(/\s+/g, " ").trim();
        const words = cleanText.split(/\s+/).filter((w) => w.length > 0);

        parsedContent.mainContent = cleanText;
        parsedContent.metadata.wordCount = words.length;
        parsedContent.metadata.uniqueWordRatio =
          new Set(words.map((w) => w.toLowerCase())).size / words.length;

        logger.debug("Using visible text", { url, wordCount: words.length });
      }

      const qualityScore =
        this.contentParser.calculateQualityScore(parsedContent);

      logger.info("Parsed page", {
        url,
        quality: qualityScore,
        words: parsedContent.metadata.wordCount,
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
      // CRITICAL: Always close the page, even if errors occurred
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
   * Scrape entire website using browser
   */
  async scrapeWebsite(): Promise<BrowserScrapedPage[]> {
    const pages: BrowserScrapedPage[] = [];
    const queue: string[] = [this.baseUrl];
    const inQueue = new Set<string>([this.baseUrl]);
    let skippedLowQuality = 0;

    try {
      // Initialize browser at the start
      await this.initBrowser();

      while (queue.length > 0 && pages.length < this.maxPages) {
        const url = queue.shift();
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

              // Add new links to queue
              for (const link of page.links) {
                if (!inQueue.has(link) && !this.visited.has(link)) {
                  queue.push(link);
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
          // Continue with next page instead of failing entire operation
        }

        // Rate limiting between pages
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
      // CRITICAL: Always close the browser, even if errors occurred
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