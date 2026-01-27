import axios from "axios";
import { config } from "../config";
import { ContentParser, ParsedContent } from "./contentParser";
import puppeteer from "puppeteer";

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
  private originalUrl: string;
  private baseHostname: string;
  private contentParser: ContentParser;
  private minQualityScore: number = config.ingestion.minQualityScore;

  constructor(baseUrl: string, maxPages: number = config.ingestion.maxPages) {
    this.originalUrl = baseUrl;
    this.baseUrl = this.normalizeUrl(baseUrl);
    this.maxPages = maxPages;
    this.baseHostname = new URL(this.baseUrl).hostname;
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

        if (
          this.isValidUrl(absoluteUrl) &&
          !this.visited.has(absoluteUrl) &&
          !seenLinks.has(absoluteUrl)
        ) {
          links.push(absoluteUrl);
          seenLinks.add(absoluteUrl);
        }
      } catch {
        // Invalid URL
      }
    }
    return links;
  }

  private getUrlPriority(url: string): number {
    const lowerUrl = url.toLowerCase();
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
    if (
      lowerUrl.includes('/docs') ||
      lowerUrl.includes('/documentation') ||
      lowerUrl.includes('/support') ||
      lowerUrl.includes('/faq') ||
      lowerUrl.includes('/help')
    ) {
      return 5;
    }
    return 3;
  }

  async scrapePage(url: string): Promise<ScrapedPage | null> {
    if (this.visited.has(url) || this.visited.size >= this.maxPages) {
      return null;
    }

    this.visited.add(url);

    try {
      const response = await axios.get(url, {
        timeout: 20000,
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        },
        validateStatus: (status) => status < 500,
      });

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

      return {
        url,
        title: parsedContent.title,
        content: parsedContent.mainContent,
        parsedContent,
        links,
        qualityScore,
      };
    } catch (error) {
      console.error(`Error scraping ${url}:`, error);
      return null;
    }
  }

  async scrapeWebsite(): Promise<ScrapedPage[]> {
    const pages: ScrapedPage[] = [];
    const queue = new PriorityQueue();
    const startUrl = this.originalUrl || this.baseUrl;
    queue.enqueue(startUrl, this.getUrlPriority(startUrl));

    const inQueue = new Set<string>([startUrl]);
    let skippedLowQuality = 0;

    while (!queue.isEmpty() && pages.length < this.maxPages) {
      const url = queue.dequeue();
      if (!url) break;

      const page = await this.scrapePage(url);
      if (page) {
        if (page.qualityScore >= this.minQualityScore) {
          pages.push(page);
          for (const link of page.links) {
            if (!inQueue.has(link) && !this.visited.has(link)) {
              queue.enqueue(link, this.getUrlPriority(link));
              inQueue.add(link);
            }
          }
        } else {
          skippedLowQuality++;
        }
      }
    }

    return pages;
  }

  private async fetchWithPuppeteer(url: string): Promise<string | null> {
    let browser = null;
    try {
      browser = await puppeteer.launch({
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox']
      });
      const page = await browser.newPage();
      await page.goto(url, { waitUntil: 'networkidle0', timeout: 45000 });
      return await page.content();
    } catch (error) {
      return null;
    } finally {
      if (browser) await browser.close();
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
