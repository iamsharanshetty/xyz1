/**
 * Action Extractor Service
 * Extracts interactive buttons and action elements from web pages
 */

import * as cheerio from "cheerio";
import { Page } from "puppeteer";
import { ButtonAction, ActionType } from "../types/extractions";
import { logger } from "@/lib/utils/logger";

export class ActionExtractor {
  /**
   * Extract buttons from HTML using Cheerio (for HTTP scraper)
   */
  extractFromHTML(html: string, baseUrl: string): ButtonAction[] {
    const $ = cheerio.load(html);
    const buttons: ButtonAction[] = [];

    try {
      // Extract <button> elements
      $('button').each((_, element) => {
        const $el = $(element);
        const text = $el.text().trim();
        if (text) {
          const button = this.createButtonAction(
            text,
            $el.attr('onclick') || undefined,
            $el.attr('data-href') || undefined,
            $el.attr('type') || undefined,
            this.getContext($el),
            this.getSelector($el)
          );
          if (button) buttons.push(button);
        }
      });

      // Extract <a> elements styled as buttons or with button-like classes
      $('a').each((_, element) => {
        const $el = $(element);
        const text = $el.text().trim();
        const href = $el.attr('href');
        const classes = $el.attr('class') || '';
        const isButtonLike = 
          classes.includes('button') ||
          classes.includes('btn') ||
          classes.includes('cta') ||
          classes.includes('call-to-action') ||
          $el.attr('role') === 'button';

        if (isButtonLike && text && href) {
          const absoluteUrl = this.resolveUrl(href, baseUrl);
          const button = this.createButtonAction(
            text,
            absoluteUrl,
            undefined,
            undefined,
            this.getContext($el),
            this.getSelector($el)
          );
          if (button) buttons.push(button);
        }
      });

      // Extract form submit buttons
      $('input[type="submit"], input[type="button"], button[type="submit"]').each((_, element) => {
        const $el = $(element);
        const text = $el.attr('value') || $el.text().trim();
        if (text) {
          const form = $el.closest('form');
          const formAction = form.attr('action');
          const button = this.createButtonAction(
            text,
            formAction ? this.resolveUrl(formAction, baseUrl) : undefined,
            undefined,
            $el.attr('type') || undefined,
            this.getContext($el),
            this.getSelector($el)
          );
          if (button) buttons.push(button);
        }
      });

      // Extract elements with button-like data attributes
      $('[data-action], [data-button], [data-cta]').each((_, element) => {
        const $el = $(element);
        const text = $el.text().trim();
        const href = $el.attr('href') || $el.attr('data-href');
        if (text && (href || $el.attr('data-action'))) {
          const button = this.createButtonAction(
            text,
            href ? this.resolveUrl(href, baseUrl) : undefined,
            undefined,
            undefined,
            this.getContext($el),
            this.getSelector($el)
          );
          if (button) buttons.push(button);
        }
      });

    } catch (error) {
      logger.warn("Error extracting buttons from HTML", { error });
    }

    // Deduplicate buttons with similar text/href
    return this.deduplicateButtons(buttons);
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

        // Extract <button> elements
        document.querySelectorAll('button').forEach((el) => {
          const text = el.textContent?.trim() || '';
          if (text) {
            const href = (el as HTMLElement).getAttribute('data-href') || 
                        (el as HTMLElement).getAttribute('onclick')?.match(/['"](https?:\/\/[^'"]+)['"]/)?.[1];
            const classification = classifyAction(text, href);
            const resolvedHref = href ? resolveUrl(href, baseUrl) : undefined;
            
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

        // Extract <a> elements styled as buttons
        document.querySelectorAll('a').forEach((el) => {
          const text = el.textContent?.trim() || '';
          const href = el.getAttribute('href');
          const classes = el.className || '';
          const isButtonLike = 
            classes.includes('button') ||
            classes.includes('btn') ||
            classes.includes('cta') ||
            classes.includes('call-to-action') ||
            el.getAttribute('role') === 'button';

          if (isButtonLike && text && href && !href.startsWith('#')) {
            const classification = classifyAction(text, href);
            const resolvedHref = resolveUrl(href, baseUrl);
            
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

        // Extract form submit buttons
        document.querySelectorAll('input[type="submit"], input[type="button"], button[type="submit"]').forEach((el) => {
          const text = (el as HTMLInputElement).value || el.textContent?.trim() || '';
          if (text) {
            const form = el.closest('form');
            const formAction = form?.getAttribute('action');
            const resolvedHref = formAction ? resolveUrl(formAction, baseUrl) : undefined;
            const classification = classifyAction(text, resolvedHref);
            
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
  private getContext($el: cheerio.Cheerio<cheerio.Element>): string {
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
  private getSelector($el: cheerio.Cheerio<cheerio.Element>): string {
    const id = $el.attr('id');
    if (id) return `#${id}`;
    
    const classes = $el.attr('class');
    if (classes) {
      const classList = classes.split(' ').filter(c => c).join('.');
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
      const key = `${button.text.toLowerCase()}_${button.href || ''}`;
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
