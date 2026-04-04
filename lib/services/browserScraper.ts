// lib/services/browserScraper.ts - COMPLETE FIX FOR TRIGGER.DEV
import puppeteer, { Browser, Page } from "puppeteer";
import { ContentParser, ParsedContent } from "./contentParser";
import { config } from "../config";
import { logger } from "@/lib/utils/logger";
import { getRandomUserAgent, STANDARD_HEADERS } from "@/lib/utils/userAgents";
import { ButtonAction, PageImage } from "../types/extractions";
import { ActionExtractor } from "./actionExtractor";
import { ImageExtractor } from "./imageExtractor";

export interface BrowserScrapedPage {
  url: string;
  title: string;
  content: string;
  parsedContent: ParsedContent;
  links: string[];
  qualityScore: number;
  buttons?: ButtonAction[];
  images?: PageImage[];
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

/**
 * Binary max-heap PriorityQueue.
 * enqueue: O(log n) — siftUp after push
 * dequeue: O(log n) — siftDown after swap-and-pop
 */
class PriorityQueue {
  private items: QueueItem[] = [];

  private swap(i: number, j: number): void {
    const tmp = this.items[i];
    this.items[i] = this.items[j];
    this.items[j] = tmp;
  }

  private siftUp(i: number): void {
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.items[parent].priority >= this.items[i].priority) break;
      this.swap(i, parent);
      i = parent;
    }
  }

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

export class BrowserScraper {
  private visited: Set<string> = new Set();
  private priorityCache: Map<string, number> = new Map();
  private readonly MAX_TRACKED_URLS = 10000;
  private normalizedUrlCache: Map<string, string> = new Map();
  private maxPages: number;
  private baseUrl: string;
  private baseHostname: string;
  private contentParser: ContentParser;
  private actionExtractor: ActionExtractor;
  private imageExtractor: ImageExtractor;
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
      let normalized = `${urlObj.protocol}//${urlObj.host.toLowerCase()}${urlObj.pathname}`;
      if (normalized.endsWith("/") && urlObj.pathname !== "/") {
        normalized = normalized.slice(0, -1);
      }

      if (this.normalizedUrlCache.size >= this.MAX_TRACKED_URLS) {
        const first = this.normalizedUrlCache.keys().next().value;
        if (first) this.normalizedUrlCache.delete(first);
      }
      this.normalizedUrlCache.set(url, normalized);

      return normalized;
    } catch {
      return url.split("#")[0].replace(/\/$/, "").toLowerCase();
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
   * Calculate priority score for a URL with caching
   */
  private getUrlPriority(url: string): number {
    const cached = this.priorityCache.get(url);
    if (cached !== undefined) return cached;

    const lowerUrl = url.toLowerCase();
    let priority = 3; // Default Priority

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
      priority = 15;
    }
    // Tier 2: Helpful Support Info (5 points)
    else if (
      lowerUrl.includes('/docs') ||
      lowerUrl.includes('/documentation') ||
      lowerUrl.includes('/support') ||
      lowerUrl.includes('/faq') ||
      lowerUrl.includes('/help') ||
      lowerUrl.includes('/careers') ||
      lowerUrl.includes('/jobs') ||
      lowerUrl.includes('/team')
    ) {
      priority = 5;
    }
    // Tier 3: Low Priority (1 point)
    else if (
      lowerUrl.includes('/blog') ||
      lowerUrl.includes('/news') ||
      lowerUrl.includes('/press') ||
      /\/\d{4}\//.test(lowerUrl)
    ) {
      priority = 1;
    }

    // Cache the result
    if (this.priorityCache.size >= this.MAX_TRACKED_URLS) {
      const first = this.priorityCache.keys().next().value;
      if (first) this.priorityCache.delete(first);
    }
    this.priorityCache.set(url, priority);

    return priority;
  }

  private browserPromise: Promise<Browser> | null = null;

  /**
   * Initialize browser with proper environment detection
   */
  private async initBrowser(): Promise<Browser> {
    if (this.browser) return this.browser;
    if (this.browserPromise) return this.browserPromise;

    this.browserPromise = (async () => {
      const isProduction = process.env.NODE_ENV === "production";

      try {
        this.browser = await puppeteer.launch({
          headless: true,
          args: [
            "--no-sandbox",
            "--disable-setuid-sandbox",
            "--disable-dev-shm-usage",
            "--disable-gpu",
            "--disable-extensions",
            "--disable-background-networking",
            "--disable-default-apps",
            "--disable-sync",
            "--no-first-run",
            "--no-default-browser-check",
            "--mute-audio",
            "--disable-audio-output",
            "--disable-hang-monitor",
            "--disable-prompt-on-repost",
            "--disable-background-timer-throttling",
            "--disable-renderer-backgrounding",
            "--disable-features=TranslateUI",
            "--metrics-recording-only",
            "--safebrowsing-disable-auto-update",
          ],
        });

        logger.info(`Browser launched (${isProduction ? "production" : "local"})`);
        return this.browser;
      } catch (error) {
        if (this.browser) {
          await this.browser.close().catch(() => null);
          this.browser = null;
        }
        this.browserPromise = null;
        logger.error("Failed to launch browser", { error });
        throw new Error(
          `Failed to initialize browser: ${error instanceof Error ? error.message : String(error)}`
        );
      }
    })();

    return this.browserPromise;
  }

  /**
   * Configure page with stealth settings
   */
  private async configurePage(page: Page): Promise<void> {
    await page.setBypassCSP(true);
    await page.setViewport({ width: 1280, height: 800 });
    const userAgent = getRandomUserAgent();
    await page.setUserAgent(userAgent);

    // Single consolidated evaluateOnNewDocument call (was 5 separate calls)
    await page.evaluateOnNewDocument(() => {
      Object.defineProperty(navigator, 'webdriver', { get: () => false });
      Object.defineProperty(navigator, 'languages', { get: () => ['en-US', 'en'] });
      Object.defineProperty(navigator, 'plugins', { get: () => [1, 2, 3, 4, 5] });
      Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 4 });
      Object.defineProperty(navigator, 'deviceMemory', { get: () => 8 });

      (window as any).chrome = { runtime: {}, loadTimes: function () { }, csi: function () { }, app: {} };

      const originalQuery = window.navigator.permissions.query;
      (window.navigator.permissions as any).query = (parameters: any) =>
        parameters.name === 'notifications'
          ? Promise.resolve({ state: Notification.permission })
          : originalQuery(parameters);
    });

    await page.setExtraHTTPHeaders({
      ...STANDARD_HEADERS,
      "User-Agent": userAgent,
      "Referer": "https://www.google.com/",
    });

    // Block resources that are irrelevant for text scraping
    // Stylesheets are NOT blocked initially because we need them for visibility checks
    await page.setRequestInterception(true);
    page.on('request', (req) => {
      const resourceType = req.resourceType();
      if (['font', 'media', 'imageset'].includes(resourceType)) {
        req.abort();
      } else {
        req.continue();
      }
    });
  }

  /**
   * Load images on page by reloading with images enabled
   */
  private async loadImagesOnPage(page: Page, _url: string): Promise<void> {
    try {
      // Create a new page configuration that allows images
      // We'll reload the page with a new request interception setup
      await page.setRequestInterception(true);
      page.removeAllListeners('request');

      // Allow images this time
      page.on('request', (req) => {
        const resourceType = req.resourceType();
        if (['stylesheet', 'font', 'media'].includes(resourceType)) {
          req.abort();
        } else {
          req.continue();
        }
      });

      // Reload the page to trigger image loading
      await page.reload({ waitUntil: 'domcontentloaded', timeout: 15000 });

      // Trigger lazy loading by scrolling a few times
      await page.evaluate(async () => {
        const distance = 400;
        const delay = 150;
        const steps = 4;
        for (let i = 0; i < steps; i++) {
          window.scrollBy(0, distance);
          await new Promise(resolve => setTimeout(resolve, delay));
        }
        // Scroll back to top
        window.scrollTo(0, 0);
      });

      // Wait a bit for images to load
      await new Promise(resolve => setTimeout(resolve, 3000));

      // Wait for images to load (with timeout)
      try {
        await page.evaluate(() => {
          return Promise.all(
            Array.from(document.images).map((img) => {
              if (img.complete) return Promise.resolve();
              return new Promise((resolve) => {
                img.onload = resolve;
                img.onerror = resolve; // Resolve even on error to not block
                setTimeout(resolve, 3000); // Timeout after 3s
              });
            })
          );
        });
      } catch (error) {
        logger.debug("Error waiting for images to load", { error });
        // Continue anyway
      }
    } catch (error) {
      logger.warn("Failed to load images on page", { url: _url, error });
      // Continue without images
    }
  }

  /**
   * Scrape a single page using Puppeteer with improved error handling
   */
  async scrapePage(url: string): Promise<BrowserScrapedPage | null> {
    if (this.visited.has(url)) {
      return null;
    }

    // Guard against unbounded growth
    if (this.visited.size >= this.MAX_TRACKED_URLS) {
      const first = this.visited.values().next().value;
      if (first) this.visited.delete(first);
    }

    this.visited.add(url);
    let page: Page | null = null;

    try {
      logger.debug("Fetching with browser", { url });

      const browser = await this.initBrowser();
      page = await browser.newPage();

      await this.configurePage(page);

      let navigationSucceeded = false;

      try {
        const response = await page.goto(url, {
          waitUntil: "networkidle2", // Ensure dynamic content is loaded
          timeout: config.scraping.browserTimeout,
        });

        navigationSucceeded = true;
        
        // Immediately reject if we get an explicit block status
        const status = response?.status() || 200;
        if (status === 403 || status === 401 || status === 429 || status === 406) {
          logger.warn("Access explicitly denied by status code", { url, status });
          return null;
        }

        // FULL PAGE SCROLL to trigger lazy loading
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
                window.scrollTo(0, 0); // Scroll back to top
                resolve();
              }
            }, 100);
          });
        });

        // Small wait for content to stabilize after scroll
        await new Promise(resolve => setTimeout(resolve, 1000));

        // Check for SiteGround or similar protection pages
        const title = await page.title();
        const content = await page.content();

        if (content.includes('sgcaptcha') || content.includes('verify you are a human') || title.includes('Robot')) {
          logger.info("Detected protection page, attempting quick reload...", { url });
          await new Promise(resolve => setTimeout(resolve, 1000));

          try {
            await page.reload({ waitUntil: "domcontentloaded", timeout: 5000 });
          } catch {
            logger.warn("Reload failed or timed out", { url });
          }

          const newTitle = await page.title();
          if (newTitle.includes('Robot')) {
            logger.warn("Still blocked after reload", { url });
          }
        }

        // Only skip if explicitly non-HTML.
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
        // navigationSucceeded stays false — we'll try to extract whatever loaded
      }

      // Only wait for content selectors if navigation succeeded (page context is valid)
      if (navigationSucceeded) {
        // Race: resolve as soon as any meaningful content appears (max 2s)
        let timeoutId: NodeJS.Timeout;
        const timeoutPromise = new Promise((resolve) => {
          timeoutId = setTimeout(resolve, 2000);
        });

        await Promise.race([
          page.waitForSelector("#root > *", { timeout: 2000 }).catch(() => null),
          page.waitForSelector("main", { timeout: 2000 }).catch(() => null),
          page.waitForFunction("document.body.innerText.length > 200", {
            timeout: 2000,
          }).catch(() => null),
          timeoutPromise,
        ]);
        clearTimeout(timeoutId!);

        // Minimal wait for lazy-loaded content
        await new Promise((resolve) => setTimeout(resolve, 500));
      }

      // Safely get HTML — page might be in a partial/destroyed state
      let html = "";
      try {
        html = await page.content();
      } catch {
        logger.warn("Could not get page content, skipping", { url });
        return null;
      }

      if (!html || html.length < 200) {
        logger.warn("Page returned empty or near-empty HTML, skipping", { url });
        return null;
      }

      logger.debug("Browser fetch complete", { url, htmlLength: html.length });

      // Safely get visible text — using Puppeteer to filter truly invisible elements
      // and traversing iframes/shadow DOM
      let visibleText = "";
      try {
        visibleText = await page.evaluate(async () => {
          const skipTags = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'IFRAME', 'SVG', 'NAV', 'FOOTER']);
          const results: string[] = [];

          function isVisible(el: Element): boolean {
            const style = window.getComputedStyle(el);
            return (
              style.display !== 'none' &&
              style.visibility !== 'hidden' &&
              style.opacity !== '0' &&
              el.getBoundingClientRect().width > 0 &&
              el.getBoundingClientRect().height > 0
            );
          }

          async function walk(node: Node) {
            if (node.nodeType === Node.ELEMENT_NODE) {
              const el = node as Element;
              if (skipTags.has(el.tagName)) return;
              if (!isVisible(el)) return;

              // Shadow DOM
              if (el.shadowRoot) {
                for (const child of Array.from(el.shadowRoot.childNodes)) {
                  await walk(child);
                }
              }
            }

            if (node.nodeType === Node.TEXT_NODE) {
              const text = node.textContent?.trim();
              if (text) results.push(text);
            }

            for (const child of Array.from(node.childNodes)) {
              await walk(child);
            }
          }

          // Main body scan
          await walk(document.body);

          // Iframe scan (same origin only)
          const iframes = Array.from(document.querySelectorAll('iframe'));
          for (const iframe of iframes) {
            try {
              if (iframe.contentDocument && iframe.contentDocument.body) {
                await walk(iframe.contentDocument.body);
              }
            } catch {
              // cross-origin iframe, ignore
            }
          }

          return results.join(' ');
        }) ?? "";
      } catch {
        logger.warn("Could not evaluate visible text, using HTML parser only", { url });
      }

      // Content-based bot detection
      if (visibleText && this.botContentRegex.test(visibleText)) {
        logger.warn("Bot detection content detected on page", { url });
        return null;
      }

      if (visibleText.length < 100) {
        logger.warn("Very little visible text", { url });
      }

      // Safely extract links
      let links: string[] = [];
      try {
        links = await page.evaluate((baseHostname, junkRegexStr) => {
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
                // Return false for invalid URLs without crashing the browser-side loop
                return false;
              }
            });
        }, this.baseHostname, this.junkPathRegex.source);
      } catch (linkError) {
        logger.warn("Could not extract links from page", { url, error: linkError });
        links = [];
      }

      logger.info(`Discovered ${links.length} potential links on page`, { url });

      const parsedContent = this.contentParser.parse(html, url);

      // Prepend Title and Meta-Description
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

      // Extract buttons and images
      let buttons: ButtonAction[] = [];
      let images: PageImage[] = [];

      try {
        // Extract buttons from the page (works without images)
        buttons = await this.actionExtractor.extractFromPage(page, url);

        // For images, we need to reload the page with images enabled
        // This is a second pass to load images
        try {
          await this.loadImagesOnPage(page, url);
          images = await this.imageExtractor.extractFromPage(page, url);
        } catch (imageError) {
          logger.warn("Failed to extract images (second pass)", { url, error: imageError });
          // Continue without images
        }

        logger.debug("Extracted buttons and images", {
          url,
          buttonCount: buttons.length,
          imageCount: images.length
        });
      } catch (error) {
        logger.warn("Failed to extract buttons/images", { url, error });
        // Continue without buttons/images if extraction fails
      }

      // Close page after all extractions
      await page.close();
      page = null;

      logger.info("Parsed page", {
        url,
        quality: qualityScore,
        words: parsedContent.metadata.wordCount,
        fallbackUsed,
        buttons: buttons.length,
        images: images.length,
      });

      return {
        url,
        title: parsedContent.title,
        content: parsedContent.mainContent,
        parsedContent,
        links: links.filter((link) => !this.visited.has(link)),
        qualityScore,
        buttons,
        images,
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
      try {
        await this.onProgress({
          pagesScraped,
          totalPages: this.maxPages,
          currentUrl,
          percentage,
          status
        });
      } catch (error) {
        logger.error("Error in browser scraper progress callback", { error });
      }
    }
  }


  /**
   * Scrape entire website using browser with priority queue
   */
  async scrapeWebsite(seedUrls: string[] = []): Promise<BrowserScrapedPage[]> {
    const pages: BrowserScrapedPage[] = [];
    const queue = new PriorityQueue();

    // Add seed URLs first if available
    let seeded = false;
    if (seedUrls.length > 0) {
      logger.info(`Seeding browser scraper with ${seedUrls.length} URLs from sitemap`);
      for (const url of seedUrls) {
        if (this.isValidUrl(url)) {
          queue.enqueue(url, this.getUrlPriority(url));
          seeded = true;
        }
      }
    }

    // Always ensure base URL is in queue
    if (!seeded || !seedUrls.includes(this.baseUrl)) {
      queue.enqueue(this.baseUrl, this.getUrlPriority(this.baseUrl));
    }

    const inQueue = new Set<string>(seeded ? seedUrls : [this.baseUrl]);
    let skippedLowQuality = 0;

    try {
      await this.initBrowser();

      const CONCURRENCY = 6; // Increased from 4: more parallelism to offset page timeouts
      const activeTasks = new Set<Promise<void>>();
      let aborted = false; // Signal in-flight tasks to stop when we have enough pages

      const processUrl = async (url: string) => {
        try {
          // Bail out early if we already have enough pages (set by another concurrent task)
          if (aborted || pages.length >= this.maxPages) {
            return;
          }

          logger.info(`Processing page ${pages.length + 1}/${this.maxPages}`, { url });

          try {
            const page = await this.scrapePage(url);

            // Check again after scraping (another task may have finished first)
            if (aborted) return;

            if (page) {
              if (page.qualityScore >= this.minQualityScore) {
                pages.push(page);
                logger.debug("Added page", { url, quality: page.qualityScore });

                // Signal other in-flight tasks to stop if we've hit the limit
                if (pages.length >= this.maxPages) {
                  aborted = true;
                }

                // Emit progress
                await this.emitProgress(pages.length, url, 'scraping');

                // Emit page for real-time processing
                if (this.onPageScraped) {
                  await this.onPageScraped(page);
                }

                if (pages.length < this.maxPages) {
                  for (const rawLink of page.links) {
                    const link = this.normalizeUrl(rawLink);
                    if (link && !inQueue.has(link) && !this.visited.has(link)) {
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
              } else {
                skippedLowQuality++;
              }
            }
          } catch (e) {
            logger.error("Failed to scrape page", { url, error: e });
          }
        } catch (error) {
          logger.error("Error in processUrl wrapper", { url, error });
        }
      };

      while (pages.length < this.maxPages && (!queue.isEmpty() || activeTasks.size > 0)) {
        // Fill up to CONCURRENCY slots, but only if we still need more pages
        while (
          activeTasks.size < CONCURRENCY &&
          !queue.isEmpty() &&
          pages.length < this.maxPages &&
          !aborted
        ) {
          const url = queue.dequeue();
          if (!url) break;

          const task = processUrl(url);
          activeTasks.add(task);
          task.finally(() => activeTasks.delete(task));
        }

        if (activeTasks.size > 0) {
          await Promise.race(activeTasks);
        } else if (queue.isEmpty()) {
          break;
        }
      }

      // Wait for any still-running tasks to finish cleanly
      if (activeTasks.size > 0) {
        if (aborted) {
          // Hit page limit — give in-flight tasks 3s max to wrap up, then move on.
          // Without this cap, each of up to 6 concurrent tasks burns its full 12s timeout.
          await Promise.race([
            Promise.allSettled(activeTasks),
            new Promise(resolve => setTimeout(resolve, 3000)),
          ]);
        } else {
          await Promise.allSettled(activeTasks);
        }
      }

      // No extra wait needed after all pages are processed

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