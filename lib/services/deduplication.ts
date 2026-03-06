// lib/services/deduplication.ts
import crypto from "crypto";
import { logger } from "@/lib/utils/logger";

interface PageFingerprint {
  url: string;
  contentHash: string;
  titleHash: string;
  length: number;
}

/**
 * Service for detecting and handling duplicate content across pages
 */
export class DeduplicationService {
  /** Maximum number of fingerprints to retain in memory. Oldest entry is evicted when exceeded. */
  private static readonly MAX_FINGERPRINTS = 5000;

  private fingerprints: Map<string, PageFingerprint> = new Map();
  private duplicateCount: number = 0;

  /**
   * Create a hash of content for comparison
   */
  private createHash(content: string): string {
    // Avoid double work by using a simpler normalization for hashing
    return crypto
      .createHash("sha256")
      .update(content.trim().toLowerCase())
      .digest("hex");
  }

  /**
   * Create a fingerprint for a page
   */
  private createFingerprint(
    url: string,
    title: string,
    content: string
  ): PageFingerprint | null {
    try {
      return {
        url,
        contentHash: this.createHash(content),
        titleHash: this.createHash(title),
        length: content.length,
      };
    } catch (error) {
      logger.error("Failed to create fingerprint", { url, error });
      return null;
    }
  }

  /**
   * Calculate Jaccard similarity between two strings
   */
  private calculateSimilarity(
    content1: string,
    content2: string
  ): number {
    if (content1 === content2) return 1.0;

    // Quick length check
    const len1 = content1.length;
    const len2 = content2.length;
    if (Math.abs(len1 - len2) > Math.max(len1, len2) * 0.3) return 0;

    const set1 = new Set(content1.split(/\s+/));
    const set2 = new Set(content2.split(/\s+/));

    const intersection = new Set([...set1].filter(x => set2.has(x)));
    const union = new Set([...set1, ...set2]);

    return intersection.size / union.size;
  }

  private contentHashLookup: Map<string, string[]> = new Map(); // hash -> urls[]

  /**
   * Check if a page is a duplicate or near-duplicate
   */
  isDuplicate(
    url: string,
    title: string,
    content: string,
    threshold: number = 0.90
  ): boolean {
    try {
      // Step 1: Exact Hash matching (O(1))
      const contentHash = this.createHash(content);
      if (this.contentHashLookup.has(contentHash)) {
        const urls = this.contentHashLookup.get(contentHash)!;
        if (!urls.includes(url)) {
          this.duplicateCount++;
          logger.info("Exact duplicate content detected (hash match)", { url, duplicateOf: urls[0] });
          return true;
        }
      }

      const fingerprint = this.createFingerprint(url, title, content);
      if (!fingerprint) return false;

      // Step 2: Combined checks with EARLY TERMINATION
      for (const [existingUrl, existingFingerprint] of this.fingerprints.entries()) {
        if (existingUrl === url) continue;

        // Fast Check: Title match + Similar length
        if (fingerprint.titleHash === existingFingerprint.titleHash &&
          Math.abs(fingerprint.length - existingFingerprint.length) < 50) {
          this.duplicateCount++;
          return true;
        }

        // Near-match: Only run expensive Jaccard if lengths are close
        if (Math.abs(fingerprint.length - existingFingerprint.length) <= Math.max(fingerprint.length, existingFingerprint.length) * 0.3) {
          const similarity = this.calculateSimilarity(content, this.getContentById(existingUrl) || "");
          if (similarity >= threshold) {
            this.duplicateCount++;
            return true;
          }
        }
      }

      // Not a duplicate — store fingerprint, evicting oldest if over cap
      if (this.fingerprints.size >= DeduplicationService.MAX_FINGERPRINTS) {
        const oldestKey = this.fingerprints.keys().next().value;
        if (oldestKey !== undefined) this.fingerprints.delete(oldestKey);
      }
      this.fingerprints.set(url, fingerprint);

      // Update lookup
      const hashUrls = this.contentHashLookup.get(contentHash) || [];
      hashUrls.push(url);
      this.contentHashLookup.set(contentHash, hashUrls);

      // Store content briefly for similarity comparisons if needed (limit size)
      this.storeContent(url, content);

      return false;
    } catch (error) {
      logger.error("Error during deduplication check", { url, error });
      return false;
    }
  }

  /**
   * Get deduplication statistics
   */
  getStats() {
    return {
      uniquePages: this.fingerprints.size,
      duplicatesFound: this.duplicateCount,
      duplicateRate:
        this.fingerprints.size > 0
          ? Math.round(
            (this.duplicateCount /
              (this.fingerprints.size + this.duplicateCount)) *
            100
          )
          : 0,
    };
  }

  private contentCache: Map<string, string> = new Map();

  private storeContent(url: string, content: string): void {
    if (this.contentCache.size >= 100) {
      const first = this.contentCache.keys().next().value;
      if (first) this.contentCache.delete(first);
    }
    this.contentCache.set(url, content);
  }

  private getContentById(url: string): string | undefined {
    return this.contentCache.get(url);
  }

  /**
   * Reset the service
   */
  reset() {
    this.fingerprints.clear();
    this.contentHashLookup.clear();
    this.contentCache.clear();
    this.duplicateCount = 0;
  }
}
