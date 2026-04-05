/**
 * Image Extractor Service
 * Extracts images from web pages and classifies them
 */

import * as cheerio from "cheerio";
import { createHash } from "crypto";
import { Page } from "puppeteer";
import { PageImage, ImageType } from "../types/extractions";
import { logger } from "@/lib/utils/logger";

export class ImageExtractor {
  private readonly MIN_IMAGE_SIZE = 100; // Increased to 100px to filter out smaller icons better
  private readonly MAX_IMAGE_SIZE = 10000; // Maximum width/height in pixels
  private readonly MAX_IMAGES = 40; // Increased slightly (Task 8.1)
  private readonly CACHE_SIZE = 50; // Max LRU cache entries (Task 8.1)

  // ── LRU Cache (Task 8.1) ──────────────────────────────────────────────────
  // Keyed by MD5(html + baseUrl) → avoids re-extracting the same page HTML
  private cache: Map<string, PageImage[]> = new Map();

  private getCacheKey(html: string, baseUrl: string): string {
    return createHash("md5").update(baseUrl).update(html.slice(0, 4096)).digest("hex");
  }

  private getFromCache(key: string): PageImage[] | null {
    if (!this.cache.has(key)) return null;
    // Move to end (most recently used)
    const value = this.cache.get(key)!;
    this.cache.delete(key);
    this.cache.set(key, value);
    return value;
  }

  private setCache(key: string, images: PageImage[]): void {
    if (this.cache.has(key)) this.cache.delete(key);
    else if (this.cache.size >= this.CACHE_SIZE) {
      // Evict least recently used (first inserted key)
      const firstKey = this.cache.keys().next().value;
      if (firstKey) this.cache.delete(firstKey);
    }
    this.cache.set(key, images);
  }

  /**
   * Extract images from HTML using Cheerio (for HTTP scraper)
   */
  extractFromHTML(html: string, baseUrl: string): PageImage[] {
    // ── Cache lookup (Task 8.1) ───────────────────────────────────────────
    const cacheKey = this.getCacheKey(html, baseUrl);
    const cached = this.getFromCache(cacheKey);
    if (cached) {
      logger.debug("ImageExtractor: cache hit", { baseUrl });
      return cached;
    }

    const $ = cheerio.load(html);
    const images: PageImage[] = [];

    try {
      // Extract <img> tags
      $('img').each((_, element) => {
        const $el = $(element);
        const src = this.getImageSrc($el, baseUrl);

        if (src && this.isValidImage(src)) {
          const image = this.createPageImage(
            src,
            $el.attr('alt') || '',
            $el.attr('title') || '',
            this.getContext($el),
            this.getImageDimensions($el),
            baseUrl
          );
          if (image) images.push(image);
        }
      });

      // Extract images from <picture> elements
      $('picture source').each((_, element) => {
        const $el = $(element);
        const srcset = $el.attr('srcset');
        if (srcset) {
          // Extract first URL from srcset
          const firstUrl = srcset.split(',')[0].trim().split(' ')[0];
          const src = this.resolveUrl(firstUrl, baseUrl);

          if (src && this.isValidImage(src)) {
            const image = this.createPageImage(
              src,
              '',
              '',
              this.getContext($el),
              undefined,
              baseUrl
            );
            if (image) images.push(image);
          }
        }
      });

      // Extract background images from inline styles (limited)
      $('[style*="background-image"]').each((_, element) => {
        const $el = $(element);
        const style = $el.attr('style') || '';
        const match = style.match(/url\(['"]?([^'")]+)['"]?\)/);

        if (match && match[1]) {
          const src = this.resolveUrl(match[1], baseUrl);
          if (src && this.isValidImage(src)) {
            const image = this.createPageImage(
              src,
              '',
              '',
              this.getContext($el),
              undefined,
              baseUrl
            );
            if (image) images.push(image);
          }
        }
      });

    } catch (error) {
      logger.warn("Error extracting images from HTML", { error });
    }

    // Filter, deduplicate, and cap images
    const result = this.filterAndDeduplicateImages(images);

    // ── Cache store (Task 8.1) ────────────────────────────────────────────
    this.setCache(cacheKey, result);
    return result;
  }

  /**
   * Extract images from page using Puppeteer (for Browser scraper)
   * This allows us to get actual image dimensions and handle lazy-loaded images
   */
  async extractFromPage(page: Page, baseUrl: string): Promise<PageImage[]> {
    try {
      const images = await page.evaluate((baseUrl) => {
        const results: PageImage[] = [];

        // Extract <img> tags
        document.querySelectorAll('img').forEach((el) => {
          const img = el as HTMLImageElement;
          let src = img.getAttribute('data-src') ||
            img.getAttribute('data-lazy-src') ||
            img.getAttribute('data-original') ||
            img.getAttribute('srcset')?.split(',')[0]?.trim().split(' ')[0] ||
            img.src;

          if (!src || src.startsWith('data:')) return;

          // Resolve relative URLs
          try {
            src = new URL(src, baseUrl).href;
          } catch {
            // keep src as is
          }

          // isValidImage logic inline (kept in sync with the server-side isValidImage method)
          const lowerUrl = src.toLowerCase();
          // Reject tracking pixels, data URIs, sprites, favicons
          const isJunk = lowerUrl.includes('pixel') || lowerUrl.includes('tracking') ||
            lowerUrl.includes('spacer') || lowerUrl.includes('1x1') ||
            lowerUrl.includes('/sprite') || lowerUrl.includes('favicon') ||
            lowerUrl.includes('apple-touch-icon') ||
            lowerUrl.includes('star.svg') || lowerUrl.includes('arrow.svg') ||
            lowerUrl.includes('check.svg') || lowerUrl.includes('close.svg') ||
            lowerUrl.includes('/social/') ||
            lowerUrl.includes('badge') || lowerUrl.includes('accred') ||
            lowerUrl.includes('guarantee') || lowerUrl.includes('trustpilot') ||
            /\/\d{1,3}\.svg(\?|$)/i.test(lowerUrl);
          if (isJunk) return;

          // Accept: explicit extensions OR well-known CDN patterns
          const imageExtensions = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.svg', '.bmp', '.avif'];
          const hasCdnPattern = lowerUrl.includes('cdn.shopify.com') ||
            lowerUrl.includes('res.cloudinary.com') ||
            lowerUrl.includes('/_next/image') ||
            lowerUrl.includes('.imgix.net') ||
            lowerUrl.includes('squarespace-cdn.com') ||
            lowerUrl.includes('/wp-content/uploads/') ||
            lowerUrl.includes('images.ctfassets.net') ||
            lowerUrl.match(/\/image\/upload\//);
          const isValid = imageExtensions.some(ext => lowerUrl.includes(ext)) ||
            lowerUrl.includes('image') ||
            hasCdnPattern ||
            lowerUrl.match(/\.(jpg|jpeg|png|gif|webp|svg|bmp|avif)(\?|$)/i);

          if (!isValid) return;

          // Get dimensions
          const width = img.naturalWidth || img.width || undefined;
          const height = img.naturalHeight || img.height || undefined;

          // Filter out very small images (likely icons/tracking pixels)
          if (width && width < 50 && height && height < 50) return;

          const alt = img.alt || '';
          const title = img.title || '';

          // getContext inline
          let context = '';
          const parent = el.closest('section, article, div[class*="content"], div[class*="card"], figure');
          if (parent) {
            const text = parent.textContent?.trim() || '';
            context = text.substring(0, 200);
          }

          // classifyImage inline
          const lowerSrc = src.toLowerCase();
          const lowerAlt = alt.toLowerCase();
          const lowerContext = context.toLowerCase();
          let type = 'content';
          let confidence = 0.8;

          // Only mark as logo if it truly is a logo (not just any image on the page)
          if ((lowerSrc.includes('logo') && !lowerSrc.includes('catalog')) ||
              lowerAlt === 'logo' || lowerAlt.endsWith(' logo')) {
            type = 'logo'; confidence = 0.9;
          } else if (lowerSrc.includes('hero') || lowerAlt.includes('hero')) {
            type = 'hero'; confidence = 0.85;
          } else if (lowerSrc.includes('product') || lowerAlt.includes('product') ||
                     lowerContext.includes('product') || lowerContext.includes('buy') || lowerContext.includes('price')) {
            type = 'product'; confidence = 0.85;
          } else if (
            // Only mark as decorative if the filename IS the icon indicator, not just in the path
            /\/(icon|pixel|tracking|spacer|placeholder|blank)\.[a-z]+/i.test(lowerSrc)) {
            type = 'decorative'; confidence = 0.7;
          }

          results.push({
            src,
            alt,
            title,
            type: type as ImageType,
            context,
            dimensions: width && height ? { width, height } : undefined,
            metadata: {
              confidence,
            },
          });
        });

        // Extract images from <picture> elements
        document.querySelectorAll('picture source').forEach((el) => {
          const source = el as HTMLSourceElement;
          const srcset = source.srcset;
          if (srcset) {
            const firstUrl = srcset.split(',')[0].trim().split(' ')[0];
            let src = firstUrl;

            // Resolve relative URLs
            try {
              src = new URL(src, baseUrl).href;
            } catch {
              // keep src as is
            }

            // isValidImage logic inline
            const lowerUrl = src.toLowerCase();
            const imageExtensions = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.svg', '.bmp'];
            const isValid = imageExtensions.some(ext => lowerUrl.includes(ext)) ||
              lowerUrl.includes('image') ||
              lowerUrl.match(/\.(jpg|jpeg|png|gif|webp|svg|bmp)(\?|$)/i);

            if (isValid) {
              // getContext inline
              let context = '';
              const parent = el.closest('section, article, div[class*="content"], div[class*="card"], figure');
              if (parent) {
                const text = parent.textContent?.trim() || '';
                context = text.substring(0, 200);
              }

              // classifyImage inline
              const lowerSrc = src.toLowerCase();
              const lowerContext = context.toLowerCase();
              let type = 'content';
              let confidence = 0.8;

              if (lowerSrc.includes('logo') || lowerSrc.includes('brand')) {
                type = 'logo'; confidence = 0.9;
              } else if (lowerSrc.includes('hero') || lowerSrc.includes('banner') || lowerSrc.includes('header')) {
                type = 'hero'; confidence = 0.85;
              } else if (lowerSrc.includes('product') || lowerContext.includes('product') || lowerContext.includes('buy') || lowerContext.includes('price')) {
                type = 'product'; confidence = 0.85;
              } else if (lowerSrc.includes('icon') || lowerSrc.includes('pixel') || lowerSrc.includes('tracking') || lowerSrc.includes('spacer') || lowerSrc.includes('placeholder') || lowerSrc.includes('blank')) {
                type = 'decorative'; confidence = 0.7;
              }

              results.push({
                src,
                alt: '',
                type: type as ImageType,
                context,
                metadata: {
                  confidence,
                },
              });
            }
          }
        });

        return results;
      }, baseUrl);

      // Filter and deduplicate
      return this.filterAndDeduplicateImages(images);
    } catch (error) {
      logger.warn("Error extracting images from page", { error });
      return [];
    }
  }

  /**
   * Create a PageImage object
   */
  private createPageImage(
    src: string,
    alt: string,
    title: string,
    context: string,
    dimensions?: { width?: number; height?: number },
    baseUrl?: string
  ): PageImage | null {
    if (!src || !this.isValidImage(src)) return null;

    const resolvedSrc = this.resolveUrl(src, baseUrl || '');
    const classification = this.classifyImage(resolvedSrc, alt, context);

    // Calculate quality score
    const quality = this.calculateImageQuality(resolvedSrc, alt, context, dimensions);

    // Filter out images with very low quality or small dimensions for their type
    if (quality < 0.2) return null;

    if (classification.type === 'decorative' || classification.type === 'other') {
      if (dimensions) {
        const { width, height } = dimensions;
        if (width && width < 50 && height && height < 50) {
          return null; // Keep smaller threshold for decorative/other
        }
      }
    } else {
      // For core content/product/hero images, enforce the higher MIN_IMAGE_SIZE
      if (dimensions) {
        const { width, height } = dimensions;
        if ((width && width < this.MIN_IMAGE_SIZE) || (height && height < this.MIN_IMAGE_SIZE)) {
          return null;
        }
      }
    }

    logger.debug("Image processed", {
      src: resolvedSrc.substring(0, 100),
      type: classification.type,
      quality: quality.toFixed(2),
      dimensions: dimensions ? `${dimensions.width}x${dimensions.height}` : 'unknown'
    });

    return {
      src: resolvedSrc,
      alt: alt || '',
      title: title || '',
      type: classification.type,
      context,
      dimensions,
      metadata: {
        confidence: classification.confidence,
        quality,
      },
    };
  }

  /**
   * Calculate a quality score (0-1) for an image
   */
  private calculateImageQuality(
    src: string,
    alt: string,
    context: string,
    dimensions?: { width?: number; height?: number }
  ): number {
    let score = 0.5; // Base score

    // 1. Dimensions factor (0-0.3)
    if (dimensions && dimensions.width && dimensions.height) {
      const area = dimensions.width * dimensions.height;
      if (area > 800 * 600) score += 0.3;
      else if (area > 400 * 300) score += 0.2;
      else if (area > 200 * 150) score += 0.1;

      // Aspect ratio check (penalize extreme aspect ratios)
      const ratio = dimensions.width / dimensions.height;
      if (ratio > 3 || ratio < 0.3) score -= 0.2;
    }

    // 2. Relevance factor (0-0.2)
    const lowerAlt = alt.toLowerCase();
    const lowerSrc = src.toLowerCase();

    // Meaningful alt text is a strong signal
    if (alt && alt.length > 10 && !lowerAlt.includes('image') && !lowerAlt.includes('photo')) {
      score += 0.15;
    }

    // High fidelity sources
    if (lowerSrc.includes('cdn') || lowerSrc.includes('upload') || lowerSrc.includes('media')) {
      score += 0.05;
    }

    // SVGs without descriptive alt text are almost always icons — penalise heavily
    const isSvg = lowerSrc.endsWith('.svg') || lowerSrc.includes('.svg?');
    if (isSvg && (!alt || alt.length < 8)) {
      score -= 0.4;
    }

    // 3. Junk filtering (penalty)
    // ✅ FIXED: Only penalize when these words appear as the FILENAME, not anywhere in the path.
    // CDN paths like /files/icons-collection/product-photo.jpg should NOT be penalized.
    const filenameForQuality = lowerSrc.match(/\/([^/?#]+)(\?|$)/)?.[1] || '';
    if (lowerSrc.includes('placeholder') || lowerSrc.includes('spinner') ||
        lowerSrc.includes('loading') ||
        /\/\d{1,3}\.(svg|png|gif)(\?|$)/i.test(lowerSrc) ||
        lowerSrc.includes('sprite') ||
        // Only penalize these when they are the actual filename base, not a path segment
        /^(icon|btn|badge|accred|trust|award|guarantee|rating|social|arrow|check|avatar|banner|headshot|portrait|profile|staff|team|bio|biography|founder|ceo|director|manager|agent)\b/.test(filenameForQuality)) {
      score -= 0.35;
    }

    return Math.min(Math.max(score, 0), 1);
  }

  /**
   * Classify image type based on src, alt, and context
   */
  private classifyImage(src: string, alt: string, context: string): { type: ImageType; confidence: number } {
    const lowerSrc = src.toLowerCase();
    const lowerAlt = alt.toLowerCase();
    const lowerContext = context.toLowerCase();

    // Logo
    if (lowerSrc.includes('logo') || lowerAlt.includes('logo') ||
      lowerSrc.includes('brand') || lowerAlt.includes('brand')) {
      return { type: 'logo', confidence: 0.9 };
    }

    // Hero/Banner
    if (lowerSrc.includes('hero') || lowerAlt.includes('hero') ||
      lowerSrc.includes('banner') || lowerAlt.includes('banner') ||
      lowerSrc.includes('header') || lowerAlt.includes('header')) {
      return { type: 'hero', confidence: 0.85 };
    }

    // Product
    if (lowerSrc.includes('product') || lowerAlt.includes('product') ||
      lowerContext.includes('product') || lowerContext.includes('buy') ||
      lowerContext.includes('price') || lowerSrc.includes('gallery') ||
      lowerSrc.includes('item') || lowerSrc.includes('sku') ||
      lowerSrc.includes('shop') || lowerAlt.includes('shop')) {
      return { type: 'product', confidence: 0.85 };
    }

    // Decorative (icons, tracking pixels, spacers) — do NOT mark as decorative
    // just because alt text is empty. Many real photos lack alt text.
    if (lowerSrc.includes('icon') || lowerSrc.includes('pixel') ||
      lowerSrc.includes('tracking') || lowerSrc.includes('spacer') ||
      lowerSrc.includes('placeholder') || lowerSrc.includes('blank')) {
      return { type: 'decorative', confidence: 0.7 };
    }

    // Content (default for meaningful images)
    return { type: 'content', confidence: 0.8 };
  }

  /**
   * Get image source, handling lazy-loading attributes
   */
  private getImageSrc($el: any, baseUrl: string): string | null {
    const src = $el.attr('src') ||
      $el.attr('data-src') ||
      $el.attr('data-lazy-src') ||
      $el.attr('data-original');

    if (!src) return null;

    // Handle srcset - take first URL
    if (src.includes(',')) {
      const firstUrl = src.split(',')[0].trim().split(' ')[0];
      return this.resolveUrl(firstUrl, baseUrl);
    }

    return this.resolveUrl(src, baseUrl);
  }

  /**
   * Get image dimensions from attributes
   */
  private getImageDimensions($el: any): { width?: number; height?: number } | undefined {
    const width = $el.attr('width');
    const height = $el.attr('height');

    if (width || height) {
      return {
        width: width ? parseInt(width, 10) : undefined,
        height: height ? parseInt(height, 10) : undefined,
      };
    }

    return undefined;
  }

  /**
   * Get surrounding context for an element
   */
  private getContext($el: any): string {
    const parent = $el.closest('section, article, div[class*="content"], div[class*="card"], figure');
    if (parent.length) {
      const text = parent.text().trim();
      return text.substring(0, 200);
    }
    return '';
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
   * Check if URL is a valid image
   */
  private isValidImage(url: string): boolean {
    const lower = url.toLowerCase();

    // Skip data URIs (too large, not useful)
    if (url.startsWith('data:')) return false;

    // Skip tracking pixels and very small images
    if (lower.includes('pixel') || lower.includes('tracking') ||
      lower.includes('spacer') || lower.includes('1x1')) {
      return false;
    }

    // Skip obvious icon/sprite CDN patterns (no information value)
    if (
      lower.includes('/sprite') ||
      lower.includes('favicon') ||
      lower.includes('apple-touch-icon') ||
      lower.includes('star.svg') ||
      lower.includes('arrow.svg') ||
      lower.includes('check.svg') ||
      lower.includes('close.svg') ||
      lower.includes('/social/')
    ) {
      return false;
    }

    // Skip numbered SVG filenames (e.g. 1.svg, 2.svg, 01.svg) — these are always icon sets
    if (/\/\d{1,3}\.svg(\?|$)/i.test(lower)) return false;

    // ✅ Accept URLs with image file extensions (most common case)
    const imageExtensions = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.svg', '.bmp', '.avif'];
    if (imageExtensions.some(ext => lower.includes(ext))) return true;

    // ✅ Accept CDN image paths even without explicit extensions:
    // Shopify: cdn.shopify.com/s/files/...
    // Cloudinary: res.cloudinary.com/...
    // Next.js: /_next/image?url=...
    // Imgix: *.imgix.net/...
    // Squarespace: images.squarespace-cdn.com/...
    // WordPress media uploads: /wp-content/uploads/...
    if (
      lower.includes('cdn.shopify.com') ||
      lower.includes('res.cloudinary.com') ||
      lower.includes('/_next/image') ||
      lower.includes('.imgix.net') ||
      lower.includes('squarespace-cdn.com') ||
      lower.includes('/wp-content/uploads/') ||
      lower.includes('images.ctfassets.net') || // Contentful
      lower.includes('media.licdn.com') ||
      lower.includes('lh3.googleusercontent.com') ||
      lower.match(/\/image\/upload\//) ||
      lower.includes('image') ||
      lower.match(/\.(jpg|jpeg|png|gif|webp|svg|bmp|avif)(\?|$)/i)
    ) {
      return true;
    }

    return false;
  }

  /**
   * Filter, deduplicate, and cap images per page (Task 8.1 — max 30)
   */
  private filterAndDeduplicateImages(images: PageImage[]): PageImage[] {
    const seen = new Map<string, PageImage>();
    const filtered: PageImage[] = [];

    for (const image of images) {
      // Skip very small decorative images
      if (image.type === 'decorative' && image.dimensions) {
        const { width, height } = image.dimensions;
        if (width && width < this.MIN_IMAGE_SIZE && height && height < this.MIN_IMAGE_SIZE) {
          continue;
        }
      }

      // Deduplicate by src
      const key = image.src.split('?')[0].split('#')[0]; // Remove query params
      if (!seen.has(key)) {
        seen.set(key, image);
        filtered.push(image);
      } else {
        // Keep the one with better metadata (prioritise quality score)
        const existing = seen.get(key)!;
        const existingQuality = existing.metadata?.quality || 0;
        const newQuality = image.metadata?.quality || 0;

        if (newQuality > existingQuality ||
          (newQuality === existingQuality && image.alt && !existing.alt) ||
          (newQuality === existingQuality && image.dimensions && !existing.dimensions)) {
          seen.set(key, image);
          // Replace in filtered array
          const index = filtered.findIndex(img => img.src === existing.src);
          if (index >= 0) {
            filtered[index] = image;
          }
        }
      }
    }

    // ── Pagination cap (Task 8.1) ─────────────────────────────────────────
    // Prioritise showcaseable visuals first; logos are useful for branding,
    // but poor default candidates when the user asks to "show images".
    const priority: ImageType[] = ["product", "content", "hero", "logo", "other", "decorative"];
    filtered.sort((a, b) => {
      const typeA = a.type as ImageType;
      const typeB = b.type as ImageType;
      const ai = priority.indexOf(typeA);
      const bi = priority.indexOf(typeB);

      if (ai !== bi) {
        return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
      }

      // Within the same type, sort by quality score
      return (b.metadata?.quality || 0) - (a.metadata?.quality || 0);
    });

    return filtered.slice(0, this.MAX_IMAGES);
  }
}
