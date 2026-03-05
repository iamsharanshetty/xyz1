// lib/services/cache.ts
import { createClient } from "@/lib/supabase/server";
import { logger } from "@/lib/utils/logger";
import { Database } from "@/lib/database.types";


interface CacheEntry {
  websiteUrl: string;
  lastScraped: string;
  pagesCount: number;
  status: "completed" | "in_progress" | "failed";
}

/**
 * Simple LRU Cache implementation for intent detection
 */
class LRUCache<K, V> {
  private cache: Map<K, V>;
  private maxSize: number;

  constructor(maxSize: number = 1000) {
    this.cache = new Map();
    this.maxSize = maxSize;
  }

  get(key: K): V | undefined {
    const value = this.cache.get(key);
    if (value !== undefined) {
      // Refresh position (Move to end)
      this.cache.delete(key);
      this.cache.set(key, value);
    }
    return value;
  }

  set(key: K, value: V): void {
    // If exists, delete first to move to the end on re-set
    this.cache.delete(key);
    this.cache.set(key, value);

    if (this.cache.size > this.maxSize) {
      // First entry in Map is the oldest
      const oldestKey = this.cache.keys().next().value;
      if (oldestKey !== undefined) this.cache.delete(oldestKey);
    }
  }

  has(key: K): boolean {
    return this.cache.has(key);
  }

  delete(key: K): boolean {
    return this.cache.delete(key);
  }

  clear(): void {
    this.cache.clear();
  }

  get size(): number {
    return this.cache.size;
  }
}

/**
 * Intent detection cache entry
 */
interface IntentCacheEntry {
  hasIntent: boolean;
  timestamp: number;
  method: "keyword" | "llm" | "cached";
}

export class CacheService {
  private static instance: CacheService;
  private scraperCache: Map<string, CacheEntry>;
  private intentCache: LRUCache<string, IntentCacheEntry>;
  private keyMemoCache: Map<string, string> = new Map();
  private readonly MAX_MEMO_SIZE = 5000;

  private constructor() {
    this.scraperCache = new Map();
    this.intentCache = new LRUCache(2000); // Store up to 2000 intents
  }

  public static getInstance(): CacheService {
    if (!CacheService.instance) {
      CacheService.instance = new CacheService();
    }
    return CacheService.instance;
  }

  /**
   * Generates a normalized cache key for intent detection
   * Memoizes results to avoid redundant string operations
   */
  public generateIntentCacheKey(message: string): string {
    const trimmed = message.trim();
    if (trimmed.length === 0) return "";

    // Check memo cache first
    const cachedKey = this.keyMemoCache.get(trimmed);
    if (cachedKey) return cachedKey;

    // Generate new key
    const key = trimmed
      .toLowerCase()
      .replace(/\s+/g, " ")
      .substring(0, 500);

    // Store in memo cache with eviction
    if (this.keyMemoCache.size >= this.MAX_MEMO_SIZE) {
      const firstKey = this.keyMemoCache.keys().next().value;
      if (firstKey !== undefined) this.keyMemoCache.delete(firstKey);
    }
    this.keyMemoCache.set(trimmed, key);

    return key;
  }

  /**
   * Get cached intent detection result
   */
  public getIntent(message: string): IntentCacheEntry | undefined {
    const key = this.generateIntentCacheKey(message);
    if (!key) return undefined;

    const cached = this.intentCache.get(key);

    // TTL check (24 hours)
    if (cached && Date.now() - cached.timestamp < 24 * 60 * 60 * 1000) {
      return cached;
    }

    if (cached) {
      this.intentCache.delete(key);
    }

    return undefined;
  }

  /**
   * Set intent detection result in cache
   */
  public setIntent(message: string, hasIntent: boolean, method: "keyword" | "llm"): void {
    const key = this.generateIntentCacheKey(message);
    if (!key) return;

    this.intentCache.set(key, {
      hasIntent,
      timestamp: Date.now(),
      method,
    });
  }

  async getScraperStatus(websiteUrl: string): Promise<CacheEntry | null> {
    // Check in-memory cache first
    if (this.scraperCache.has(websiteUrl)) {
      return this.scraperCache.get(websiteUrl)!;
    }

    // Then check database
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("scraping_progress")
      .select("website_url, updated_at, pages_scraped, status")
      .eq("website_url", websiteUrl)
      .order('updated_at', { ascending: false })
      .limit(1)
      .single();

    if (error || !data) {
      return null;
    }

    const entry: CacheEntry = {
      websiteUrl: data.website_url,
      lastScraped: data.updated_at,
      pagesCount: data.pages_scraped,
      status: data.status as "completed" | "in_progress" | "failed",
    };

    // Update in-memory cache
    this.scraperCache.set(websiteUrl, entry);
    return entry;
  }

  async setScraperStatus(entry: CacheEntry): Promise<void> {
    this.scraperCache.set(entry.websiteUrl, entry);

    // Update database (only if we have a job_id, but here we only have URL)
    // Note: This logic seems to assume one record per URL, but schema has job_id.
    // We'll update the latest record for this URL.
    const supabase = await createClient();

    // Find latest job for this URL to update its status
    const { data: latestJob } = await supabase
      .from("scraping_progress")
      .select("job_id")
      .eq("website_url", entry.websiteUrl)
      .order('updated_at', { ascending: false })
      .limit(1)
      .single();

    if (latestJob) {
      await supabase
        .from("scraping_progress")
        .update({
          status: entry.status,
          pages_scraped: entry.pagesCount,
          updated_at: entry.lastScraped,
        })
        .eq("job_id", latestJob.job_id);
    }
  }

  clearScraperCache(): void {
    this.scraperCache.clear();
  }

  /**
   * Clear intent cache
   */
  public clearIntentCache(): void {
    this.intentCache.clear();
    this.keyMemoCache.clear();
  }
}