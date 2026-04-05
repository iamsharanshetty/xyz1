// lib/services/embeddings.ts - UPDATED FOR FIXED SQL FUNCTION
// ✅ IMPORTANT: This matches the SQL function with p_website_url parameter

import OpenAI from "openai";
import { createServiceClient } from "@/lib/supabase/service";
import crypto from "crypto";
import { logger } from "@/lib/utils/logger";

// Lazy initialization to avoid build-time errors
let openaiClient: OpenAI | null = null;
function getOpenAIClient(): OpenAI {
  if (!openaiClient) {
    if (!process.env.OPENAI_API_KEY) {
      throw new Error("OPENAI_API_KEY environment variable is required");
    }
    openaiClient = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY,
    });
  }
  return openaiClient;
}

// =====================================================
// CONFIGURATION
// =====================================================
const EMBEDDING_CONFIG = {
  model: "text-embedding-3-small",
  dimensions: 1536,
  batchSize: 100,
  cache: {
    enabled: true,
    ttl: 24 * 60 * 60 * 1000, // 24 hours
  },
  search: {
    defaultThreshold: 0.2, // ✅ Lowered from 0.25
    minThreshold: 0.1, // ✅ Lowered from 0.15
    maxThreshold: 0.8,
    adaptiveThreshold: true,
    hybridSearch: true,
    keywordWeight: 0.3,
  },
};

// =====================================================
// TYPES
// =====================================================
interface SearchResult {
  id: string | number; // ✅ Changed from string to string | number to handle both UUID and bigint
  website_url: string;
  page_url: string;
  content: string; // ✅ Renamed from content_section
  similarity: number;
  metadata: any;
  match_type: "semantic" | "keyword" | "hybrid";
}

interface SearchOptions {
  threshold?: number;
  matchCount?: number;
  hybridSearch?: boolean;
  adaptiveThreshold?: boolean;
}

// =====================================================
// EMBEDDING CACHE
// =====================================================
const embeddingCache = new Map<
  string,
  { embedding: number[]; timestamp: number }
>();

function getCacheKey(text: string): string {
  return crypto.createHash("sha256").update(text).digest("hex");
}

function getCachedEmbedding(text: string): number[] | null {
  if (!EMBEDDING_CONFIG.cache.enabled) return null;
  const key = getCacheKey(text);
  const cached = embeddingCache.get(key);

  if (cached && Date.now() - cached.timestamp < EMBEDDING_CONFIG.cache.ttl) {
    return cached.embedding;
  }

  if (cached) embeddingCache.delete(key);
  return null;
}

function setCachedEmbedding(text: string, embedding: number[]): void {
  if (!EMBEDDING_CONFIG.cache.enabled) return;

  const key = getCacheKey(text);
  embeddingCache.set(key, { embedding, timestamp: Date.now() });

  // Clean old cache
  if (embeddingCache.size > 1000) {
    const now = Date.now();
    for (const [k, v] of embeddingCache.entries()) {
      if (now - v.timestamp > EMBEDDING_CONFIG.cache.ttl) {
        embeddingCache.delete(k);
      }
    }
  }
}

// =====================================================
// URL NORMALIZATION
// =====================================================
function normalizeUrl(url: string): string[] {
  try {
    const urlObj = new URL(url);
    const variations = new Set<string>();

    variations.add(url);

    const withSlash = url.endsWith("/") ? url : `${url}/`;
    const withoutSlash = url.endsWith("/") ? url.slice(0, -1) : url;
    variations.add(withSlash);
    variations.add(withoutSlash);

    variations.add(urlObj.origin);
    variations.add(`${urlObj.origin}/`);

    if (urlObj.hostname.startsWith("www.")) {
      const withoutWww = url.replace("www.", "");
      variations.add(withoutWww);
      variations.add(withoutWww.endsWith("/") ? withoutWww : `${withoutWww}/`);
    } else {
      const withWww = url.replace("://", "://www.");
      variations.add(withWww);
      variations.add(withWww.endsWith("/") ? withWww : `${withWww}/`);
    }

    return Array.from(variations);
  } catch {
    return [url];
  }
}

// =====================================================
// QUERY ENHANCEMENT
// =====================================================
function enhanceQuery(query: string, websiteUrl: string): string {
  try {
    const urlObj = new URL(websiteUrl.startsWith("http") ? websiteUrl : `https://${websiteUrl}`);
    const domain = urlObj.hostname.replace("www.", "");
    const siteName = domain ? domain.split(".")[0] : "";

    if (siteName && query.toLowerCase().includes(siteName.toLowerCase())) {
      return query;
    }

    return `${query} [Context: ${siteName} website]`;
  } catch {
    return query;
  }
}

// =====================================================
// KEYWORD EXTRACTION
// =====================================================
const extractKeywordsStopWords = new Set([
  "a", "an", "and", "are", "as", "at", "be", "by", "for", "from", "has",
  "he", "in", "is", "it", "its", "of", "on", "that", "the", "to", "was",
  "will", "with", "what", "where", "when", "who", "how",
]);

function extractKeywords(text: string): string[] {
  const keywords: string[] = [];
  const regex = /\w+/g;
  let match;

  while ((match = regex.exec(text)) !== null && keywords.length < 10) {
    const word = match[0].toLowerCase();
    if (word.length > 2 && !extractKeywordsStopWords.has(word)) {
      keywords.push(word);
    }
  }
  return keywords;
}

// =====================================================
// CORE FUNCTIONS
// =====================================================
export async function generateEmbedding(text: string): Promise<number[]> {
  try {
    const cached = getCachedEmbedding(text);
    if (cached) return cached;

    const cleanText = text.replace(/\s+/g, " ").trim().slice(0, 8000);
    if (!cleanText) throw new Error("Empty text");

    const response = await getOpenAIClient().embeddings.create({
      model: EMBEDDING_CONFIG.model,
      input: cleanText,
      dimensions: EMBEDDING_CONFIG.dimensions,
    });

    const embedding = response.data[0].embedding;

    // Validate dimensions to catch truncated/malformed API responses before caching
    if (!Array.isArray(embedding) || embedding.length !== EMBEDDING_CONFIG.dimensions) {
      throw new Error(
        `Invalid embedding dimensions: expected ${EMBEDDING_CONFIG.dimensions}, got ${embedding?.length ?? 0}`
      );
    }

    setCachedEmbedding(text, embedding);

    return embedding;
  } catch (error: any) {
    logger.error("❌ Embedding error:", { message: error.message, stack: error.stack });
    throw error;
  }
}

export async function generateEmbeddings(texts: string[]): Promise<number[][]> {
  const embeddings: number[][] = [];
  const client = getOpenAIClient();

  for (let i = 0; i < texts.length; i += EMBEDDING_CONFIG.batchSize) {
    const batch = texts.slice(i, i + EMBEDDING_CONFIG.batchSize);

    try {
      // Find uncached texts
      const cleanBatch = batch.map(t => t.replace(/\s+/g, " ").trim().slice(0, 8000));
      const uncachedIndexes: number[] = [];
      const uncachedTexts: string[] = [];
      const batchEmbeddings: number[][] = new Array(batch.length);

      for (let j = 0; j < cleanBatch.length; j++) {
        const cached = getCachedEmbedding(cleanBatch[j]);
        if (cached) {
          batchEmbeddings[j] = cached;
        } else if (cleanBatch[j]) {
          uncachedIndexes.push(j);
          uncachedTexts.push(cleanBatch[j]);
        }
      }

      if (uncachedTexts.length > 0) {
        // Request all remaining texts in a single batch API call
        const response = await client.embeddings.create({
          model: EMBEDDING_CONFIG.model,
          input: uncachedTexts,
          dimensions: EMBEDDING_CONFIG.dimensions,
        });

        // Store responses and cache them
        for (let j = 0; j < response.data.length; j++) {
          const originalIndex = uncachedIndexes[j];
          const embedding = response.data[j].embedding;
          batchEmbeddings[originalIndex] = embedding;
          setCachedEmbedding(uncachedTexts[j], embedding);
        }
      }

      embeddings.push(...batchEmbeddings.filter(Boolean));
    } catch (e: any) {
      logger.error("❌ Batch embed error", { error: e.message });
      // Fallback: try one by one on batch failure
      for (const text of batch) {
        try {
          embeddings.push(await generateEmbedding(text));
        } catch (singleErr: any) {
          logger.error("❌ Single embed error", { error: singleErr.message });
          throw new Error(`Failed to generate embedding for text chunk: ${singleErr.message}`);
        }
      }
    }
  }

  return embeddings;
}

// =====================================================
// SEMANTIC SEARCH
// ✅ UPDATED: Uses correct parameter name p_website_url
// =====================================================
async function semanticSearch(
  queryEmbedding: number[],
  websiteUrls: string[],
  threshold: number,
  matchCount: number
): Promise<SearchResult[]> {
  const supabase = createServiceClient();

  const searchPromises = websiteUrls.map(async (url) => {
    const { data, error } = await supabase.rpc(
      "match_website_embeddings",
      {
        query_embedding: queryEmbedding as unknown as string,
        match_threshold: threshold,
        match_count: matchCount * 2,
        p_website_url: url,
      }
    );

    if (error) {
      logger.warn(`⚠️  RPC error for ${url}:`, { error });
      return [];
    }

    // Chain map directly to avoid intermediate array if possible
    return (data && (data as any[]).length > 0)
      ? (data as any[]).map((d: any) => {
        d.match_type = "semantic";
        return d as SearchResult;
      })
      : [];
  });

  const resultsArrays = await Promise.all(searchPromises);
  const allResultsMap = new Map<any, SearchResult>();

  // Use a more memory-efficient aggregation with Map-based deduplication
  // and direct Map processing to avoid unnecessary Array.from() until the very end
  for (const results of resultsArrays) {
    if (!results) continue;
    for (const item of results) {
      if (!allResultsMap.has(item.id)) {
        allResultsMap.set(item.id, item);
      }
    }
  }

  // Convert to array and sort directly
  return [...allResultsMap.values()]
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, matchCount);
}

// =====================================================
// KEYWORD SEARCH
// =====================================================
async function keywordSearch(
  query: string,
  websiteUrls: string[],
  matchCount: number
): Promise<SearchResult[]> {
  const supabase = createServiceClient();
  const keywords = extractKeywords(query);

  if (keywords.length === 0) return [];

  try {
    // ✅ FIXED: Thorough sanitization for user input to prevent injection
    const safeKeywords = keywords
      .map(k => k.replace(/[()[\],.:*%_"'\\;|!&|<>]/g, '').trim())
      .filter(k => k.length >= 2) // At least 2 chars
      .slice(0, 3); // Limit to top 3 keywords

    if (safeKeywords.length === 0) return [];

    const { data, error } = await supabase
      .from("website_embeddings")
      .select("id, website_url, page_url, content, metadata")
      .in("website_url", websiteUrls)
      .textSearch("content", safeKeywords.join(" | "))
      .limit(matchCount);

    if (error) return [];

    return (data || []).map((item) => ({
      id: item.id,
      website_url: item.website_url,
      page_url: item.page_url,
      content: item.content,
      similarity: 0.5,
      metadata: item.metadata,
      match_type: "keyword" as const,
    }));
  } catch (error) {
    logger.error("❌ Keyword search error:", { error });
    return [];
  }
}

// Add this class to lib/services/embeddings.ts

export class EmbeddingService {
  async deleteWebsiteEmbeddings(
    websiteUrl: string,
    supabase: any = null
  ): Promise<void> {
    if (!supabase) supabase = createServiceClient();
    const urlVariations = normalizeUrl(websiteUrl);

    const { error } = await supabase
      .from("website_embeddings")
      .delete()
      .in("website_url", urlVariations);

    if (error) {
      throw new Error(`Failed to delete embeddings: ${error.message}`);
    }

    logger.info(`🗑️ Deleted embeddings for ${websiteUrl}`);
  }

  /**
   * OPTIMIZATION 2: Deduplicate similar chunks to reduce redundancy
   */
  private deduplicateChunks(chunks: string[]): string[] {
    const unique: string[] = [];
    const seen = new Set<string>();

    for (const chunk of chunks) {
      // Create a fingerprint of the chunk
      const fingerprint = this.createChunkFingerprint(chunk);

      if (!seen.has(fingerprint)) {
        seen.add(fingerprint);
        unique.push(chunk);
      } else {
        logger.debug(`  Skipped duplicate chunk`);
      }
    }

    return unique;
  }

  /**
   * Create a simple fingerprint for chunk comparison
   */
  private createChunkFingerprint(text: string): string {
    // Normalize and create a simple hash
    const normalized = text
      .toLowerCase()
      .replace(/\s+/g, " ")
      .trim()
      .substring(0, 200);

    return normalized;
  }

  /**
   * OPTIMIZATION 3: Filter out low-value chunks
   * ✅ FIXED: Preserve contact information chunks (addresses, phones, emails,
   * hours) even when they are short or lack sentence terminators.
   */
  private filterLowValueChunks(chunks: string[]): string[] {
    // Patterns that identify high-value contact / location data
    const CONTACT_INFO_PATTERNS = [
      /\b\d{1,5}\s+[A-Za-z]+/,                       // street address digit
      /\(\d{3}\)\s*\d{3}[-.]\d{4}/,                  // US phone (xxx) xxx-xxxx
      /\+?\d[\d\s.()-]{6,}/,                           // generic phone number
      /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/, // email address
      /\b(hours?|open|closed|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i, // hours
      /\b(address|location|directions|find us|visit us|come visit|stop by)\b/i, // location cues
      /\b[A-Z]{2}\s+\d{5}\b/,                         // US ZIP code
    ];

    return chunks.filter((chunk) => {
      const wordCount = chunk.split(/\s+/).length;

      // Always keep chunks that contain contact / location information
      if (CONTACT_INFO_PATTERNS.some((p) => p.test(chunk))) {
        return wordCount >= 3; // only discard single-word noise
      }

      // Skip very short non-contact chunks (less than 5 words)
      if (wordCount < 5) {
        return false;
      }

      // Skip chunks that are mostly boilerplate
      const boilerplatePatterns = [
        /^(copyright|all rights reserved)/i,
        /^(terms of service|privacy policy)/i,
        /^(cookie|cookies|we use cookies)/i,
        /^(subscribe|sign up|newsletter)/i,
      ];

      for (const pattern of boilerplatePatterns) {
        if (pattern.test(chunk)) {
          return false;
        }
      }

      // Check for meaningful content (should have sentence structure)
      const hasSentences = /[.!?]/.test(chunk);
      const hasWords = wordCount >= 20;

      return hasSentences && hasWords;
    });
  }

  /**
   * Generate embedding with retry logic and rate limiting
   */
  async generateEmbedding(text: string): Promise<number[]> {
    if (!text || text.trim().length === 0) {
      throw new Error("Cannot generate embedding for empty text");
    }

    try {

      const response = await getOpenAIClient().embeddings.create({
        model: EMBEDDING_CONFIG.model,
        input: text.slice(0, 8000),
        dimensions: EMBEDDING_CONFIG.dimensions,
      });
      if (!response.data || response.data.length === 0) {
        throw new Error("No embedding returned from API");
      }
      return response.data[0].embedding;
    } catch (error) {
      throw error;
    }
  }



  async storeEmbeddings(
    websiteUrl: string,
    pageUrl: string,
    content: string,
    metadata: any,
    supabase: any = null
  ): Promise<{ chunksSaved: number; chunksCreated: number; chunksSkipped: number }> {
    // Guard: empty inputs cause silent zero-row inserts with no error
    if (!websiteUrl || typeof websiteUrl !== 'string' || websiteUrl.trim().length === 0) {
      throw new Error("websiteUrl is required for storing embeddings");
    }
    if (!content || typeof content !== 'string' || content.trim().length === 0) {
      logger.warn("storeEmbeddings: empty content, skipping", { pageUrl });
      return { chunksSaved: 0, chunksCreated: 0, chunksSkipped: 1 };
    }

    if (!supabase) supabase = createServiceClient();

    // Split content into chunks (approx 1000 chars each)
    const chunks = this.splitIntoChunks(content, 1000);

    // ✅ Explicitly pull out buttons/images before spreading metadata
    // This ensures they are only stored once (in chunk 0) and not duplicated
    // across every chunk's metadata via the spread.
    const buttons: any[] = Array.isArray(metadata?.buttons) ? metadata.buttons : [];
    const images: any[] = Array.isArray(metadata?.images) ? metadata.images : [];

    // Build a clean base metadata object that never contains buttons/images at the top level
    const baseMetadata = { ...metadata };
    if (baseMetadata.buttons) delete baseMetadata.buttons;
    if (baseMetadata.images) delete baseMetadata.images;

    // Prepend source context header to each chunk for better retrieval quality
    const augmentedChunks = chunks.map(chunk => {
      const title = baseMetadata?.title || baseMetadata?.originalName || "";
      const source = baseMetadata?.sourceType === 'file'
        ? `File: ${baseMetadata?.originalName || ""}`
        : `Source: ${baseMetadata?.title || ""}`;
      return `[${source}] ${title ? `Title: ${title}` : ""}\n\n${chunk}`;
    });

    const embeddings = await generateEmbeddings(augmentedChunks);

    // Prepare records — buttons/images only go into chunk index 0 to avoid duplication
    const records = chunks.map((chunk, index) => ({
      website_url: websiteUrl,
      page_url: pageUrl,
      content: augmentedChunks[index],
      embedding: embeddings[index],
      metadata: {
        ...baseMetadata,
        chunkIndex: index,
        totalChunks: chunks.length,
        // ✅ Attach buttons/images only to the first chunk
        ...(index === 0 && buttons.length > 0 && { buttons }),
        ...(index === 0 && images.length > 0 && { images }),
      },
    }));

    // Insert into database in batches to optimize memory and avoid payload too large errors
    const BATCH_SIZE = 100;
    try {
      for (let i = 0; i < records.length; i += BATCH_SIZE) {
        const batchList = records.slice(i, i + BATCH_SIZE);
        const { error } = await supabase.from("website_embeddings").insert(batchList);

        if (error) {
          throw new Error(`Failed to store embeddings at batch ${i}: ${error.message}`);
        }
      }
    } catch (insertError: any) {
      // Manual transaction rollback
      console.warn(`Rollback triggered for ${pageUrl} due to batch insert failure.`);
      await supabase.from("website_embeddings").delete().eq("page_url", pageUrl);
      throw insertError;
    }

    logger.info("✅ Stored embeddings", {
      websiteUrl,
      pageUrl,
      chunks: records.length,
      buttons: buttons.length,
      images: images.length,
    });

    return {
      chunksSaved: records.length,
      chunksCreated: records.length,
      chunksSkipped: 0,
    };
  }

  /**
   * Get buttons for a website or specific page.
   *
   * ✅ FIX: Uses all URL variations (www / no-www / trailing-slash) so that data
   * stored under any normalised form of the URL is always found.
   * ✅ FIX: Filters to only rows that actually contain a `buttons` key in
   * metadata, avoiding a full-table scan across all chunks.
   */
  async getPageButtons(
    websiteUrl: string,
    pageUrl?: string,
    supabase: any = null
  ): Promise<any[]> {
    if (!supabase) supabase = createServiceClient();

    try {
      // Resolve all URL variations so the lookup is URL-form-agnostic
      const urlVariations = normalizeUrl(websiteUrl);

      let query = supabase
        .from("website_embeddings")
        .select("metadata")
        .in("website_url", urlVariations)
        // Only fetch rows where buttons were stored (chunk index 0)
        .not("metadata->buttons", "is", null);

      if (pageUrl) {
        // Also try page-URL variations for the specific page
        const pageUrlVariations = normalizeUrl(pageUrl);
        query = query.in("page_url", pageUrlVariations);
      }

      const { data, error } = await query;

      if (error) {
        logger.warn("Failed to retrieve buttons", { error, websiteUrl });
        return [];
      }

      // Deduplicate by text + href key
      const buttons: any[] = [];
      const seen = new Map<string, boolean>();

      for (const item of data || []) {
        const meta = item.metadata || {};
        if (Array.isArray(meta.buttons)) {
          for (const button of meta.buttons) {
            const key = `${button.text}_${button.href || ''}`;
            if (!seen.has(key)) {
              seen.set(key, true);
              buttons.push(button);
            }
          }
        }
      }

      logger.debug("getPageButtons result", {
        websiteUrl,
        urlVariations,
        found: buttons.length,
      });

      return buttons;
    } catch (error) {
      logger.warn("Error retrieving buttons", { error, websiteUrl });
      return [];
    }
  }

  /**
   * Get images for a website or specific page.
   *
   * ✅ FIX: Uses all URL variations (www / no-www / trailing-slash) so that data
   * stored under any normalised form of the URL is always found.
   * ✅ FIX: Filters to only rows that actually contain an `images` key in
   * metadata, avoiding a full-table scan across all chunks.
   */
  async getPageImages(
    websiteUrl: string,
    pageUrl?: string,
    supabase: any = null
  ): Promise<any[]> {
    if (!supabase) supabase = createServiceClient();

    try {
      // Resolve all URL variations so the lookup is URL-form-agnostic
      const urlVariations = normalizeUrl(websiteUrl);

      let query = supabase
        .from("website_embeddings")
        // ✅ FIX: Also select page_url so callers can score page-level relevance
        .select("metadata, page_url")
        .in("website_url", urlVariations)
        // Only fetch rows where images were stored (chunk index 0)
        .not("metadata->images", "is", null);

      if (pageUrl) {
        const pageUrlVariations = normalizeUrl(pageUrl);
        query = query.in("page_url", pageUrlVariations);
      }

      const { data, error } = await query;

      if (error) {
        logger.warn("Failed to retrieve images", { error, websiteUrl });
        return [];
      }

      // Deduplicate images by src URL
      // ✅ FIX: Enrich each image with its source page_url for downstream scoring
      const images: any[] = [];
      const seen = new Set<string>();

      for (const item of data || []) {
        const meta = item.metadata || {};
        const sourcePageUrl: string = item.page_url || "";
        if (Array.isArray(meta.images)) {
          for (const image of meta.images) {
            if (image.src && !seen.has(image.src)) {
              seen.add(image.src);
              // Attach pageUrl to the image object so the AI agent can use it
              images.push({ ...image, pageUrl: sourcePageUrl });
            }
          }
        }
      }

      logger.debug("getPageImages result", {
        websiteUrl,
        urlVariations,
        found: images.length,
      });

      return images;
    } catch (error) {
      logger.warn("Error retrieving images", { error, websiteUrl });
      return [];
    }
  }

  /**
   * Get buttons filtered by action type
   */
  async getButtonsByActionType(
    websiteUrl: string,
    actionType: string,
    supabase: any = null
  ): Promise<any[]> {
    const allButtons = await this.getPageButtons(websiteUrl, undefined, supabase);
    return allButtons.filter((button: any) => button.actionType === actionType);
  }

  private splitIntoChunks(text: string, chunkSize: number): string[] {
    const chunks: string[] = [];

    // Split on sentence terminators but also on newlines (important for
    // structured contact info blocks that often have no trailing punctuation)
    const lines = text.split(/\n+/);
    let currentChunk = "";

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;

      // Split line into sentences
      const sentences = trimmed.match(/[^.!?]+[.!?]*/g) || [trimmed];

      for (const sentence of sentences) {
        if ((currentChunk + " " + sentence).length > chunkSize && currentChunk) {
          chunks.push(currentChunk.trim());
          currentChunk = sentence;
        } else {
          currentChunk = currentChunk ? currentChunk + " " + sentence : sentence;
        }
      }

      // Flush at line boundary to keep contact-info lines intact as their own chunk
      // when they are standalone info (address, phone, etc.)
      const CONTACT_LINE_PATTERNS = [
        /\b\d{1,5}\s+[A-Za-z]/,
        /\(\d{3}\)\s*\d{3}[-.]\d{4}/,
        /\+?\d[\d\s.()-]{6,}/,
        /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/,
        /\b[A-Z]{2}\s+\d{5}\b/,
      ];
      const isContactLine = CONTACT_LINE_PATTERNS.some((p) => p.test(trimmed));
      if (isContactLine && currentChunk.length > 0) {
        // Flush and start fresh so contact info stays in its own chunk
        chunks.push(currentChunk.trim());
        currentChunk = "";
      }
    }

    if (currentChunk) {
      chunks.push(currentChunk.trim());
    }

    // Keep chunks with any real content (lowered from 20 to 10 chars)
    return chunks.filter((chunk) => chunk.length > 10);
  }

  async getEmbeddingStats(
    websiteUrl: string,
    supabase: any
  ): Promise<{
    totalChunks: number;
    uniquePages: number;
    avgSimilarity?: number;
    sampleEmbeddings?: any[];
  }> {
    const urlVariations = normalizeUrl(websiteUrl);

    // Get total count and sample embeddings
    const { data, error, count } = await supabase
      .from("website_embeddings")
      .select("id, page_url, content, metadata", { count: "exact" }) // ✅ Updated column name
      .in("website_url", urlVariations)
      .limit(5);

    if (error) {
      throw new Error(`Failed to get embedding stats: ${error.message}`);
    }

    const uniquePages = new Set(data?.map((d: any) => d.page_url) || []).size;

    return {
      totalChunks: count || 0,
      uniquePages,
      sampleEmbeddings: data || [],
    };
  }

  async testEmbeddingSearch(
    websiteUrl: string,
    query: string,
    _supabase?: any
  ): Promise<{
    success: boolean;
    query: string;
    resultsFound: number;
    topResults: any[];
    topScores: number[];
    avgSimilarity: number;
  }> {
    try {
      // Use the existing searchSimilarContent function
      const results = await searchSimilarContent(query, websiteUrl, {
        matchCount: 5,
        threshold: 0.1,
      });

      const topScores = results.map((r) => r.similarity);
      const avgSimilarity =
        results.length > 0
          ? results.reduce((sum, r) => sum + r.similarity, 0) / results.length
          : 0;

      return {
        success: true,
        query,
        resultsFound: results.length,
        topResults: results.slice(0, 3).map((r) => ({
          page_url: r.page_url,
          similarity: r.similarity,
          match_type: r.match_type,
          content_preview: r.content.substring(0, 200) + "...", // ✅ Updated column name
        })),
        topScores,
        avgSimilarity,
      };
    } catch (error) {
      logger.error("Test search error:", { error });
      return {
        success: false,
        query,
        resultsFound: 0,
        topResults: [],
        topScores: [],
        avgSimilarity: 0,
      };
    }
  }

}

// =====================================================
// MAIN SEARCH FUNCTION
// =====================================================
export async function searchSimilarContent(
  query: string,
  websiteUrl: string,
  options: SearchOptions = {}
): Promise<SearchResult[]> {
  const {
    threshold = EMBEDDING_CONFIG.search.defaultThreshold,
    matchCount = 5,
    hybridSearch = EMBEDDING_CONFIG.search.hybridSearch,
    adaptiveThreshold = EMBEDDING_CONFIG.search.adaptiveThreshold,
  } = options;

  logger.info("🔍 Search start:", {
    query: query.substring(0, 50),
    websiteUrl,
    threshold,
  });

  try {
    const urlVariations = normalizeUrl(websiteUrl);
    const enhancedQuery = enhanceQuery(query, websiteUrl);
    const queryEmbedding = await generateEmbedding(enhancedQuery);

    let semanticResults: SearchResult[] = [];
    let keywordResults: SearchResult[] = [];

    // Adaptive threshold
    let currentThreshold = threshold;
    let attempts = 0;

    while (semanticResults.length === 0 && attempts < 3) {
      semanticResults = await semanticSearch(
        queryEmbedding,
        urlVariations,
        currentThreshold,
        matchCount
      );

      if (semanticResults.length === 0 && adaptiveThreshold) {
        currentThreshold = Math.max(
          currentThreshold - 0.05,
          EMBEDDING_CONFIG.search.minThreshold
        );
        attempts++;
        logger.debug(`🔄 Lowering threshold to ${currentThreshold}`);
      } else {
        break;
      }
    }

    // Keyword search
    if (hybridSearch) {
      keywordResults = await keywordSearch(query, urlVariations, matchCount);
    }

    // Merge results
    const resultMap = new Map<string | number, SearchResult>();

    for (const result of [...semanticResults, ...keywordResults]) {
      const existing = resultMap.get(result.id);

      if (!existing) {
        resultMap.set(result.id, result);
      } else {
        const hybridScore =
          existing.similarity * (1 - EMBEDDING_CONFIG.search.keywordWeight) +
          result.similarity * EMBEDDING_CONFIG.search.keywordWeight;

        resultMap.set(result.id, {
          ...existing,
          similarity: Math.max(existing.similarity, hybridScore),
          match_type: "hybrid",
        });
      }
    }

    const finalResults = Array.from(resultMap.values())
      .sort((a, b) => b.similarity - a.similarity)
      .slice(0, matchCount);

    logger.info("✅ Search complete:", {
      semantic: semanticResults.length,
      keyword: keywordResults.length,
      final: finalResults.length,
      topScore: finalResults[0]?.similarity,
    });

    return finalResults;
  } catch (error: any) {
    logger.error("❌ Search error:", { message: error.message, stack: error.stack });
    throw error;
  }
}

export async function getWebsiteEmbeddingsStats(websiteUrl: string) {
  const supabase = createServiceClient();
  const urlVariations = normalizeUrl(websiteUrl);

  const { data, error } = await supabase
    .from("website_embeddings")
    .select("id, page_url", { count: "exact" })
    .in("website_url", urlVariations);

  if (error) return null;

  return {
    totalChunks: data?.length || 0,
    uniquePages: new Set(data?.map((d) => d.page_url)).size,
  };
}
