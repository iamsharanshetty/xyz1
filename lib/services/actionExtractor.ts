/**
 * Action Extractor Service
 * Extracts interactive buttons and action elements from web pages
 */

import * as cheerio from "cheerio";
import crypto from 'crypto';
import { Page } from "puppeteer";
import { ButtonAction, ActionType } from "../types/extractions";
import { logger } from "@/lib/utils/logger";

// Simple in-memory LRU cache to prevent re-extracting identical HTML chunks
const extractionCache = new Map<string, ButtonAction[]>();
const MAX_CACHE_SIZE = 100;

function getCacheKey(html: string, baseUrl: string): string {
  const hash = crypto.createHash('md5').update(html).digest('hex');
  return `${baseUrl}_${hash}`;
}

export class ActionExtractor {
  /**
   * Extract buttons from HTML using Cheerio (for HTTP scraper)
   */
  extractFromHTML(html: string, baseUrl: string): ButtonAction[] {
    const cacheKey = getCacheKey(html, baseUrl);
    if (extractionCache.has(cacheKey)) {
      return extractionCache.get(cacheKey)!;
    }

    const $ = cheerio.load(html);
    const buttons: ButtonAction[] = [];

    try {
      // Single unified query to traverse the DOM tree once
      $('button, a, input[type="submit"], input[type="button"], [data-action], [data-button], [data-cta]').each((_, element) => {
        const $el = $(element);
        const tagName = (element as any).tagName?.toLowerCase() || '';

        let text = '';
        let href: string | undefined = undefined;
        let actionType: string | undefined = undefined;

        if (tagName === 'button' || tagName === 'a') {
          text = $el.text().trim();
          href = $el.attr('href') || $el.attr('data-href');
          actionType = $el.attr('type') || undefined;

          if (tagName === 'a') {
            const classes = $el.attr('class') || '';
            const isButtonLike = classes.includes('button') || classes.includes('btn') || classes.includes('cta') || classes.includes('call-to-action') || $el.attr('role') === 'button';
            // If anchor tag isn't styled like a button or lacks href, skip
            if (!isButtonLike || !href) return;
            // Don't extract anchor fragments (#)
            if (href && href.startsWith('#')) return;
          }
        } else if (tagName === 'input') {
          text = $el.attr('value') || $el.text().trim();
          actionType = $el.attr('type');
          const form = $el.closest('form');
          href = form.attr('action');
        } else {
          // Data attributes [data-action], etc
          text = $el.text().trim();
          href = $el.attr('href') || $el.attr('data-href');
          // If neither href nor data-action, skip
          if (!href && !$el.attr('data-action')) return;
        }

        if (text) {
          const onclick = $el.attr('onclick') || undefined;
          let finalHref = href;
          if (finalHref && !finalHref.startsWith('http')) {
            finalHref = this.resolveUrl(finalHref, baseUrl);
          }

          const button = this.createButtonAction(
            text,
            finalHref || undefined,
            onclick,
            actionType,
            this.getContext($el),
            this.getSelector($el)
          );
          if (button) buttons.push(button);
        }
      });
    } catch (error) {
      logger.warn("Error extracting buttons from HTML", { error });
    }

    const result = this.deduplicateButtons(buttons);

    // Manage cache size
    if (extractionCache.size >= MAX_CACHE_SIZE) {
      const firstKey = extractionCache.keys().next().value;
      if (firstKey) extractionCache.delete(firstKey);
    }
    extractionCache.set(cacheKey, result);

    return result;
  }

  /**
   * Extract buttons from page using Puppeteer (for Browser scraper)
   */
  async extractFromPage(page: Page, baseUrl: string): Promise<ButtonAction[]> {
    try {
      const buttons = await page.evaluate((baseUrl) => {
        const results: ButtonAction[] = [];

        // Helper to resolve URLs
        const resolveUrl = (url: string, base: string): string => {
          try {
            return new URL(url, base).href;
          } catch {
            return url;
          }
        };

        // Helper to get context
        const getContext = (el: Element): string => {
          const parent = el.closest('section, article, div[class*="content"], div[class*="card"]');
          if (parent) {
            const text = parent.textContent?.trim() || '';
            return text.substring(0, 200); // Limit context length
          }
          return '';
        };

        // Helper to get selector
        const getSelector = (el: Element): string => {
          if (el.id) return `#${el.id}`;
          if (el.className) {
            const classes = Array.from(el.classList).join('.');
            return `${el.tagName.toLowerCase()}.${classes}`;
          }
          return el.tagName.toLowerCase();
        };

        // Helper to classify action type
        const classifyAction = (text: string, href?: string): { type: string; confidence: number } => {
          const lowerText = text.toLowerCase();
          const lowerHref = (href || '').toLowerCase();

          // Booking/Appointment
          if (lowerText.match(/\b(book|schedule|appointment|reserve|booking|reservation)\b/) ||
            lowerHref.includes('book') || lowerHref.includes('schedule')) {
            return { type: 'booking', confidence: 0.9 };
          }

          // Contact
          if (lowerText.match(/\b(contact|get in touch|call|email|reach out|connect)\b/) ||
            lowerHref.includes('contact') || lowerHref.includes('call') || lowerHref.includes('mailto:')) {
            return { type: 'contact', confidence: 0.9 };
          }

          // Purchase
          if (lowerText.match(/\b(buy|purchase|add to cart|checkout|order|shop now)\b/) ||
            lowerHref.includes('buy') || lowerHref.includes('cart') || lowerHref.includes('checkout')) {
            return { type: 'purchase', confidence: 0.9 };
          }

          // Signup/Subscribe
          if (lowerText.match(/\b(sign up|register|subscribe|join|signup|registration)\b/) ||
            lowerHref.includes('signup') || lowerHref.includes('register') || lowerHref.includes('subscribe')) {
            return { type: 'signup', confidence: 0.85 };
          }

          // Download
          if (lowerText.match(/\b(download|get|grab|fetch)\b/) ||
            lowerHref.match(/\.(pdf|zip|doc|docx|xls|xlsx)$/i)) {
            return { type: 'download', confidence: 0.8 };
          }

          return { type: 'other', confidence: 0.5 };
        };

        // Use a single unified query
        document.querySelectorAll('button, a, input[type="submit"], input[type="button"], [data-action], [data-button], [data-cta]').forEach((el) => {
          const tagName = el.tagName.toLowerCase();
          let text = '';
          let href: string | undefined = undefined;

          if (tagName === 'button' || tagName === 'a') {
            text = el.textContent?.trim() || '';
            href = el.getAttribute('href') || el.getAttribute('data-href') || undefined;

            if (tagName === 'a') {
              const classes = el.className || '';
              const isButtonLike =
                classes.includes('button') ||
                classes.includes('btn') ||
                classes.includes('cta') ||
                classes.includes('call-to-action') ||
                el.getAttribute('role') === 'button';

              if (!isButtonLike || !href || href.startsWith('#')) return;
            }
          } else if (tagName === 'input') {
            text = (el as HTMLInputElement).value || el.textContent?.trim() || '';
            const form = el.closest('form');
            href = form?.getAttribute('action') || undefined;
          } else {
            text = el.textContent?.trim() || '';
            href = el.getAttribute('href') || el.getAttribute('data-href') || undefined;
            if (!href && !el.getAttribute('data-action')) return;
          }

          if (text) {
            const onclickHref = el.getAttribute('onclick')?.match(/['"](https?:\/\/[^'"]+)['"]/)?.[1];
            const finalHref = href || onclickHref;
            const classification = classifyAction(text, finalHref);
            const resolvedHref = finalHref ? resolveUrl(finalHref, baseUrl) : undefined;

            results.push({
              text,
              href: resolvedHref,
              actionType: classification.type as ActionType,
              selector: getSelector(el),
              context: getContext(el),
              confidence: classification.confidence,
            });
          }
        });

        return results;
      }, baseUrl);

      // Deduplicate buttons
      return this.deduplicateButtons(buttons);
    } catch (error) {
      logger.warn("Error extracting buttons from page", { error });
      return [];
    }
  }

  /**
   * Create a ButtonAction object
   */
  private createButtonAction(
    text: string,
    href?: string,
    onclick?: string,
    type?: string,
    context?: string,
    selector?: string
  ): ButtonAction | null {
    if (!text || text.length < 2) return null;

    // Filter out navigation buttons, social share buttons, etc.
    const lowerText = text.toLowerCase();
    const skipPatterns = [
      'menu', 'navigation', 'nav', 'skip to', 'social', 'share', 'follow',
      'previous', 'next', 'back', 'close', 'cancel', '×', '✕'
    ];

    if (skipPatterns.some(pattern => lowerText.includes(pattern))) {
      return null;
    }

    const finalHref = href || (onclick?.match(/['"](https?:\/\/[^'"]+)['"]/)?.[1]);

    const classification = this.classifyAction(text, finalHref);

    return {
      text: text.trim(),
      href: finalHref,
      actionType: classification.type,
      selector,
      context,
      confidence: classification.confidence,
    };
  }

  /**
   * Classify button action type based on text and href
   */
  private classifyAction(text: string, href?: string): { type: ActionType; confidence: number } {
    const lowerText = text.toLowerCase();
    const lowerHref = (href || '').toLowerCase();

    // Booking/Appointment
    if (lowerText.match(/\b(book|schedule|appointment|reserve|booking|reservation)\b/) ||
      lowerHref.includes('book') || lowerHref.includes('schedule')) {
      return { type: 'booking', confidence: 0.9 };
    }

    // Contact
    if (lowerText.match(/\b(contact|get in touch|call|email|reach out|connect)\b/) ||
      lowerHref.includes('contact') || lowerHref.includes('call') || lowerHref.includes('mailto:')) {
      return { type: 'contact', confidence: 0.9 };
    }

    // Purchase
    if (lowerText.match(/\b(buy|purchase|add to cart|checkout|order|shop now)\b/) ||
      lowerHref.includes('buy') || lowerHref.includes('cart') || lowerHref.includes('checkout')) {
      return { type: 'purchase', confidence: 0.9 };
    }

    // Signup/Subscribe
    if (lowerText.match(/\b(sign up|register|subscribe|join|signup|registration)\b/) ||
      lowerHref.includes('signup') || lowerHref.includes('register') || lowerHref.includes('subscribe')) {
      return { type: 'signup', confidence: 0.85 };
    }

    // Download
    if (lowerText.match(/\b(download|get|grab|fetch)\b/) ||
      lowerHref.match(/\.(pdf|zip|doc|docx|xls|xlsx)$/i)) {
      return { type: 'download', confidence: 0.8 };
    }

    return { type: 'other', confidence: 0.5 };
  }

  /**
   * Get surrounding context for an element
   */
  private getContext($el: any): string {
    const parent = $el.closest('section, article, div[class*="content"], div[class*="card"]');
    if (parent.length) {
      const text = parent.text().trim();
      return text.substring(0, 200); // Limit context length
    }
    return '';
  }

  /**
   * Get CSS selector for an element
   */
  private getSelector($el: any): string {
    const id = $el.attr('id');
    if (id) return `#${id}`;

    const classes = $el.attr('class');
    if (classes) {
      const classList = classes.split(' ').filter((c: string) => c).join('.');
      return `${$el.prop('tagName')?.toLowerCase() || 'div'}.${classList}`;
    }

    return $el.prop('tagName')?.toLowerCase() || 'div';
  }

  /**
   * Resolve relative URL to absolute
   */
  private resolveUrl(url: string, baseUrl: string): string {
    try {
      return new URL(url, baseUrl).href;
    } catch {
      return url;
    }
  }

  /**
   * Deduplicate buttons with similar text/href
   */
  private deduplicateButtons(buttons: ButtonAction[]): ButtonAction[] {
    const seen = new Map<string, ButtonAction>();

    for (const button of buttons) {
      // Clean text by keeping letters/numbers only, fallback to original if completely empty after strip
      const cleanText = button.text.toLowerCase().replace(/[^a-z0-9]/g, '') || button.text.toLowerCase();

      // Clean href by ignoring query params and trailing slashes
      const cleanHref = (button.href || '').split('?')[0].replace(/\/$/, '');

      const key = `${cleanText}_${cleanHref}`;

      if (!seen.has(key)) {
        seen.set(key, button);
      } else {
        // Keep the one with higher confidence
        const existing = seen.get(key)!;
        if ((button.confidence || 0) > (existing.confidence || 0)) {
          seen.set(key, button);
        }
      }
    }

    return Array.from(seen.values());
  }
}
