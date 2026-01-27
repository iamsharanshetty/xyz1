import axios from "axios";
import { config } from "../config";
import { ContentParser, ParsedContent } from "./contentParser";
import puppeteer from "puppeteer"; // Added puppeteer import

export interface ScrapedPage {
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
    // Sort by priority (descending)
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

export class WebScraper {
  private visited: Set<string> = new Set();
  private maxPages: number;
  private baseUrl: string;
  private originalUrl: string; // ✅ NEW: Preserve original URL with path
  private baseHostname: string;
  private contentParser: ContentParser;
  private minQualityScore: number = config.ingestion.minQualityScore; // Lowered from 30

  constructor(baseUrl: string, maxPages: number = config.ingestion.maxPages) {
    this.originalUrl = baseUrl; // ✅ NEW: Store original URL
    this.baseUrl = this.normalizeUrl(baseUrl);
    this.maxPages = maxPages;
    this.baseHostname = new URL(this.baseUrl).hostname;
    this.contentParser = new ContentParser();
  }

  /**
   * Normalize URL to base domain
   */
  private normalizeUrl(url: string): string {
    try {
      const urlObj = new URL(url);
      return `${urlObj.protocol}//${urlObj.host}`;
    } catch (error) {
      throw new Error(`Invalid URL provided: ${url}`);
    }
  }

  /**
   * Check if URL belongs to same domain
   */
  private isValidUrl(url: string): boolean {
    try {
      const urlObj = new URL(url);
      return urlObj.hostname === this.baseHostname;
    } catch {
      return false;
    }
  }

  /**
   * Extract links from HTML (including relative links)
   * ✅ IMPROVED: Now handles both absolute and relative links
   */
  private extractLinks(html: string, currentUrl: string): string[] {
    // ✅ IMPROVED: Match both absolute and relative hrefs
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
        // ✅ FIXED: Use currentUrl (not baseUrl) for resolving relative links
        const absoluteUrl = new URL(url, currentUrl).href;
        const urlWithoutHash = absoluteUrl.split("#")[0];
        const baseWithoutHash = this.baseUrl.split("#")[0];

        // Skip if it's the same as base URL (homepage)
        if (urlWithoutHash === baseWithoutHash || urlWithoutHash === baseWithoutHash + "/") {
          continue;
        }

        if (
          this.isValidUrl(absoluteUrl) &&
          !this.visited.has(absoluteUrl) &&
          !seenLinks.has(absoluteUrl)
        ) {
          links.push(absoluteUrl);
          seenLinks.add(absoluteUrl);
        }
      } catch {
        // Invalid URL, skip
      }
    }

    // ✅ NEW: Log discovered links for debugging
    if (links.length > 0) {
      console.log(`    Found ${links.length} new links to crawl`);
    }

    return links;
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

    this.visited.add(url);

    try {
      console.log(`Fetching: ${url}`);

      const response = await axios.get(url, {
        timeout: 20000, // Increased timeout
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
          Accept:
            "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
          "Accept-Language": "en-US,en;q=0.5",
          "Accept-Encoding": "gzip, deflate, br",
          Connection: "keep-alive",
          "Upgrade-Insecure-Requests": "1",
          // Add more headers to appear more like a real browser
          "Cache-Control": "max-age=0",
          "Sec-Fetch-Dest": "document",
          "Sec-Fetch-Mode": "navigate",
          "Sec-Fetch-Site": "none",
          "Sec-Fetch-User": "?1",
        },
        maxRedirects: 5,
        validateStatus: (status) => status < 500,
      });

      const html = response.data;

      // More detailed logging
      console.log(`  Status: ${response.status}`);
      console.log(`  Content-Type: ${response.headers["content-type"]}`);
      console.log(`  HTML Length: ${html.length} characters`);

      // Check if we got valid HTML
      if (!html || typeof html !== "string" || html.length < 100) {
        console.error(`✗ Invalid response from ${url}`);
        return null;
      }

      // Check for error pages or redirects
      if (response.status !== 200) {
        console.error(`✗ Status ${response.status} from ${url}`);
        return null;
      }

      // Check for JavaScript-rendered content indicators
      const hasVeryLittleText =
        html.replace(/<[^>]*>/g, "").trim().length < 500;
      const hasReactRoot =
        html.includes('id="root"') || html.includes('id="__next"');
      const hasVueApp = html.includes('id="app"');

      if (hasVeryLittleText && (hasReactRoot || hasVueApp)) {
        console.warn(`  ⚠️  Possible JavaScript-rendered site detected`);
        console.log(`  🔄 Attempting fallback to Puppeteer browser scraping...`);

        const puppeteerContent = await this.fetchWithPuppeteer(url);
        if (puppeteerContent) {
          console.log(`  ✓ Puppeteer retrieved ${puppeteerContent.length} chars`);
          // Re-parse with the rendered content
          const parsed = this.contentParser.parse(puppeteerContent, url);
          // Recalculate everything based on new content
          const quality = this.contentParser.calculateQualityScore(parsed);
          const links = this.extractLinks(puppeteerContent, url); // Extract links from rendered HTML

          console.log(
            `  ✓ Parsed rendered content - Quality: ${quality}/100 - Words: ${parsed.metadata.wordCount}`
          );

          return {
            url,
            title: parsed.title,
            content: parsed.mainContent,
            parsedContent: parsed,
            links,
            qualityScore: quality
          };
        }
      }

      // Parse content intelligently (standard path)
      const parsedContent = this.contentParser.parse(html, url);
      // ... rest of standard flow ...

      // Calculate quality score
      const qualityScore =
        this.contentParser.calculateQualityScore(parsedContent);

      // Extract links for crawling (pass current URL for relative link resolution)
      const links = this.extractLinks(html, url);

      console.log(
        `✓ Parsed ${url} - Quality: ${qualityScore}/100 - Words: ${parsedContent.metadata.wordCount}`
      );

      // Log warning if quality is very low
      if (qualityScore < 30) {
        console.warn(
          `  ⚠️  Very low quality score - content may not have loaded properly`
        );
      }

      return {
        url,
        title: parsedContent.title,
        content: parsedContent.mainContent,
        parsedContent,
        links,
        qualityScore,
      };

      // Special handling for single-page sites
      if (links.length === 0 && this.visited.size === 1) {
        console.log(
          "  ℹ️  No additional pages found - this appears to be a single-page site"
        );
      }

      return {
        url,
        title: parsedContent.title,
        content: parsedContent.mainContent,
        parsedContent,
        links,
        qualityScore,
      };
    } catch (error) {
      if (axios.isAxiosError(error)) {
        console.error(`✗ Axios error scraping ${url}:`);
        console.error(`  Code: ${error.code}`);
        console.error(`  Message: ${error.message}`);
        if (error.response) {
          console.error(`  Status: ${error.response.status}`);
        }
      } else {
        console.error(
          `✗ Error scraping ${url}:`,
          error instanceof Error ? error.message : error
        );
      }
      return null;
    }
  }

  /**
   * Scrape website with quality filtering and priority-aware crawling
   */
  async scrapeWebsite(): Promise<ScrapedPage[]> {
    const pages: ScrapedPage[] = [];
    const queue = new PriorityQueue();

    // Use original URL (with path) as starting point, fallback to baseUrl
    const startUrl = this.originalUrl || this.baseUrl;
    queue.enqueue(startUrl, this.getUrlPriority(startUrl));

    const inQueue = new Set<string>([startUrl]);
    let skippedLowQuality = 0;

    while (!queue.isEmpty() && pages.length < this.maxPages) {
      const url = queue.dequeue();
      if (!url) break;

      console.log(
        `\n[${pages.length + 1}/${this.maxPages}] Processing: ${url}`
      );

      const page = await this.scrapePage(url);

      if (page) {
        // Check quality threshold
        if (page.qualityScore >= this.minQualityScore) {
          pages.push(page);
          console.log(`  ✓ Added to queue (quality: ${page.qualityScore})`);

          // Add new links to queue with calculated priority
          for (const link of page.links) {
            if (!inQueue.has(link) && !this.visited.has(link)) {
              const priority = this.getUrlPriority(link);
              queue.enqueue(link, priority);
              inQueue.add(link);
            }
          }
        } else {
          skippedLowQuality++;
          console.log(
            `  ✗ Skipped (low quality: ${page.qualityScore}, threshold: ${this.minQualityScore})`
          );
        }
      }

      // Rate limiting - be respectful to servers
      await new Promise((resolve) =>
        setTimeout(resolve, config.scraping.pageWaitTime)
      ); // Increased delay
    }

    console.log(`\n✓ Scraping complete:`);
    console.log(`  - Pages collected: ${pages.length}`);
    console.log(`  - Pages visited: ${this.visited.size}`);
    console.log(`  - Low quality skipped: ${skippedLowQuality}`);

    // Warning if no pages collected
    if (pages.length === 0) {
      console.log("\n⚠️  No pages collected. Possible reasons:");
      console.log("  1. All pages were below quality threshold");
      console.log(
        "  2. Content could not be parsed (may be JavaScript-rendered)"
      );
      console.log("  3. Site structure is unusual");
      console.log("  4. Site may be blocking automated requests");
      console.log("\n💡 Suggestions:");
      console.log(
        "  - Try the debug endpoint: /api/debug-scraper?url=YOUR_URL"
      );
      console.log(
        "  - Check if the site uses client-side rendering (React, Vue, etc.)"
      );
      console.log("  - Consider using Puppeteer for JavaScript-rendered sites");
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
      console.error(`  ✗ Puppeteer fetch failed for ${url}:`, error);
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
