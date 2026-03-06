// lib/config.ts
// ✅ SAFE: This file can be imported anywhere (client or server)
// ❌ DO NOT add any secrets here!

import { z } from "zod";

const envSchema = z.object({
  // ✅ REMOVED: OPENAI_API_KEY - moved to config.server.ts

  // Public Supabase credentials (safe to expose)
  NEXT_PUBLIC_SUPABASE_URL: z.string().url("Supabase URL must be a valid URL"),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z
    .string()
    .min(1, "Supabase anon key is required"),

  LOG_LEVEL: z
    .enum(["debug", "development", "production"])
    .optional()
    .default("development"),
  MAX_REQUESTS_PER_MINUTE: z.string().optional().default("50"),
  REQUEST_WINDOW_MS: z.string().optional().default("60000"),
  MAX_PAGES_TO_SCRAPE: z.string().optional().default("50"),
  MIN_QUALITY_SCORE: z.string().optional().default("20"),
  CHUNK_SIZE: z.string().optional().default("1000"),
  CHUNK_OVERLAP: z.string().optional().default("200"),
  // Scraping timeout overrides (optional)
  SCRAPING_HTTP_TIMEOUT_MS: z.string().optional().default("15000"),
  SCRAPING_BROWSER_TIMEOUT_MS: z.string().optional().default("12000"),
  SCRAPING_PAGE_WAIT_MS: z.string().optional().default("3000"),
  SCRAPING_RETRY_ATTEMPTS: z.string().optional().default("2"),
});

function validateEnv() {
  try {
    return envSchema.parse({
      // ✅ REMOVED: OPENAI_API_KEY validation
      NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      LOG_LEVEL: process.env.LOG_LEVEL,
      MAX_REQUESTS_PER_MINUTE: process.env.MAX_REQUESTS_PER_MINUTE,
      REQUEST_WINDOW_MS: process.env.REQUEST_WINDOW_MS,
      MAX_PAGES_TO_SCRAPE: process.env.MAX_PAGES_TO_SCRAPE,
      MIN_QUALITY_SCORE: process.env.MIN_QUALITY_SCORE,
      CHUNK_SIZE: process.env.CHUNK_SIZE,
      CHUNK_OVERLAP: process.env.CHUNK_OVERLAP,
      SCRAPING_HTTP_TIMEOUT_MS: process.env.SCRAPING_HTTP_TIMEOUT_MS,
      SCRAPING_BROWSER_TIMEOUT_MS: process.env.SCRAPING_BROWSER_TIMEOUT_MS,
      SCRAPING_PAGE_WAIT_MS: process.env.SCRAPING_PAGE_WAIT_MS,
      SCRAPING_RETRY_ATTEMPTS: process.env.SCRAPING_RETRY_ATTEMPTS,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      const missingVars = error.issues
        .map((e) => `${e.path.join(".")}: ${e.message}`)
        .join("\n");
      throw new Error(`Environment validation failed:\n${missingVars}`);
    }
    throw error;
  }
}

const env = validateEnv();

// Safe integer parsing utility
const safeInt = (val: string | undefined, defaultVal: number): number => {
  if (!val) return defaultVal;
  const parsed = parseInt(val, 10);
  return isNaN(parsed) ? defaultVal : parsed;
};

export const config = {
  // ✅ OpenAI settings (non-secret)
  // ❌ NO API KEY HERE - it's in config.server.ts
  openai: {
    embeddingModel: "text-embedding-3-small" as const,
    maxTokens: 8191,
    batchSize: 100,
    maxRetries: 3,
    retryDelay: 1000,
  },

  supabase: {
    url: env.NEXT_PUBLIC_SUPABASE_URL,
    anonKey: env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    maxBatchSize: 1000,
  },

  ingestion: {
    maxPages: safeInt(env.MAX_PAGES_TO_SCRAPE, 30),
    maxContentLength: 8000,
    chunkSize: safeInt(env.CHUNK_SIZE, 1000),
    chunkOverlap: safeInt(env.CHUNK_OVERLAP, 200),
    maxConcurrentRequests: 5,
    minQualityScore: safeInt(env.MIN_QUALITY_SCORE, 5),
  },

  rateLimit: {
    maxRequestsPerMinute: safeInt(env.MAX_REQUESTS_PER_MINUTE, 50),
    requestWindow: safeInt(env.REQUEST_WINDOW_MS, 60000),
  },

  scraping: {
    httpTimeout: safeInt(env.SCRAPING_HTTP_TIMEOUT_MS, 15000),
    browserTimeout: safeInt(env.SCRAPING_BROWSER_TIMEOUT_MS, 12000),
    pageWaitTime: safeInt(env.SCRAPING_PAGE_WAIT_MS, 3000),
    retryAttempts: safeInt(env.SCRAPING_RETRY_ATTEMPTS, 2),
  },

  intentDetection: {
    strongKeywords: [
      "buy now",
      "purchase now",
      "sign me up",
      "place an order",
      "ready to buy",
      "checkout",
      "add to cart",
      "subscribe now",
      "get started now",
    ],
    moderateKeywords: [
      "buy",
      "purchase",
      "demo",
      "quote",
      "pricing",
      "price",
      "cost",
      "trial",
      "interested",
      "contact",
      "schedule",
      "book",
      "sign up",
      "register",
    ],
    negativeKeywords: [
      "don't want",
      "not interested",
      "no thanks",
      "cancel",
      "unsubscribe",
      "not now",
      "maybe later",
      "just browsing",
      "just looking",
    ],
    cacheTTL: 60 * 60 * 1000,
    maxCacheSize: 1000,
  },
} as const;

export type Config = typeof config;
export type OpenAIConfig = typeof config.openai;
export type SupabaseConfig = typeof config.supabase;
export type IngestionConfig = typeof config.ingestion;
export type RateLimitConfig = typeof config.rateLimit;
export type ScrapingConfig = typeof config.scraping;
export type IntentDetectionConfig = typeof config.intentDetection;
