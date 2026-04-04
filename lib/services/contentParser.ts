// lib/services/contentParser.ts - ENHANCED VERSION
import * as cheerio from "cheerio";
import { logger } from "@/lib/utils/logger";

export interface ParsedContent {
  title: string;
  description: string; // NEW: Added description
  mainContent: string;
  headings: {
    level: number;
    text: string;
  }[];
  paragraphs: string[];
  metadata: {
    wordCount: number;
    estimatedReadTime: number;
    language?: string;
    uniqueWordRatio: number; // NEW: detect repetitive content
    hasBoilerplate: boolean; // NEW: detect boilerplate
  };
}

export class ContentParser {
  // Selectors for content that should be REMOVED
  private readonly JUNK_SELECTORS = [
    "script",
    "style",
    "iframe",
    "noscript",
    ".advertisement",
    ".ads",
    ".ad",
    ".sidebar",
    ".cookie-banner",
    ".cookie-notice",
    ".social-share",
    ".comments",
    "#comments",
    ".related-posts",
    '[role="navigation"]',
    '[role="complementary"]',
    '[role="banner"]',
    ".navigation",
    ".menu",
    ".breadcrumb",
    ".breadcrumbs",
    ".share-buttons",
    ".author-bio",
    ".newsletter",
    ".popup",
    ".modal",
  ];

  // Selectors for MAIN content (in priority order)
  private readonly CONTENT_SELECTORS = [
    "article",
    "main",
    '#__next', // Priority for Next.js
    '#root',   // Priority for React
    '[role="main"]',
    "#app",
    ".post-content",
    ".article-content",
    ".entry-content",
    ".content",
    ".main-content",
    "#content",
    "#main",
    ".post",
    ".article",
    "section",
    ".pricing",
    ".services",
    ".location",
    "#pricing",
    "#services",
    "#location",
  ];

  // Pre-compiled regex patterns for better performance
  private static readonly JUNK_REGEX = /ad|sponsor|popup|cookie|newsletter|subscribe|social|share|comment/i;

  private static readonly BOILERPLATE_PATTERNS = [
    /^(copyright|©|all rights reserved)/i,
    /^(terms of service|privacy policy|cookie policy)/i,
    /^(cookie|cookies|we use cookies)/i,
    /^(subscribe|sign up|newsletter)/i,
    /^(follow us|connect with us)/i,
    /^(share this|share on)/i,
    /^(read more|learn more|click here)/i,
  ];

  /**
   * Main parsing function with edge case detection
   */
  parse(html: string, url: string, options: { includeMetadata?: boolean } = {}): ParsedContent {
    try {
      const $ = cheerio.load(html);

      // Step 1: Remove all junk elements
      this.removeJunkElements($);

      // Step 2: Extract main content
      const mainContent = this.extractMainContent($);

      // Step 3: Extract structured data
      const title = this.extractTitle($);
      const description = this.extractDescription($);
      const headings = this.extractHeadings($);
      const { paragraphs, hasBoilerplate } = this.extractParagraphs($);

      // Step 4: Clean and normalize text
      const cleanedContent = this.cleanText(mainContent);

      // Step 5: Generate metadata with enhanced detection (Lazy Evaluation)
      let metadata: any = {
        wordCount: 0,
        estimatedReadTime: 0,
        uniqueWordRatio: 0,
        hasBoilerplate: false,
      };

      if (options.includeMetadata !== false) {
        metadata = this.generateEnhancedMetadata(
          cleanedContent,
          paragraphs,
          hasBoilerplate
        );
      }

      return {
        title,
        description,
        mainContent: cleanedContent,
        headings,
        paragraphs,
        metadata,
      };
    } catch (error) {
      logger.error("Error parsing content", { url, error });
      return {
        title: "Error Parsing Page",
        description: "",
        mainContent: "",
        headings: [],
        paragraphs: [],
        metadata: {
          wordCount: 0,
          estimatedReadTime: 0,
          uniqueWordRatio: 0,
          hasBoilerplate: false,
        },
      };
    }
  }

  /**
   * Remove all junk/irrelevant elements with fewer passes
   */
  private removeJunkElements($: cheerio.Root): void {
    // Combine junk selectors into a single call
    $(this.JUNK_SELECTORS.join(", ")).remove();

    // Combined scan for junk keywords, hidden elements, and aria-hidden
    $("*").each((_, element) => {
      const $el = $(element);

      // PRIORITY: Never remove elements that look like pricing, services, or locations
      const textForPriority = $el.text().slice(0, 100);
      const priorityRegex = /pricing|services|location|booking|appointment|contact|about/i;
      if (priorityRegex.test(textForPriority) || priorityRegex.test($el.attr('class') || '') || priorityRegex.test($el.attr('id') || '')) {
        return; // Keep priority elements
      }

      // Check aria-hidden
      if ($el.attr("aria-hidden") === "true") {
        $el.remove();
        return;
      }

      // Check for hidden styles
      const style = $el.attr("style") || "";
      if (
        style.includes("display:none") ||
        style.includes("display: none") ||
        style.includes("visibility:hidden")
      ) {
        $el.remove();
        return;
      }

      // Check class/id keywords
      const classNames = $el.attr("class") || "";
      const id = $el.attr("id") || "";
      const isJunk = ContentParser.JUNK_REGEX.test(classNames) || ContentParser.JUNK_REGEX.test(id);
      
      // Less aggressive: only remove if it's junk and doesn't have a lot of text
      if (isJunk && $el.text().trim().length < 500) {
        $el.remove();
      }
    });

    // Special case: Preserve internal nav/sidebar if it has significant text
    $('nav, aside, .sidebar, .navigation').each((_, element) => {
      const $el = $(element);
      if ($el.text().trim().length > 1000) {
        // Keep it, might be important content mislabeled
      } else {
        $el.remove();
      }
    });
  }

  /**
   * Extract main content using intelligent selectors with fallback
   * ✅ IMPROVED: Lowered threshold from 200 to 100 chars to capture more content
   */
  private extractMainContent($: cheerio.Root): string {
    // Try content selectors in groups to reduce traversals
    // Sort into a single query if possible
    const combinedSelector = this.CONTENT_SELECTORS.join(", ");
    const matches = $(combinedSelector);

    if (matches.length > 0) {
      // Find the first match based on our priority order in CONTENT_SELECTORS
      for (const selector of this.CONTENT_SELECTORS) {
        const priorityMatches = matches.filter(selector);
        if (priorityMatches.length > 0) {
          let combinedContent = "";
          priorityMatches.each((_, el) => {
            // TABLE PRESERVATION: Handle tables specially before converting to text
            $(el).find('table').each((_, table) => {
              const rows: string[] = [];
              $(table).find('tr').each((_, tr) => {
                const cells: string[] = [];
                $(tr).find('th, td').each((_, td) => {
                  cells.push($(td).text().trim());
                });
                rows.push(cells.join(' | '));
              });
              const tableMd = `\n| ${rows.join('\n| ')} \n`;
              $(table).replaceWith(tableMd);
            });

            const text = $(el).text().trim();
            if (text.length > 30) {
              combinedContent += text + "\n\n";
            }
          });

          if (combinedContent.trim().length > 30) {
            logger.debug("Content found via priority selector", { selector });
            return combinedContent.trim();
          }
        }
      }
    }

    // Fallback: Try to find the largest text block
    logger.debug("Falling back to largest text block");
    let largestContent = "";
    let largestLength = 0;

    $("div, section, article").each((_, element) => {
      const text = $(element).text().trim();
      if (text.length > largestLength) {
        largestLength = text.length;
        largestContent = text;
      }
    });

    // ✅ FIXED: Lower threshold from 100 to 30 chars
    if (largestContent.length > 30) {
      logger.debug("Using largest content block", { chars: largestContent.length });
      return largestContent;
    }

    // Last resort: Get body content
    logger.debug("Falling back to body content");
    const bodyContent = $("body").text().trim();

    if (bodyContent.length < 50) {
      logger.warn("Body content is very small — possible JS-rendered site", { chars: bodyContent.length });
    } else {
      logger.debug("Using body content", { chars: bodyContent.length });
    }

    return bodyContent;
  }

  /**
   * Extract page title with multiple fallbacks
   */
  private extractTitle($: cheerio.Root): string {
    const sources = [
      $("h1").first().text(),
      $('meta[property="og:title"]').attr("content"),
      $('meta[name="twitter:title"]').attr("content"),
      $("title").text(),
      $('meta[name="title"]').attr("content"),
    ];

    for (const title of sources) {
      if (title && title.trim().length > 0 && title.trim().length < 200) {
        return title.trim();
      }
    }

    return "Untitled Page";
  }

  /**
   * Extract meta description
   */
  private extractDescription($: cheerio.Root): string {
    return (
      $('meta[name="description"]').attr("content") ||
      $('meta[property="og:description"]').attr("content") ||
      $('meta[name="twitter:description"]').attr("content") ||
      ""
    ).trim();
  }

  /**
   * Extract all headings with hierarchy
   */
  private extractHeadings($: cheerio.Root): { level: number; text: string }[] {
    const headings: { level: number; text: string }[] = [];

    $("h1, h2, h3, h4, h5, h6").each((_, element) => {
      const $heading = $(element);
      const text = $heading.text().trim();
      const level = parseInt($heading.prop("tagName")?.charAt(1) || "1");

      // Filter out boilerplate headings
      if (text.length > 0 && text.length < 200 && !this.isBoilerplate(text)) {
        headings.push({ level, text });
      }
    });

    return headings;
  }

  /**
   * Extract meaningful paragraphs with improved filtering
   */
  private extractParagraphs($: cheerio.Root): {
    paragraphs: string[];
    hasBoilerplate: boolean;
  } {
    const paragraphs: string[] = [];
    const seenFingerprints = new Set<string>();
    let hasBoilerplate = false;

    $("p, li, span, div.skill, .badge").each((_, element) => {
      const text = $(element).text().trim();
      const isBoilerplate = this.isBoilerplate(text);

      if (isBoilerplate) {
        hasBoilerplate = true;
      }

      // Only include elements with meaningful content
      // Lowered from 50 to 20 to capture short skills/labels
      if (
        text.length > 20 &&
        text.length < 2000 &&
        this.isLikelyContent(text) &&
        !isBoilerplate
      ) {
        // Check for duplicates
        const fingerprint = this.createTextFingerprint(text);
        if (!seenFingerprints.has(fingerprint)) {
          seenFingerprints.add(fingerprint);
          paragraphs.push(text);
        }
      }
    });

    return { paragraphs, hasBoilerplate };
  }

  /**
   * Check if text is boilerplate
   */
  private isBoilerplate(text: string): boolean {
    for (const pattern of ContentParser.BOILERPLATE_PATTERNS) {
      if (pattern.test(text)) {
        return true;
      }
    }
    return false;
  }

  /**
   * Create a simple fingerprint for text comparison
   */
  private createTextFingerprint(text: string): string {
    return text.toLowerCase().replace(/\s+/g, " ").trim().substring(0, 100);
  }

  /**
   * Check if text is likely real content
   */
  private isLikelyContent(text: string): boolean {
    // Skip if mostly links/navigation patterns
    const navWords = [
      "home",
      "about",
      "contact",
      "menu",
      "login",
      "sign up",
      "terms",
      "privacy",
    ];
    const lowerText = text.toLowerCase();

    const navWordCount = navWords.filter((word) =>
      lowerText.includes(word)
    ).length;

    if (navWordCount >= 3) {
      return false;
    }

    // Skip if too many capital letters (might be a menu)
    const capsRatio =
      (text.match(/[A-Z]/g) || []).length / text.replace(/\s/g, "").length;
    if (capsRatio > 0.5) {
      return false;
    }

    // Content should have proper sentences or be a list of keywords or just a decent length
    const hasSentenceMarkers = /[.!?]/.test(text);
    const wordCount = text.split(/\s+/).length;
    const hasServiceKeywords = /service|product|feature|provide|offer|solution|ai|pipeline|support|custom/i.test(text);

    // check for minimum word count and sentence structure, but be very permissive for keywords
    const isBusinessInfo = /copyright|authorized|registered|inc\.|llc|ai|limited|solutions|services/i.test(text);

    return (hasSentenceMarkers && wordCount >= 5) ||
      (wordCount >= 2 && (hasServiceKeywords || isBusinessInfo)) ||
      (wordCount >= 10);
  }

  /**
   * Clean and normalize text
   */
  private cleanText(text: string): string {
    return (
      text
        // Replace multiple spaces with single space
        .replace(/\s+/g, " ")
        // Replace multiple newlines with double newline
        .replace(/\n{3,}/g, "\n\n")
        // Remove excessive punctuation
        .replace(/[.]{3,}/g, "...")
        // Remove unicode characters that might cause issues
        .replace(/[\u200B-\u200D\uFEFF]/g, "")
        // Trim
        .trim()
    );
  }

  /**
   * Generate enhanced metadata with repetition detection
   */
  private generateEnhancedMetadata(
    content: string,
    paragraphs: string[],
    hasBoilerplateDetected: boolean
  ): {
    wordCount: number;
    estimatedReadTime: number;
    language?: string;
    uniqueWordRatio: number;
    hasBoilerplate: boolean;
  } {
    const words = content.split(/\s+/).filter((w) => w.length > 0);
    const wordCount = words.length;

    // Average reading speed: 200-250 words per minute
    const estimatedReadTime = Math.ceil(wordCount / 225);

    // Calculate unique word ratio to detect repetitive content
    const uniqueWords = new Set(
      words.map((w) => w.toLowerCase().replace(/[^a-z0-9]/g, ""))
    );
    const uniqueWordRatio = wordCount > 0 ? uniqueWords.size / wordCount : 0;

    // Detect boilerplate (checked during extraction OR remaining in paragraphs)
    const hasBoilerplate =
      hasBoilerplateDetected || paragraphs.some((p) => this.isBoilerplate(p));

    // Basic language detection
    const language = this.detectLanguage(content);

    return {
      wordCount,
      estimatedReadTime,
      language,
      uniqueWordRatio,
      hasBoilerplate,
    };
  }

  /**
   * Basic language detection
   */
  private detectLanguage(text: string): string | undefined {
    const sample = text.slice(0, 1000);

    // Check for common English words
    const englishWords = ["the", "and", "is", "in", "to", "a", "of"];
    const englishMatches = englishWords.filter((word) =>
      new RegExp(`\\b${word}\\b`, "i").test(sample)
    ).length;

    if (englishMatches >= 4) {
      return "en";
    }

    return undefined;
  }

  /**
   * Calculate content quality score with enhanced metrics
   */
  calculateQualityScore(content: ParsedContent): number {
    try {
      if (!content || !content.metadata) return 0;
      let score = 0;

      // Has good title (max 25 points)
      if (content.title && content.title !== "Untitled Page" && content.title.length > 5) {
        score += 25;
      }

      // Has sufficient content (max 30 points)
      // Has sufficient content (max 30 points)
      // Has sufficient content (max 30 points)
      if (content.metadata.wordCount >= 10) {
        // Changed from 30
        score += 10;
      }
      if (content.metadata.wordCount >= 100) {
        // Changed from 200
        score += 20;
      }

      // Has headings (max 20 points)
      if (content.headings.length > 0) {
        score += 10;
      }
      if (content.headings.length >= 3) {
        score += 10;
      }

      // Has paragraphs (max 20 points)
      if (content.paragraphs.length >= 1) {
        // Changed from 3
        score += 10;
      }
      if (content.paragraphs.length >= 3) {
        // Changed from 5
        score += 10;
      }

      // Content is not too short or too long (max 10 points)
      const wordCount = content.metadata.wordCount;
      if (wordCount >= 50 && wordCount <= 5000) {
        score += 5;
      }
      if (wordCount >= 200 && wordCount <= 3000) {
        score += 5;
      }

      // Penalize low unique word ratio (indicates repetitive content)
      // Only apply if word count is significant (>50) to avoid false positives on short text
      if (wordCount > 50 && content.metadata.uniqueWordRatio < 0.3) {
        score -= 10;
        logger.debug("Low unique word ratio — possible repetitive content", {
          uniqueWordRatio: content.metadata.uniqueWordRatio.toFixed(2),
        });
      }

      // Penalize boilerplate content
      if (content.metadata.hasBoilerplate) {
        score -= 5;
        logger.debug("Boilerplate content detected");
      }

      return Math.max(0, Math.min(100, score));
    } catch (error) {
      logger.error("Error calculating quality score", { error });
      return 0;
    }
  }
}
