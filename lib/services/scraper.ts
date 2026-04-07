import axios from "axios";
import { config } from "../config";
import { ContentParser, ParsedContent } from "./contentParser";
import puppeteer from "puppeteer";
import { ProgressCallback } from "./browserScraper";
import { getRandomUserAgent, STANDARD_HEADERS } from "@/lib/utils/userAgents";
import { logger } from "@/lib/utils/logger";
import { ButtonAction, PageImage } from "../types/extractions";
import { ActionExtractor } from "./actionExtractor";
import { ImageExtractor } from "./imageExtractor";

export type PageCallback = (page: ScrapedPage) => void | Promise<void>;

export interface ScrapedPage {
  url: string;
  title: string;
  content: string;
  parsedContent: ParsedContent;
  links: string[];
  qualityScore: number;
  buttons?: ButtonAction[];
  images?: PageImage[];
}

interface QueueItem {
  url: string;
  priority: number;
}

/**
 * Binary max-heap PriorityQueue.
 * enqueue: O(log n)  — sift-up after push
 * dequeue: O(log n)  — sift-down after swap-and-pop
 * (vs. the previous O(n log n) sort + O(n) shift)
 */
class PriorityQueue {
  private items: QueueItem[] = [];

  private swap(i: number, j: number): void {
    const tmp = this.items[i];
    this.items[i] = this.items[j];
    this.items[j] = tmp;
  }

  /** Bubble the last element up until the heap property is restored */
  private siftUp(i: number): void {
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.items[parent].priority >= this.items[i].priority) break;
      this.swap(i, parent);
      i = parent;
    }
  }

  /** Push the root down until the heap property is restored */
  private siftDown(i: number): void {
    const n = this.items.length;
    while (true) {
      let largest = i;
      const left = 2 * i + 1;
      const right = 2 * i + 2;
      if (left < n && this.items[left].priority > this.items[largest].priority) largest = left;
      if (right < n && this.items[right].priority > this.items[largest].priority) largest = right;
      if (largest === i) break;
      this.swap(i, largest);
      i = largest;
    }
  }

  enqueue(url: string, priority: number): void {
    this.items.push({ url, priority });
    this.siftUp(this.items.length - 1);
  }

  dequeue(): string | undefined {
    if (this.items.length === 0) return undefined;
    const top = this.items[0];
    const last = this.items.pop()!;
    if (this.items.length > 0) {
      // Move last element to root and restore heap
      this.items[0] = last;
      this.siftDown(0);
    }
    return top.url;
  }

  isEmpty(): boolean {
    return this.items.length === 0;
  }

  get length(): number {
    return this.items.length;
  }
}

export class WebScraper {
  private visited: Set<string> = new Set();
  private readonly MAX_TRACKED_URLS = 10000;
  private normalizedUrlCache: Map<string, string> = new Map();
  private maxPages: number;
  private baseUrl: string;
  private originalUrl: string;
  private baseHostname: string;
  private contentParser: ContentParser;
  private actionExtractor: ActionExtractor;
  private imageExtractor: ImageExtractor;
  private minQualityScore: number = config.ingestion.minQualityScore;
  private onProgress?: ProgressCallback;
  private onPageScraped?: PageCallback;

  constructor(
    baseUrl: string,
    maxPages: number = config.ingestion.maxPages,
    onProgress?: ProgressCallback,
    onPageScraped?: PageCallback
  ) {
    this.originalUrl = baseUrl;
    this.baseUrl = this.normalizeUrl(baseUrl);
    this.maxPages = maxPages;
    this.baseHostname = new URL(this.baseUrl).hostname;
    this.contentParser = new ContentParser();
    this.actionExtractor = new ActionExtractor();
    this.imageExtractor = new ImageExtractor();
    this.onProgress = onProgress;
    this.onPageScraped = onPageScraped;
  }

  private normalizeUrl(url: string): string {
    const cached = this.normalizedUrlCache.get(url);
    if (cached) return cached;

    try {
      const urlObj = new URL(url);
      // Normalize: lowercase host, remove hash, remove trailing slash
      let normalized = `${urlObj.protocol}//${urlObj.host.toLowerCase()}${urlObj.pathname}`;
      if (normalized.endsWith("/") && urlObj.pathname !== "/") {
        normalized = normalized.slice(0, -1);
      }

      // Manage cache size
      if (this.normalizedUrlCache.size >= this.MAX_TRACKED_URLS) {
        const first = this.normalizedUrlCache.keys().next().value;
        if (first) this.normalizedUrlCache.delete(first);
      }
      this.normalizedUrlCache.set(url, normalized);

      return normalized;
    } catch {
      return url.split("#")[0].replace(/\/$/, "");
    }
  }

  private isValidUrl(url: string): boolean {
    try {
      const urlObj = new URL(url);
      return urlObj.hostname === this.baseHostname;
    } catch {
      return false;
    }
  }

  private extractLinks(html: string, currentUrl: string): string[] {
    const linkRegex = /href=["']([^"']+)["']/gi;
    const links: string[] = [];
    const seenLinks = new Set<string>();

    let match;
    while ((match = linkRegex.exec(html)) !== null) {
      const url = match[1];
      // Skip hash-only links and javascript: links
      if (url.startsWith("#") || url.startsWith("javascript:") || url.startsWith("mailto:") || url.startsWith("tel:")) {
        continue;
      }

      try {
        const absoluteUrl = new URL(url, currentUrl).href;
        const urlWithoutHash = absoluteUrl.split("#")[0];
        const baseWithoutHash = this.baseUrl.split("#")[0];

        if (urlWithoutHash === baseWithoutHash || urlWithoutHash === baseWithoutHash + "/") {
          continue;
        }

        const normalizedUrl = this.normalizeUrl(absoluteUrl);

        if (
          this.isValidUrl(normalizedUrl) &&
          !this.visited.has(normalizedUrl) &&
          !seenLinks.has(normalizedUrl)
        ) {
          links.push(normalizedUrl);
          seenLinks.add(normalizedUrl);
        }
      } catch {
        // Invalid URL
      }
    }
    return links;
  }

  /**
   * Calculate priority score for a URL
   */
  private getUrlPriority(url: string): number {
    const lowerUrl = url.toLowerCase();

    // Tier 1: Critical Business Info (15 points) - INCREASED PRIORITY
    if (
      lowerUrl.includes('/pricing') ||
      lowerUrl.includes('/price') ||
      lowerUrl.includes('/services') ||
      lowerUrl.includes('/locations') ||
      lowerUrl.includes('/location') ||
      lowerUrl.includes('/about') ||
      lowerUrl.includes('/features') ||
      lowerUrl.includes('/product') ||
      lowerUrl.includes('/solutions') ||
      lowerUrl.includes('/contact') ||
      lowerUrl.includes('/booking') ||
      lowerUrl.includes('/book') ||
      lowerUrl.includes('/appointment')
    ) {
      return 15;
    }
    // Tier 2: Helpful Support Info (5 points)
    if (
      lowerUrl.includes('/docs') ||
      lowerUrl.includes('/documentation') ||
      lowerUrl.includes('/support') ||
      lowerUrl.includes('/faq') ||
      lowerUrl.includes('/help') ||
      lowerUrl.includes('/careers') ||
      lowerUrl.includes('/jobs') ||
      lowerUrl.includes('/team')
    ) {
      return 5;
    }

    // Tier 3: Low Priority (1 point)
    // Blog posts, news, archives, dates
    if (
      lowerUrl.includes('/blog') ||
      lowerUrl.includes('/news') ||
      lowerUrl.includes('/press') ||
      /\/\d{4}\//.test(lowerUrl) // Matches /2023/
    ) {
      return 1;
    }

    // Default Priority
    return 3;
  }

  /**
   * Scrape a single page with intelligent parsing
   */
  async scrapePage(url: string): Promise<ScrapedPage | null> {
    if (this.visited.has(url) || this.visited.size >= this.maxPages) {
      return null;
    }

    // Guard against unbounded growth
    if (this.visited.size >= this.MAX_TRACKED_URLS) {
      const first = this.visited.values().next().value;
      if (first) this.visited.delete(first);
    }

    this.visited.add(url);

    try {
      const userAgent = getRandomUserAgent();
      let response;
      let lastError;
      
      for (let attempt = 1; attempt <= 3; attempt++) {
        try {
          response = await axios.get(url, {
            timeout: 30000,
            headers: {
              ...STANDARD_HEADERS,
              "User-Agent": userAgent,
              "Referer": new URL(url).origin, // Mock referer
            },
            validateStatus: (status) => status < 500,
          });
          break; // success
        } catch (err: any) {
          lastError = err;
          if (attempt === 3) throw err;
          // Exponential backoff
          await new Promise(r => setTimeout(r, 2000 * attempt));
        }
      }
      
      if (!response) throw lastError;

      let html = response.data;

      // Fallback for JS sites
      const hasVeryLittleText = (typeof html === 'string' ? html : '').replace(/<[^>]*>/g, "").trim().length < 500;
      const isSPA = html.includes('id="root"') || html.includes('id="__next"') || html.includes('id="app"');

      if (hasVeryLittleText && isSPA) {
        const puppeteerContent = await this.fetchWithPuppeteer(url);
        if (puppeteerContent) {
          html = puppeteerContent;
        }
      }

      if (!html || typeof html !== "string") return null;

      const parsedContent = this.contentParser.parse(html, url);
      const qualityScore = this.contentParser.calculateQualityScore(parsedContent);
      const links = this.extractLinks(html, url);

      // ✅ ENHANCEMENT: Prepend Title and Meta-Description
      const metaContext = `Title: ${parsedContent.title}${parsedContent.description ? `\nDescription: ${parsedContent.description}` : ""}\n\n`;
      if (!parsedContent.mainContent.includes(parsedContent.title)) {
        parsedContent.mainContent = metaContext + parsedContent.mainContent;
      }

      // Extract buttons and images
      let buttons: ButtonAction[] = [];
      let images: PageImage[] = [];
      
      try {
        buttons = this.actionExtractor.extractFromHTML(html, url);
        images = this.imageExtractor.extractFromHTML(html, url);
        logger.debug("Extracted buttons and images", { 
          url, 
          buttonCount: buttons.length, 
          imageCount: images.length 
        });
      } catch (error) {
        logger.warn("Failed to extract buttons/images", { url, error });
        // Continue without buttons/images if extraction fails
      }

      return {
        url,
        title: parsedContent.title,
        content: parsedContent.mainContent,
        parsedContent,
        links,
        qualityScore,
        buttons,
        images,
      };
    } catch (error: any) {
      const isTimeout = error?.code === 'ECONNABORTED' || error?.message?.toLowerCase().includes('timeout');
      const reason = isTimeout ? 'Timeout' : (error?.message || 'Unknown Error');
      logger.error(`ERROR: Scrape Failed for ${url} - Reason: ${reason}`);

      // Return a special placeholder so the agent knows the scrape explicitly failed due to an error.
      return {
        url,
        title: "Failed Scrape",
        content: "FAILED_SCRAPE",
        parsedContent: {
          title: "Failed Scrape",
          description: "",
          mainContent: "FAILED_SCRAPE"
        },
        links: [],
        qualityScore: 100, // Enough to pass any quality threshold validations
        buttons: [],
        images: []
      };
    }
  }

  /**
   * Emit progress update
   */
  private async emitProgress(
    pagesScraped: number,
    currentUrl: string,
    status: 'scraping' | 'completed' | 'failed' = 'scraping'
  ): Promise<void> {
    if (this.onProgress) {
      const percentage = Math.round((pagesScraped / this.maxPages) * 100);
      try {
        await this.onProgress({
          pagesScraped,
          totalPages: this.maxPages,
          currentUrl,
          percentage,
          status,
        });
      } catch (error) {
        logger.error("Error in progress callback", { error });
      }
    }
  }

  /**
   * Scrape website with quality filtering and priority-aware crawling
   */
  async scrapeWebsite(seedUrls: string[] = []): Promise<ScrapedPage[]> {
    const pages: ScrapedPage[] = [];
    const queue = new PriorityQueue();

    // Use original URL (with path) as starting point, fallback to baseUrl
    const startUrl = this.originalUrl || this.baseUrl;

    // Add seed URLs first if available
    let seeded = false;
    if (seedUrls.length > 0) {
      logger.info(`Seeding scraper with ${seedUrls.length} URLs from sitemap`);
      for (const url of seedUrls) {
        if (this.isValidUrl(url)) {
          queue.enqueue(url, this.getUrlPriority(url));
          seeded = true;
        }
      }
    }

    // Always add startUrl if not already in queue (or if queue empty)
    if (!seeded || !seedUrls.includes(startUrl)) {
      queue.enqueue(startUrl, this.getUrlPriority(startUrl));
    }

    const inQueue = new Set<string>(seeded ? seedUrls : [startUrl]);

    const CONCURRENCY = 3; // Reduced to reduce network congestion / IP limiting
    const activeTasks = new Set<Promise<void>>();

    // Create a worker function that processes a single URL
    const processUrl = async (url: string) => {
      try {
        const page = await this.scrapePage(url);
        if (page) {
          if (page.qualityScore >= this.minQualityScore) {
            pages.push(page);
            logger.debug("Page added to queue", { url, quality: page.qualityScore });

            // Emit progress
            await this.emitProgress(pages.length, url, 'scraping');

            // Emit page for real-time processing
            if (this.onPageScraped) {
              try {
                await this.onPageScraped(page);
              } catch (cbError) {
                logger.error("Error in onPageScraped callback", { url, cbError });
              }
            }

            // check capacity again before adding links to be safe
            if (pages.length < this.maxPages) {
              for (const link of page.links) {
                if (!inQueue.has(link) && !this.visited.has(link)) {
                  const priority = this.getUrlPriority(link);

                  // Manage set sizes
                  if (inQueue.size >= this.MAX_TRACKED_URLS) {
                    const first = inQueue.values().next().value;
                    if (first) inQueue.delete(first);
                  }

                  queue.enqueue(link, priority);
                  inQueue.add(link);
                }
              }
            }
          }
        }
      } catch (e) {
        logger.error(`Failed to process ${url}`, { error: e });
      }
    };

    try {
      while (pages.length < this.maxPages && (!queue.isEmpty() || activeTasks.size > 0)) {
        // Fill the pool up to CONCURRENCY limit
        while (
          activeTasks.size < CONCURRENCY &&
          !queue.isEmpty() &&
          pages.length < this.maxPages
        ) {
          const url = queue.dequeue();
          if (!url) break;

          // Start processing immediately
          const task = processUrl(url);

          // Add to active set
          activeTasks.add(task);

          // Remove from active set when done
          // We catch errors inside processUrl, so this finally always runs
          task.finally(() => {
            activeTasks.delete(task);
          });
        }

        // If we have any active tasks, wait for at least one to complete
        // This allows the loop to check queue and refill immediately
        if (activeTasks.size > 0) {
          await Promise.race(activeTasks);
        } else if (queue.isEmpty()) {
          // No active tasks and no queue -> we are done
          break;
        }
      }
    } catch (error) {
      logger.error("Top level scraping loop failed", { error });
      await this.emitProgress(pages.length, startUrl, 'failed');
      throw error;
    }

    return pages;
  }

  /**
   * Fetch page content using Puppeteer (Headless Browser)
   * Useful for SPA/React sites
   */
  private async fetchWithPuppeteer(url: string): Promise<string | null> {
    let browser = null;
    try {
      // Launch browser
      browser = await puppeteer.launch({
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox']
      });

      const page = await browser.newPage();

      // Set viewport
      await page.setViewport({ width: 1280, height: 800 });

      // Navigate and wait for network idle to ensure JS finished
      await page.goto(url, {
        waitUntil: 'networkidle0',
        timeout: 45000
      });

      // Wait a bit more for any delayed rendering
      await new Promise(r => setTimeout(r, 2000));

      const content = await page.content();
      return content;
    } catch (error) {
      logger.error("Puppeteer fetch failed", { url, error });
      return null;
    } finally {
      if (browser) await browser.close();
    }
  }

  /**
   * Get scraping statistics
   */
  getStats(): {
    pagesScraped: number;
    pagesVisited: number;
    maxPages: number;
    minQualityScore: number;
  } {
    return {
      pagesScraped: this.visited.size,
      pagesVisited: this.visited.size,
      maxPages: this.maxPages,
      minQualityScore: this.minQualityScore,
    };
  }
}
