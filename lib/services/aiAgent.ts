// lib/services/aiAgent.ts - OPTIMIZED VERSION
// ✅ FIXED: Hybrid intent detection (keywords first, LLM fallback with caching)

import { openai } from "@/lib/openai";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { logger } from "@/lib/utils/logger";
import { config } from "@/lib/config";
import { CacheService } from "./cache";
import { LangChainService } from "./langchainService";
import { CRMService } from "./crmService";
import { EmbeddingService } from "./embeddings";
import type { AgentSettings, LeadData } from "@/types/agent";
import { AGENT_SETTINGS_DEFAULTS } from "@/types/agent";
import { parsePhoneNumber, isValidPhoneNumber } from "libphonenumber-js";
import { isValidCompanyName, validateAndSanitizeUrl } from "@/lib/utils/validation";

// Helper for comprehensive URL normalization
function normalizeUrlVariations(url: string): string[] {
  try {
    const urlObj = new URL(url);
    const variations = new Set<string>();

    // Base variations
    variations.add(url);
    const withSlash = url.endsWith("/") ? url : `${url}/`;
    const withoutSlash = url.endsWith("/") ? url.slice(0, -1) : url;
    variations.add(withSlash);
    variations.add(withoutSlash);

    // Origin variations
    variations.add(urlObj.origin);
    variations.add(`${urlObj.origin}/`);

    // WWW variations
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
    return [url, url.endsWith("/") ? url.slice(0, -1) : `${url}/`];
  }
}

export interface AgentMessage {
  role: "user" | "assistant" | "system";
  content: string;
}

export type { LeadData } from "@/types/agent";

export interface AgentContext {
  agentId: string;
  websiteUrl: string;
  role: "sales" | "support" | "training" | "custom";
  persona?: string;
  tone?: string;
  customInstructions?: string;
  conversationHistory: AgentMessage[];
  calendarUrl?: string;
  /** When true, the AI is instructed to guide users toward the inline booking form */
  appointmentEnabled?: boolean;
  appointmentServiceName?: string;
  /** When true, agent has its own booking page — AI should redirect, not show inline form */
  hasExternalBookingPage?: boolean;
}

export class AIAgentService {
  private _langChainService: LangChainService;
  private crmService: CRMService;

  constructor() {
    this._langChainService = new LangChainService();
    this.crmService = new CRMService();
  }

  /**
   * Expand query to improve matching
   */
  private expandQuery(query: string, websiteUrl: string): string {
    try {
      const urlObj = new URL(websiteUrl);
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

  /**
   * Detect if a query is a factual/contact-info query that needs a lower
   * similarity threshold to reliably retrieve address, phone, hours, etc.
   */
  private isFactualContactQuery(query: string): boolean {
    const lower = query.toLowerCase();
    return [
      "address", "location", "where", "directions", "find you", "find us",
      "phone", "call", "contact", "email", "hours", "open", "closed", "timing",
      "zip", "city", "state", "street", "avenue", "road", "suite",
    ].some((kw) => lower.includes(kw));
  }

  /**
   * Search for relevant context using vector embeddings
   */
  private async searchContext(
    websiteUrl: string,
    query: string,
    agentId?: string,
    settings?: AgentSettings
  ): Promise<string[]> {
    try {
      const supabase = createServiceClient();
      const rawCount = settings?.contextRetrievalCount;
      const rawThreshold = settings?.matchThreshold;

      const contextRetrievalCount = typeof rawCount === 'number' && !isNaN(rawCount)
        ? rawCount
        : AGENT_SETTINGS_DEFAULTS.contextRetrievalCount;

      // ✅ FIX: Cap threshold at 0.35 to prevent over-filtering.
      // Agent settings can set thresholds like 0.5 which block factual queries.
      const rawMatchThreshold = typeof rawThreshold === 'number' && !isNaN(rawThreshold)
        ? rawThreshold
        : 0.15;
      // Never allow threshold above 0.35 — anything higher routinely misses factual content
      const effectiveThresholdCap = 0.35;
      const matchThreshold = Math.min(rawMatchThreshold, effectiveThresholdCap);

      // ✅ FIX: Use an even lower threshold for factual / contact-info queries
      // (address, phone, hours, etc.) because these chunks may have lower cosine
      // similarity scores than policy/service content.
      const isFactual = this.isFactualContactQuery(query);
      const finalThreshold = isFactual ? Math.min(matchThreshold, 0.1) : matchThreshold;

      const validatedCount = Math.min(Math.max(contextRetrievalCount, 1), 10);
      const validatedThreshold = Math.min(Math.max(finalThreshold, 0.01), 0.99);

      // ✅ QUERY EXPANSION: Enhance query to improve matching
      const expandedQuery = this.expandQuery(query, websiteUrl);

      logger.debug("Context search with configurable parameters", {
        websiteUrl,
        agentId,
        originalQuery: query.substring(0, 50),
        expandedQuery: expandedQuery.substring(0, 100),
        count: validatedCount,
        threshold: validatedThreshold,
        fromSettings: typeof rawCount === 'number' || typeof rawThreshold === 'number',
      });

      // ✅ STEP 1: Generate embedding for the expanded query
      const queryEmbedding = await openai.embeddings.create({
        model: config.openai.embeddingModel,
        input: expandedQuery.slice(0, 8000), // Ensure within limits
      });

      if (!queryEmbedding.data || queryEmbedding.data.length === 0) {
        throw new Error("No embedding returned from OpenAI");
      }
      const embeddingVector = queryEmbedding.data[0].embedding;

      // ✅ CRITICAL FIX: Try multiple URL variations to handle trailing slash inconsistencies
      const urlVariations = normalizeUrlVariations(websiteUrl);

      const fileUrlSet = new Set<string>();

      // ✅ NEW: Include uploaded files in the search scope
      if (agentId) {
        try {
          // Fetch unique file URLs associated with this agent
          const { data: fileData, error: fileError } = await supabase
            .from("website_embeddings")
            .select("website_url")
            .contains("metadata", { agentId: agentId, sourceType: "file" });

          if (!fileError && Array.isArray(fileData)) {
            // Add file URLs to the search scope efficiently
            for (const f of fileData) {
              const url = f?.website_url;
              if (typeof url === 'string' && !fileUrlSet.has(url)) {
                fileUrlSet.add(url);
                urlVariations.push(url);
              }
            }

            if (fileUrlSet.size > 0) {
              logger.info(`📄 Found ${fileUrlSet.size} file(s) for agent ${agentId}`);
            }
          }
        } catch (err) {
          logger.error("❌ Failed to fetch agent files for context", { error: err });
        }
      }

      const allResults: any[] = [];
      let error = null;

      // Fan-out across all URL variants in parallel — avoids serial round-trip stacking
      const rpcResults = await Promise.allSettled(
        urlVariations.map(async (urlVariant) => {
          const isFile = fileUrlSet.has(urlVariant);
          const effectiveThreshold = isFile
            ? Math.min(validatedThreshold, 0.25)
            : validatedThreshold;

          const { data: rpcData, error: rpcError } = await supabase.rpc(
            "match_website_embeddings",
            {
              query_embedding: embeddingVector as unknown as string,
              match_threshold: Math.min(Math.max(effectiveThreshold, 0), 1),
              match_count: Math.min(Math.max(validatedCount, 1), 20),
              p_website_url: urlVariant,
            }
          );

          if (rpcError) {
            logger.error("❌ RPC match_website_embeddings failed", {
              error: rpcError,
              url: urlVariant,
              agentId: agentId,
            });
            throw rpcError;
          }

          if (rpcData && Array.isArray(rpcData) && rpcData.length > 0) {
            logger.debug("✅ Found partial results with URL variant", {
              url: urlVariant,
              count: rpcData.length,
            });

            // Mutate local objects instead of creating new ones to save O(n) allocations
            // Cast to any to avoid TS property existence error on inferred types
            for (const item of rpcData as any[]) {
              item._sourceUrl = urlVariant;
            }
            return rpcData;
          }

          return [] as any[];
        })
      );

      // Collect settled results
      for (const result of rpcResults) {
        if (result.status === "fulfilled" && result.value.length > 0) {
          allResults.push(...result.value);
        } else if (result.status === "rejected") {
          error = result.reason;
        }
      }

      // Sort aggregated results by similarity and take top N
      // For small collections (like top 20 results), native sort is highly optimized
      allResults.sort((a, b) => (b.similarity || 0) - (a.similarity || 0));
      let data = allResults.slice(0, validatedCount);
      let matchedUrl = data.length > 0 ? data[0]._sourceUrl : null;

      // Handle errors
      if (error && data.length === 0) {
        logger.error("Error searching context", {
          error: error.message,
          websiteUrl,
        });
        throw new Error(`Vector search failed: ${error.message}`);
      }

      if (error && error.message?.includes("function match_website_content")) {
        logger.error(
          "❌ RPC function 'match_website_content' not found in database!"
        );
        logger.error(
          "📝 Run the migration: supabase/migrations/vector_search_function.sql"
        );
      }

      if (error && error.message?.includes("malformed")) {
        logger.error(
          "❌ Malformed vector format - check embedding dimensions"
        );
        logger.error(`   Expected: 1536, Got: ${embeddingVector.length}`);
      }


      // Check if we got results
      if (!data || data.length === 0) {
        logger.warn("No matching content found with initial threshold", {
          websiteUrl,
          triedUrls: urlVariations,
          originalQuery: query.substring(0, 50),
          expandedQuery: expandedQuery.substring(0, 100),
          threshold: validatedThreshold,
        });

        // ✅ DIAGNOSTIC: Check if embeddings exist at all
        const { data: checkData, error: checkError } = await supabase
          .from("website_embeddings")
          .select("website_url")
          .or(urlVariations.map((url) => `website_url.eq.${url}`).join(","))
          .limit(1);

        if (checkError) {
          logger.error("Error checking for embeddings", { error: checkError });
          return [];
        } else if (!checkData || checkData.length === 0) {
          logger.error("❌ NO EMBEDDINGS FOUND in database!", {
            searchedUrls: urlVariations,
            recommendation: "Run website ingestion: trigger ingest-website job",
          });
          return [];
        } else {
          // ✅ ADAPTIVE THRESHOLD: Try with a lower threshold if embeddings exist but scores are too low
          const fallbackThreshold = Math.max(0.2, validatedThreshold - 0.2);
          logger.info("🔄 Retrying with lower threshold", {
            originalThreshold: validatedThreshold,
            fallbackThreshold,
            embeddingsFound: checkData.length,
          });

          // Try again with lower threshold
          for (const urlVariant of urlVariations) {
            const fallbackResult = await (supabase.rpc as any)(
              "match_website_embeddings",
              {
                query_embedding: embeddingVector, // ✅ FIXED: Pass raw vector
                match_threshold: fallbackThreshold,
                match_count: validatedCount,
                p_website_url: urlVariant,
              }
            );

            if (fallbackResult.error) {
              continue;
            }

            if (fallbackResult.data && fallbackResult.data.length > 0) {
              data = fallbackResult.data;
              matchedUrl = urlVariant;
              logger.info("✅ Found results with fallback threshold", {
                fallbackThreshold,
                count: data.length,
                topSimilarity: data[0]?.similarity?.toFixed(3) || "N/A",
              });
              break;
            }
          }

          // If still no results, log warning and return empty
          if (!data || data.length === 0) {
            logger.warn("⚠️  Embeddings exist but similarity scores too low even with fallback", {
              originalThreshold: validatedThreshold,
              fallbackThreshold,
              embeddingsFound: checkData.length,
            });

            // ✅ LAST RESORT: Keyword search (Hybrid fallback)
            logger.info("🕒 Final attempt: Simple keyword search");

            // Thoroughly sanitize keywords to prevent PostgREST injection-like behavior
            const sanitizeKeyword = (k: string) => k.replace(/[()[\],.:*%_"'\\;|!&|<>]/g, '').trim();
            const safeSearchTerms = query.split(/\s+/)
              .map(sanitizeKeyword)
              .filter(w => w.length > 3)
              .slice(0, 3);

            const mainSanitizedQuery = sanitizeKeyword(query).substring(0, 20);
            let orFilter = `content.ilike.*${mainSanitizedQuery}*`;

            if (safeSearchTerms.length > 0) {
              orFilter += ',' + safeSearchTerms.map(term => `content.ilike.*${term}*`).join(',');
            }

            const { data: keywordData, error: keywordError } = await supabase
              .from("website_embeddings")
              .select("id, content, page_url, metadata")
              .in("website_url", urlVariations)
              .or(orFilter)
              .limit(validatedCount);

            if (!keywordError && keywordData && keywordData.length > 0) {
              data = keywordData.map(d => ({ ...d, similarity: 0.2 }));
              logger.info("✅ Found results via keyword fallback", { count: data.length });
            } else {
              // ✅ ABSOLUTE FINAL ATTEMPT: Very low threshold semantic search
              for (const urlVariant of urlVariations) {
                const finalResult = await (supabase.rpc as any)("match_website_embeddings", {
                  query_embedding: embeddingVector,
                  match_threshold: 0.1,
                  match_count: 1,
                  p_website_url: urlVariant,
                });
                if (finalResult.data?.length > 0) {
                  data = finalResult.data;
                  logger.info("✅ Found results with emergency threshold (0.1)");
                  break;
                }
              }
              if (!data) return [];
            }
          }
        }
      }

      const results = data.map((item: any) => item.content) || []; // ✅ Renamed from content_section

      logger.debug("Context search completed", {
        resultsCount: results.length,
        requestedCount: validatedCount,
        matchedUrl,
        similarities: data
          .map((d: any) => d.similarity?.toFixed(3) || "N/A")
          .slice(0, 3),
      });

      // ✅ Enhanced success logging
      if (results.length > 0) {
        const avgSimilarity = (
          data.reduce((sum: number, d: any) => sum + (d.similarity || 0), 0) /
          data.length
        ).toFixed(3);
        const topSimilarity = data[0]?.similarity?.toFixed(3) || "N/A";

        logger.info("✅ Retrieved relevant context", {
          chunks: results.length,
          avgSimilarity,
          topSimilarity,
          matchedUrl,
          urlMismatch: matchedUrl !== websiteUrl,
        });

        // Warn if URL normalization was needed
        if (matchedUrl !== websiteUrl) {
          logger.warn("⚠️  URL mismatch detected!", {
            agentUrl: websiteUrl,
            databaseUrl: matchedUrl,
            recommendation: "Normalize URLs during ingestion to avoid this",
          });
        }
      }

      return results;
    } catch (error) {
      logger.error("Error in searchContext", {
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      });
      return [];
    }
  }

  // Static compiled Regex patterns for performance
  private static readonly EMAIL_REGEX = /\b[a-zA-Z0-9](?:[a-zA-Z0-9._%+-]*[a-zA-Z0-9])?@[a-zA-Z0-9](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?(?:\.[a-zA-Z]{2,})+\b/g;

  private static readonly FAKE_EMAIL_PATTERNS = [
    /test@/i,
    /example@/i,
    /sample@/i,
    /fake@/i,
    /noemail@/i,
    /@test\./i,
    /@example\./i,
  ];

  private static readonly PHONE_PATTERNS = [
    /(?:\+1\s?)?(?:\([0-9]{3}\)|[0-9]{3})[-.\s]?[0-9]{3}[-.\s]?[0-9]{4}/g,
    /\+[0-9]{1,3}[\s.-]?(?:\([0-9]{1,4}\)|[0-9]{1,4})[\s.-]?[0-9]{3,4}[\s.-]?[0-9]{3,4}/g,
    /\b[0-9]{10,11}\b/g,
  ];

  private static readonly COMPANY_PATTERNS = [
    /(?:i work at|i'm from|i represent|my company is|company:)\s+([A-Z][A-Za-z0-9\s&.,'-]+(?:Inc|LLC|Ltd|Corporation|Corp)?)/i,
    /(?:at|from)\s+([A-Z][A-Za-z0-9\s&.,'-]+(?:Inc|LLC|Ltd|Corporation|Corp))/,
  ];

  /**
   * Extract lead data from user message
   */
  private extractLeadData(message: string): Partial<LeadData> | null {
    const leadData: Partial<LeadData> = {};
    let hasValidData = false;

    // Email validation
    const emails = message.match(AIAgentService.EMAIL_REGEX);

    if (emails && emails.length > 0) {
      const email = emails[0].toLowerCase();
      const isFake = AIAgentService.FAKE_EMAIL_PATTERNS.some((pattern) => pattern.test(email));

      if (!isFake && email.includes("@") && email.includes(".")) {
        leadData.email = email;
        hasValidData = true;
        logger.debug("Valid email extracted", { email });
      }
    }

    // Phone validation
    try {
      let bestPhoneMatch: string | null = null;

      for (const pattern of AIAgentService.PHONE_PATTERNS) {
        const matches = message.match(pattern);
        if (matches && matches.length > 0) {
          for (const match of matches) {
            try {
              if (isValidPhoneNumber(match, "US")) {
                const phoneNumber = parsePhoneNumber(match, "US");
                bestPhoneMatch = phoneNumber.formatInternational();
                break;
              }
              if (isValidPhoneNumber(match)) {
                const phoneNumber = parsePhoneNumber(match);
                bestPhoneMatch = phoneNumber.formatInternational();
                break;
              }
            } catch {
              continue;
            }
          }
          if (bestPhoneMatch) break;
        }
      }

      if (bestPhoneMatch) {
        leadData.phone = bestPhoneMatch;
        hasValidData = true;
        logger.debug("Valid phone extracted", { phone: bestPhoneMatch });
      }
    } catch (error) {
      logger.warn("Error during phone number extraction", { error });
    }

    // Name extraction
    const namePatterns = [
      /(?:my name is|i'm|i am|this is|call me|name:?)\s+([A-Za-z]+(?:\s+[A-Za-z]+){1,2})/i,
      /^([A-Za-z]+(?:\s+[A-Za-z]+){1,2})(?:\s+here|\s+speaking)/i,
      /^([a-z]+)\.([a-z]+)@/i,
    ];

    for (const pattern of namePatterns) {
      const nameMatch = message.match(pattern);
      if (nameMatch) {
        let extractedName = nameMatch[1];

        if (pattern.toString().includes("@")) {
          extractedName = `${nameMatch[1]} ${nameMatch[2]}`;
          extractedName = extractedName
            .split(" ")
            .map(
              (word) =>
                word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
            )
            .join(" ");
        }

        if (
          extractedName.length >= 2 &&
          extractedName.length <= 50 &&
          /^[A-Za-z\s]+$/.test(extractedName)
        ) {
          leadData.name = extractedName.trim();
          hasValidData = true;
          logger.debug("Valid name extracted", { name: extractedName });
          break;
        }
      }
    }

    if (leadData.email && !leadData.name) {
      const emailLocalPart = leadData.email ? leadData.email.split("@")[0] : "";

      if (emailLocalPart.includes(".") || /[A-Z].*[A-Z]/.test(emailLocalPart)) {
        const nameParts = emailLocalPart
          .split(/[._-]/)
          .map(
            (part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase()
          )
          .filter((part) => part.length > 1);

        if (nameParts.length >= 2) {
          leadData.name = nameParts.slice(0, 2).join(" ");
          logger.debug("Name extracted from email", { name: leadData.name });
        }
      }
    }

    // Company extraction
    const { isValidCompanyName, _isValidPhone } = require("@/lib/utils/validation");

    for (const pattern of AIAgentService.COMPANY_PATTERNS) {
      const companyMatch = message.match(pattern);
      if (companyMatch) {
        const company = companyMatch[1].trim();
        // ✅ VALIDATION: Use helper
        if (isValidCompanyName(company)) {
          leadData.company = company;
          hasValidData = true;
          logger.debug("Company extracted", { company });
          break;
        }
      }
    }

    // Final interest signal check
    if (hasValidData) {
      logger.info("Lead data extracted", {
        hasEmail: !!leadData.email,
        hasPhone: !!leadData.phone,
        hasName: !!leadData.name,
        hasCompany: !!leadData.company,
      });
    }

    return hasValidData ? leadData : null;
  }

  /**
   * ✅ OPTIMIZED: Hybrid intent detection with 3-tier approach
   *
   * Performance improvements:
   * - Tier 1: Strong keywords (instant, 0 API calls)
   * - Tier 2: Negative keywords (instant, 0 API calls)
   * - Tier 3: Cache check (instant, 0 API calls)
   * - Tier 4: Moderate keywords (instant, 0 API calls)
   * - Tier 5: LLM fallback (slow, costs money) - ONLY when necessary
   *
   * Expected reduction: 70-80% fewer LLM calls
   */
  private async detectInterestSignal(
    message: string,
    conversationHistory: AgentMessage[]
  ): Promise<boolean> {
    const startTime = Date.now();

    // ✅ FIXED: Validate message content before processing
    if (!message || typeof message !== 'string') {
      logger.debug("Empty or invalid message passed to detectInterestSignal");
      return false;
    }

    const lowerMessage = message.trim().toLowerCase();

    // ✅ VALIDATION: Interest signal validation
    if (lowerMessage.length < 2) {
      return false;
    }

    try {
      // ============================================
      // TIER 1: Strong keyword detection (INSTANT)
      // ============================================
      // These are unambiguous signals - no LLM needed
      const hasStrongKeyword = config.intentDetection.strongKeywords.some(
        (keyword) => lowerMessage.includes(keyword)
      );

      if (hasStrongKeyword) {
        const duration = Date.now() - startTime;
        logger.info("Intent detected via strong keyword", {
          messagePreview: message.substring(0, 50),
          method: "strong_keyword",
          duration: duration + "ms",
          hasIntent: true,
        });
        return true;
      }

      // ============================================
      // TIER 2: Negative keyword detection (INSTANT)
      // ============================================
      // User explicitly declining - no LLM needed
      const hasNegativeKeyword = config.intentDetection.negativeKeywords.some(
        (keyword) => lowerMessage.includes(keyword)
      );

      if (hasNegativeKeyword) {
        const duration = Date.now() - startTime;
        logger.info("Intent rejected via negative keyword", {
          messagePreview: message.substring(0, 50),
          method: "negative_keyword",
          duration: duration + "ms",
          hasIntent: false,
        });
        return false;
      }

      // ============================================
      // TIER 3: Cache check (INSTANT)
      // ============================================
      // Check if we've seen this or similar message before
      const cached = CacheService.getInstance().getIntent(message);
      if (cached) {
        const duration = Date.now() - startTime;
        logger.info("Intent detection via cache", {
          messagePreview: message.substring(0, 50),
          method: "cached",
          originalMethod: cached.method,
          duration: duration + "ms",
          hasIntent: cached.hasIntent,
        });
        return cached.hasIntent;
      }

      // ============================================
      // TIER 4: Moderate keyword heuristic (INSTANT)
      // ============================================
      // Presence of moderate keywords suggests intent, but not definitive
      const hasModerateKeyword = config.intentDetection.moderateKeywords.some(
        (keyword) => lowerMessage.includes(keyword)
      );

      // If no moderate keywords, probably not interested - skip LLM
      if (!hasModerateKeyword) {
        const duration = Date.now() - startTime;
        logger.debug("No intent signals detected, skipping LLM", {
          messagePreview: message.substring(0, 50),
          method: "moderate_keyword",
          duration: duration + "ms",
          hasIntent: false,
        });
        // Cache the negative result
        CacheService.getInstance().setIntent(message, false, "keyword");
        return false;
      }

      // ============================================
      // TIER 5: LLM fallback (SLOW, COSTS MONEY)
      // ============================================
      // Only called when:
      // 1. Message has moderate keyword (suggests possible intent)
      // 2. Not in cache
      // 3. No strong/negative keywords
      logger.debug(
        "Moderate keyword detected, using LLM for nuanced analysis",
        {
          messagePreview: message.substring(0, 50),
        }
      );

      const hasIntent = await this.detectInterestWithLLM(
        message,
        conversationHistory
      );

      const duration = Date.now() - startTime;
      logger.info("Intent detected via LLM", {
        messagePreview: message.substring(0, 50),
        method: "llm_fallback",
        duration: duration + "ms",
        hasIntent,
      });

      // Cache the result
      CacheService.getInstance().setIntent(message, hasIntent, "llm");

      return hasIntent;
    } catch (error) {
      logger.warn("Intent detection failed, using keyword fallback", {
        error: error instanceof Error ? error.message : String(error),
      });
      // If LLM fails, fall back to simple keyword check
      return this.detectInterestSignalFallback(message);
    }
  }

  /**
   * ✅ NEW: Separated LLM-based detection for clarity
   */
  private async detectInterestWithLLM(
    message: string,
    conversationHistory: AgentMessage[]
  ): Promise<boolean> {
    const historyArray = Array.isArray(conversationHistory) ? conversationHistory : [];
    const recentHistory = historyArray.slice(-3);
    const historyContext = recentHistory
      .map((msg) => {
        const content = msg.content || "";
        return `${msg.role}: ${typeof content === 'string' ? content.trim() : ""}`;
      })
      .join("\n");

    const prompt = `You are an expert at detecting customer purchase intent in conversations.

Conversation history:
${historyContext || "No previous conversation"}

Current user message: "${message}"

Analyze if the user is expressing interest in:
1. Purchasing or buying a product or service
2. Getting a demo, quote, or pricing information  
3. Scheduling a call or meeting with sales
4. Requesting more information with clear intent to buy
5. Any form of commercial engagement or next steps

Respond with ONLY "YES" or "NO" based on whether the user shows clear purchase intent.

Important:
- If the user is just asking general questions without intent to engage commercially, respond "NO"
- If the user is declining or saying they don't want something, respond "NO"
- Only respond "YES" if there's genuine interest in moving forward

Answer:`;

    try {
      const response = await openai.chat.completions.create({
        model: "gpt-4o-mini",
        messages: [{ role: "user", content: prompt }],
        temperature: 0,
        max_tokens: 10,
      });

      // ✅ FIXED: Safe access with exhaustive null checking and type validation
      if (!response || !response.choices || response.choices.length === 0) {
        logger.error("OpenAI intent detection returned no choices or invalid response", { response });
        return false;
      }

      const content = response.choices[0]?.message?.content;
      if (typeof content !== 'string') {
        logger.error("OpenAI response content is not a string", { content });
        return false;
      }

      const answer = content.trim().toUpperCase();
      return answer === "YES";
    } catch (openaiError) {
      logger.error("OpenAI API call failed in detectInterestWithLLM", { error: openaiError });
      throw openaiError; // Caught by the parent method's fallback logic
    }
  }

  /**
   * Fallback keyword-based detection (safety net)
   */
  private detectInterestSignalFallback(message: string): boolean {
    if (!message || typeof message !== 'string') return false;
    const lowerMessage = message.trim().toLowerCase();

    const keywords = [
      "buy",
      "purchase",
      "order",
      "checkout",
      "payment",
      "demo",
      "demonstration",
      "trial",
      "test",
      "preview",
      "quote",
      "pricing",
      "price",
      "cost",
      "how much",
      "interested",
      "more information",
      "contact",
      "talk to",
      "schedule",
      "sign up",
      "register",
      "need",
      "want",
    ];

    const hasKeyword = keywords.some((keyword) =>
      lowerMessage.includes(keyword)
    );

    if (hasKeyword) {
      logger.debug("Fallback keyword detection triggered", {
        message: lowerMessage.substring(0, 50),
      });
    }

    return hasKeyword;
  }

  /**
   * Main chat function
   */
  async chat(
    context: AgentContext,
    userMessage: string,
    conversationId: string
  ): Promise<{
    response: string;
    leadDetected: boolean;
    leadData?: Partial<LeadData>;
    context?: string[];
  }> {
    try {
      // ✅ VALIDATION: User message and Conversation ID
      if (!userMessage || typeof userMessage !== 'string' || userMessage.trim().length === 0) {
        throw new Error("Invalid or empty user message");
      }
      if (!conversationId || typeof conversationId !== 'string') {
        throw new Error("Invalid conversation ID");
      }
      if (!context.agentId) {
        throw new Error("Agent ID is required");
      }

      logger.info("Agent chat request", {
        agentId: context.agentId,
        conversationId,
      });

      const supabase = await createClient();
      const { data: agent } = await supabase
        .from("agents")
        .select("name, settings")
        .eq("id", context.agentId)
        .single();

      const settings = agent?.settings ? (agent.settings as unknown as AgentSettings) : undefined;

      if (settings) {
        logger.debug("Using agent-specific settings", {
          agentId: context.agentId,
          contextCount: settings.contextRetrievalCount,
          matchThreshold: settings.matchThreshold,
        });
      } else {
        logger.warn("No settings found for agent, using system defaults", { agentId: context.agentId });
      }

      const relevantContent = await this.searchContext(
        context.websiteUrl,
        userMessage,
        context.agentId,
        settings
      );

      logger.debug("Context retrieved", {
        contentCount: relevantContent.length,
      });

      // ✅ Use optimized intent detection
      let hasInterestSignal = false;
      try {
        hasInterestSignal = await this.detectInterestSignal(
          userMessage,
          context.conversationHistory
        );
      } catch (err) {
        logger.error("Error detecting interest signal", { error: err, conversationId });
      }

      const extractedLeadData = this.extractLeadData(userMessage);

      const modelSettings = settings
        ? {
          temperature: settings.temperature,
          maxTokens: settings.maxTokens,
        }
        : undefined;

      const assistantResponse = await this._langChainService.generateResponse(
        context,
        userMessage,
        relevantContent,
        modelSettings
      );

      await this.saveConversation(
        conversationId,
        context.agentId,
        userMessage,
        assistantResponse,
        agent?.name ?? undefined
      );

      let leadDetected = false;
      if (extractedLeadData || hasInterestSignal) {
        leadDetected = true;

        // Comprehensive error handling for lead processing
        try {
          if (extractedLeadData) {
            // ✅ VALIDATION: Lead data before saving
            if (extractedLeadData.email || extractedLeadData.phone) {
              const leadId = await this.saveLead(
                conversationId,
                context.agentId,
                extractedLeadData
              );

              if (leadId) {
                this.sendLeadNotifications(
                  leadId,
                  context.agentId,
                  extractedLeadData,
                  conversationId
                ).catch((err: Error) => {
                  logger.error("Error sending lead notifications", {
                    err: err.message,
                    conversationId,
                    agentId: context.agentId
                  });
                });
              }
            }
          }
        } catch (leadError) {
          logger.error("Failed to process lead during chat", {
            error: leadError instanceof Error ? leadError.message : String(leadError),
            conversationId
          });
          // Don't fail the whole chat just because lead saving failed
        }
      }

      logger.info("Chat completed", {
        conversationId,
        leadDetected,
        hasLeadData: !!extractedLeadData,
        hasInterestSignal,
      });

      return {
        response: assistantResponse,
        leadDetected,
        leadData: extractedLeadData || undefined,
        context: relevantContent,
      };
    } catch (error) {
      logger.error("Error in agent chat", { error });

      return {
        response:
          "I'm having trouble processing your request right now. Please try again in a moment, or feel free to contact our team directly.",
        leadDetected: false,
      };
    }
  }

  // [Rest of the methods remain unchanged - saveConversation, saveLead, etc.]
  // ... (keeping them the same to stay within response limits)

  /**
   * Public accessors for streaming support
   */
  public async searchContextPublic(
    websiteUrl: string,
    query: string,
    agentId?: string,
    settings?: AgentSettings
  ): Promise<string[]> {
    return this.searchContext(websiteUrl, query, agentId, settings);
  }

  /**
   * Get buttons and images for a website.
   *
   * Uses a structured intent classifier to determine WHAT to show and WHEN:
   *   booking   → booking/appointment buttons
   *   contact   → contact buttons
   *   purchase  → purchase/cart buttons
   *   signup    → signup/subscribe buttons
   *   download  → download buttons
   *   visual    → content/product/hero images
   *   info      → no actions (AI already covered it in text)
   *   greeting  → top-priority CTA button (gentle nudge)
   */
  public async getButtonsAndImages(
    websiteUrl: string,
    query?: string,
    previousAssistantMessage?: string,
    shownImageUrls?: string[]
  ): Promise<{ buttons: any[]; images: any[] }> {
    // Import response parser lazily (avoids circular deps)
    const { mergeIntentSignals, parseResponseForActions } =
      await import("./responseParser");

    try {
      const supabase = createServiceClient();
      const embeddingService = new EmbeddingService();

      // Get all buttons and images for the website
      const buttons = await embeddingService.getPageButtons(websiteUrl, undefined, supabase);
      const images = await embeddingService.getPageImages(websiteUrl, undefined, supabase);


      // ── Exclude already-shown images on follow-ups ──────────────────────────
      const alreadyShown = new Set(shownImageUrls || []);

      const getImageLabel = (img: any): string =>
        [img.alt, img.title, img.context].filter(Boolean).join(" ").toLowerCase();

      const getImageSrc = (img: any): string => String(img?.src || "");

      // ── Build keyword set from query + AI response for relevance matching ────
      // This is the KEY fix: we extract meaningful words from what the user asked
      // and what the AI responded, then use them to score image relevance.
      const extractKeywordsFromText = (text: string): string[] =>
        text.toLowerCase()
          .split(/[\s,.:;!?()\-_/]+/)
          .map(w => w.replace(/[^a-z0-9]/g, ''))
          .filter(w => w.length > 2)
          // Remove generic stop words
          .filter(w => !['the', 'and', 'for', 'our', 'you', 'can', 'are', 'from',
            'with', 'that', 'this', 'have', 'here', 'some', 'show',
            'your', 'just', 'also', 'more', 'they', 'been', 'will'].includes(w));

      const queryKeywords = query ? extractKeywordsFromText(query) : [];
      const responseKeywords = previousAssistantMessage
        ? extractKeywordsFromText(previousAssistantMessage).slice(0, 30)
        : [];
      // Combine, deduplicate
      const allQueryKeywords = [...new Set([...queryKeywords, ...responseKeywords])];

      logger.debug('Image relevance keywords', {
        queryKeywords: queryKeywords.slice(0, 10),
        responseKeywords: responseKeywords.slice(0, 10),
        total: allQueryKeywords.length,
      });

      // ── Query-relevance score: how well does image match what user asked? ────
      // IMPROVED: also scores against the image's source PAGE URL (e.g. an image
      // from /services/injectables is highly relevant when user asks about injectables)
      const scoreImageRelevance = (img: any): number => {
        if (allQueryKeywords.length === 0) return 0;
        const label = getImageLabel(img);
        const src = getImageSrc(img).toLowerCase();
        const context = String(img?.context || '').toLowerCase();
        // pageUrl is now populated by getPageImages
        const pageUrl = String(img?.pageUrl || img?.page_url || '').toLowerCase();
        // Extract meaningful path segments from the page URL (strip domain, split on /)
        const pagePathSegments = pageUrl
          .replace(/^https?:\/\/[^/]+/, '')  // remove protocol+domain
          .split(/[/-]/)                        // split on / and -
          .map((s: string) => s.replace(/[^a-z0-9]/g, ''))
          .filter((s: string) => s.length > 2);
        const pagePathText = pagePathSegments.join(' ');
        // Combine all text fields for matching
        const textToSearch = `${label} ${context} ${src} ${pagePathText}`;

        let relevanceScore = 0;
        for (const kw of allQueryKeywords) {
          if (textToSearch.includes(kw)) {
            // Exact label/alt match is strongest signal
            if (label.includes(kw)) relevanceScore += 5;
            else if (context.includes(kw)) relevanceScore += 3;
            else if (pagePathText.includes(kw)) relevanceScore += 4; // page URL is very strong
            else if (src.includes(kw)) relevanceScore += 2;
            else relevanceScore += 1;
          }
        }
        return relevanceScore;
      };

      // ── IMPROVED: isLowValueVisual — only blocks genuinely useless images ────
      // Be conservative here: a false positive (blocking a real photo) is much
      // worse than a false negative (showing a banner image).
      const isLowValueVisual = (img: any): boolean => {
        const label = getImageLabel(img);
        const src = getImageSrc(img).toLowerCase();

        if (!src) return true;
        if (img.type === "decorative") return true;

        // Numbered small SVG filenames: 1.svg, 2.svg, 01.svg — always icon sets
        if (/\/\d{1,3}\.(svg|png)(\?|$)/i.test(src)) return true;

        // SVGs with no meaningful alt text are almost always icons/UI elements
        const isSvg = src.endsWith('.svg') || src.includes('.svg?') || src.includes('.svg&');
        if (isSvg && (!img.alt || img.alt.length < 8)) return true;

        // Very short filename (1-2 chars) before extension = icon/asset
        const filenameMatch = src.match(/\/([^/?#]+)\.(jpg|jpeg|png|gif|webp|svg|bmp)(\?|$)/i);
        const filename = filenameMatch ? filenameMatch[1].toLowerCase() : '';
        if (filename && filename.length <= 2) return true;

        // Only block these patterns in the LABEL (alt/title/context), not src URL.
        // Many legitimate photos are stored on generic CDN paths that lack descriptive names.
        const lowValueLabelPatterns = [
          /^logo$/i,
          /^favicon$/i,
          /^icon$/i,
          /^avatar$/i,
          /^placeholder$/i,
          /^rating$/i,
          /^checkmark$/i,
          /^badge$/i,
          /^arrow$/i,
          /^sprite$/i,
          /accreditation/i,
          /guarantee/i,
          /trustpilot/i,
          /award/i,
          /stars?/i,
        ];

        // Only block src patterns that are clearly non-photos
        const lowValueSrcPatterns = [
          /\/favicon\./,
          /\/sprite\./,
          /apple-touch-icon/,
          /\/tracking\//,
          /\/pixel\//,
          /badge/i,
          /accred/i,
          /guarantee/i,
          /banner-?(logo|bg)/i,
          /trust/i,
          /award/i,
          /stars?\.(svg|png|gif)/i,
        ];

        // Block only if both label AND src agree it's low value — or if src is distinctly junk
        const labelMatch = lowValueLabelPatterns.some(p => p.test(label));
        const srcMatch = lowValueSrcPatterns.some(p => p.test(src));

        return srcMatch || (labelMatch && !img.dimensions); // if label says icon but has dimensions, keep it
      };

      // ── Combined image quality score (type + dimensions + labels) ─────────
      const scoreVisualImage = (img: any): number => {
        const label = getImageLabel(img);
        const src = getImageSrc(img).toLowerCase();
        const quality = Number(img?.metadata?.quality || 0);
        const confidence = Number(img?.metadata?.confidence || 0);
        const width = Number(img?.dimensions?.width || 0);
        const height = Number(img?.dimensions?.height || 0);

        let score = quality * 10 + confidence * 4;

        if (img.type === "product") score += 8;
        else if (img.type === "content") score += 6;
        else if (img.type === "hero") score += 3;
        else if (img.type === "logo") score -= 8;

        if (width >= 300) score += 1.5;
        if (height >= 300) score += 1.5;
        if (width >= 600) score += 1;
        if (height >= 600) score += 1;

        if (label.length >= 12) score += 1.5;

        // SVG without meaningful alt = icon, heavy penalty
        const isSvg = src.endsWith('.svg') || src.includes('.svg?') || src.includes('.svg&');
        if (isSvg && (!img.alt || img.alt.length < 8)) score -= 12;

        // Numbered filenames penalty
        if (/\/\d{1,3}\.(svg|png|gif)(\?|$)/i.test(src)) score -= 15;

        if (/\b(stock|template|placeholder|sample-logo)\b/.test(src)) score -= 6;
        if (/\blogo\b|\bfavicon\b|\bicon\b/.test(src)) score -= 8;

        // Globally robust detection for profile/headshot images across any business/niche
        const staffRegex = /\b(staff|team|headshot|profile|employee|consultant|portrait|bio|biography|founder|ceo|director|manager|agent|specialist|instructor|clothier|stylist|tailor)\b/i;
        const imgContext = String(img?.context || img?.metadata?.context || "");
        const isStaffImage = staffRegex.test(src) || staffRegex.test(label) || (imgContext && staffRegex.test(imgContext));
        if (isStaffImage) {
           const wantsStaff = allQueryKeywords.some(kw => /staff|team|people|who|consultant|employee|person|agent|bio|founder|ceo|meet/i.test(kw));
           if (!wantsStaff) {
             score -= 40; // Heavy penalty if they just asked for generic images/products
           }
        }

        // ✅ KEY FIX: Query relevance is the dominant scoring factor.
        // A relevant image from the right page beats a higher-quality generic one.
        score += scoreImageRelevance(img) * 5;

        return score;
      };

      const canRenderImage = async (img: any): Promise<boolean> => {
        const src = getImageSrc(img);
        if (!src) return false;

        // Skip costly and unreliable backend validation (HEAD requests often get blocked by WAFs)
        // We will rely on frontend onError fallback mechanisms instead
        return true;
      };

      // ── Separate query-relevant images from generic ones ─────────────────────
      const LOOSE_RELEVANCE_THRESHOLD = 1;   // any keyword overlap
      const allCandidates = images
        .filter((img: any) => img.src && !alreadyShown.has(img.src))
        .filter((img: any) => !isLowValueVisual(img));

      const relevantImages = allCandidates
        .filter((img: any) => scoreImageRelevance(img) >= LOOSE_RELEVANCE_THRESHOLD)
        .sort((a: any, b: any) => scoreVisualImage(b) - scoreVisualImage(a));

      const genericImages = allCandidates
        .filter((img: any) => scoreImageRelevance(img) < LOOSE_RELEVANCE_THRESHOLD)
        .sort((a: any, b: any) => scoreVisualImage(b) - scoreVisualImage(a));

      // Build candidate list: relevant first, then generic.
      const candidatesByRelevance = [...relevantImages, ...genericImages].slice(0, 20);

      const validatedImages: any[] = [];
      for (const image of candidatesByRelevance) {
        if (validatedImages.length >= 8) break;
        if (await canRenderImage(image)) {
          validatedImages.push(image);
        }
      }

      // ── LIVE FALLBACK: If DB has NO usable images at all, try live-scraping ──
      // This handles the case where the website was indexed before image extraction
      // was working properly, or images weren't stored during ingestion.
      let usableImages = validatedImages;
      if (usableImages.length === 0 && query && query.trim().length > 0) {
        logger.info('getButtonsAndImages: no DB images found, attempting live scrape fallback', { websiteUrl });
        try {
          const { WebScraper } = await import('./scraper');
          const liveScraper = new WebScraper(websiteUrl, 3); // scrape at most 3 pages
          const livePages = await liveScraper.scrapeWebsite();
          const liveImageMap = new Map<string, any>();
          for (const page of livePages) {
            for (const img of (page.images || [])) {
              if (img.src && !liveImageMap.has(img.src)) {
                liveImageMap.set(img.src, { ...img, pageUrl: page.url });
              }
            }
          }
          const liveImages = Array.from(liveImageMap.values());
          logger.info('Live scrape fallback found images', { count: liveImages.length, websiteUrl });
          // Apply the same candidate filtering to live images
          const liveCandidates = liveImages
            .filter((img: any) => img.src && !alreadyShown.has(img.src))
            .filter((img: any) => !isLowValueVisual(img))
            .sort((a: any, b: any) => scoreVisualImage(b) - scoreVisualImage(a))
            .slice(0, 8);
          usableImages = liveCandidates;
        } catch (scrapeErr) {
          logger.warn('Live scrape fallback failed', { error: scrapeErr, websiteUrl });
        }
      }

      // Track how many validated images are query-relevant
      const relevantValidatedCount = usableImages.filter(
        (img: any) => scoreImageRelevance(img) >= LOOSE_RELEVANCE_THRESHOLD
      ).length;

      // ── Helper: validate that a button looks like a real CTA ──────────────────
      const isValidCTAButton = (b: any): boolean => {
        const text = (b.text || '').trim();
        // Must have text
        if (!text || text.length < 2) return false;
        // Must be short — real CTA buttons are concise ("Book Now", "Contact Us")
        // Anything over 60 chars is a description fragment, not a button
        if (text.length > 60) return false;
        // Must have href for action buttons (no href = not a real CTA)
        if (!b.href) return false;
        return true;
      };

      // ── Helper: pick top-priority CTA button ────────────────────────────────
      const getTopCTAButton = (): any | null => {
        const priority = ['booking', 'contact', 'purchase', 'signup', 'download'];
        for (const type of priority) {
          const found = buttons.filter((b: any) => b.actionType === type && isValidCTAButton(b));
          if (found.length > 0) return found[0];
        }
        return null;
      };

      // ── No query → gentle greeting nudge (single top CTA, no images) ────────
      if (!query || query.trim().length === 0) {
        const cta = getTopCTAButton();
        return { buttons: cta ? [cta] : [], images: [] };
      }

      // ══════════════════════════════════════════════════════════════════════════
      // INTENT CLASSIFIER
      // Each intent is a list of keyword patterns. Score = number of matches.
      // ══════════════════════════════════════════════════════════════════════════
      const q = query.toLowerCase();

      const intentPatterns: Record<string, RegExp[]> = {
        // User wants to book / schedule something
        booking: [
          /\bbook(ing|ed|s)?\b/, /\bappointment\b/, /\bschedule\b/,
          /\breserv(e|ation|ing)\b/, /\bslot\b/, /\bsession\b/,
          /\bvisit\b/, /\btime slot\b/, /\bmeet(ing)?\b/,
        ],
        // User wants to reach the business
        contact: [
          /\bcontact\b/, /\breach out\b/, /\bcall\b/, /\bemail\b/,
          /\bmessage\b/, /\binquir(y|ies|e)\b/, /\benquir(y|ies|e)\b/,
          /\bget in touch\b/, /\btalk to\b/, /\bspeak to\b/,
          /\bwhatsapp\b/, /\bphone\b/, /\bhelpline\b/, /\bchat with\b/,
        ],
        // User wants to buy / pay
        purchase: [
          /\bbuy\b/, /\bpurchase\b/, /\border\b/, /\bcheckout\b/,
          /\badd to cart\b/, /\bprice\b/, /\bpric(ing|ed)\b/,
          /\bcost\b/, /\bhow much\b/, /\bafford\b/, /\bpay\b/,
          /\bhire\b/, /\bget (it|one|started|access)\b/, /\bsubscrib(e|ing)\b/,
        ],
        // User wants to join / register
        signup: [
          /\bsign.?up\b/, /\bregist(er|ration)\b/, /\bjoin\b/,
          /\bcreate (an? )?(account|profile)\b/, /\bonboard\b/,
          /\bget access\b/, /\btrial\b/, /\bfree plan\b/,
        ],
        // User wants to download something
        download: [
          /\bdownload\b/, /\bget (the )?(app|file|pdf|guide|ebook)\b/,
          /\bbrochure\b/, /\binstall\b/, /\bapp store\b/, /\bgoogle play\b/,
        ],
        // User wants to see images / visual content
        visual: [
          /\bimage(s)?\b/, /\bphoto(s|graph)?\b/, /\bpicture(s)?\b/,
          /\bshow me\b/, /\bgallery\b/, /\bportfolio\b/, /\bwork\b/,
          /\bexample(s)?\b/, /\bresult(s)?\b/, /\bbefore.?after\b/,
          /\bvisual(s)?\b/, /\bsample(s)?\b/, /\bsee\b/, /\blook\b/,
          /\bdesign(s)?\b/, /\bstyle(s)?\b/, /\bcolor(s)?\b/,
          /\bshowcase\b/, /\bdisplay\b/, /\bdemonstrat\b/,
        ],
        // Pure informational — AI answer is sufficient, no UI needed
        info: [
          /\bwhat is\b/, /\bwhat are\b/, /\bhow does\b/, /\bexplain\b/,
          /\btell me about\b/, /\bwho (is|are)\b/, /\bwhen (is|was|did)\b/,
          /\bwhere is\b/, /\bwhy (is|are|did)\b/, /\bdo you (have|offer|provide)\b/,
        ],
        // Short greeting / open-ended (show gentle CTA)
        greeting: [
          /^hi\b/, /^hey\b/, /^hello\b/, /^good (morning|afternoon|evening)\b/,
          /^howdy\b/, /^yo\b/, /^sup\b/, /^greetings\b/, /^namaste\b/,
          /\bwhat can you (do|help)\b/, /\bwhat do you (do|offer)\b/,
          /\btell me more\b/, /\bhelp me\b/, /^help$/, /^start$/, /^begin$/,
        ],
      };

      // Score each intent
      const scores: Record<string, number> = {};
      for (const [intent, patterns] of Object.entries(intentPatterns)) {
        scores[intent] = patterns.filter(p => p.test(q)).length;
      }

      // Dominant intent = highest score (ties broken by order above)
      const queryDominantIntent = Object.entries(scores)
        .sort((a, b) => b[1] - a[1])
        .find(([, score]) => score > 0)?.[0] ?? 'ambiguous';

      const queryTopScore = scores[queryDominantIntent] ?? 0;

      // ── Task 6.3: Merge query signal with AI response signal ─────────────────
      // Parse the AI's OWN response text to extract what action it's suggesting.
      // The merger decides which signal wins and whether to force/suppress buttons.
      const { intent: dominantIntent, forceShow, suppress } = previousAssistantMessage
        ? mergeIntentSignals(queryDominantIntent, queryTopScore, previousAssistantMessage)
        : { intent: queryDominantIntent, forceShow: false, suppress: false };

      // ── Pre-parse response for keyword-matched buttons (used below) ─────────
      const responseSignals = previousAssistantMessage
        ? parseResponseForActions(previousAssistantMessage)
        : null;

      // ── Follow-up detection ──────────────────────────────────────────────────
      const isShortFollowUp = q.split(/\s+/).length <= 8 &&
        /\b(more|another|others|additional|else|yes|sure|please|any more|show more|got more|keep going|next)\b/.test(q);

      const prevWasVisual = previousAssistantMessage
        ? /\b(photo|image|picture|here are|showcasing|visual|gallery|work|result|example|sample)\b/i
          .test(previousAssistantMessage)
        : false;

      const prevWasAction = previousAssistantMessage
        ? /\b(button|book|schedule|contact|buy|purchase|sign.?up|register|below)\b/i
          .test(previousAssistantMessage)
        : false;

      logger.debug('getButtonsAndImages intent', {
        query: q.substring(0, 60),
        scores,
        queryDominantIntent,
        dominantIntent,
        forceShow,
        suppress,
        isShortFollowUp,
        prevWasVisual,
        prevWasAction,
        totalButtons: buttons.length,
        usableImages: usableImages.length,
      });

      // ── Task 6.3: Suppress buttons if AI explicitly said action unavailable ──
      if (suppress) {
        logger.debug('getButtonsAndImages: suppressed (AI said action unavailable)');
        return { buttons: [], images: [] };
      }

      // ══════════════════════════════════════════════════════════════════════════
      // DISPLAY ROUTING — map intent → what to return
      // ══════════════════════════════════════════════════════════════════════════

      // Follow-up after visual response → continue showing images
      if (isShortFollowUp && prevWasVisual) {
        return { buttons: [], images: usableImages.slice(0, 8) };
      }

      // Follow-up after action response → repeat same action buttons
      if (isShortFollowUp && prevWasAction) {
        const cta = getTopCTAButton();
        return { buttons: cta ? [cta] : [], images: [] };
      }

      // Helper: get buttons of a specific action type, or fall back to all CTAs
      const getButtonsForType = (type: string, limit = 3): any[] => {
        const typed = buttons.filter((b: any) => b.actionType === type && isValidCTAButton(b));
        if (typed.length > 0) return typed.slice(0, limit);

        // Fallback: any high-priority button that passes validation
        const fallback = buttons
          .filter((b: any) => ['booking', 'contact', 'purchase'].includes(b.actionType) && isValidCTAButton(b));
        return fallback.slice(0, limit);
      };

      switch (dominantIntent) {
        case 'booking':
          return { buttons: getButtonsForType('booking'), images: [] };

        case 'contact':
          return { buttons: getButtonsForType('contact'), images: [] };

        case 'purchase':
          return { buttons: getButtonsForType('purchase'), images: [] };

        case 'signup':
          return { buttons: getButtonsForType('signup'), images: [] };

        case 'download':
          return { buttons: getButtonsForType('download'), images: [] };

        case 'visual': {
          // Check if the user asked a highly specific visual query (e.g. "keratin treatment", "suites")
          // If they did, try to find strictly matching images first.
          const genericVisualSet = new Set(['image', 'images', 'photo', 'photos', 'picture', 'pictures',
            'gallery', 'visuals', 'show', 'me', 'some', 'can', 'you', 'please', 'would', 'like']);
          const specificTopicWords = queryKeywords.filter(w => !genericVisualSet.has(w));

          if (specificTopicWords.length > 0) {
            // First try: images that explicitly mention the topic in their metadata or page URL
            const strictlyRelevantImages = usableImages.filter((img: any) => {
              const pageUrl = String(img?.pageUrl || img?.page_url || '').toLowerCase();
              const pagePathText = pageUrl.replace(/^https?:\/\/[^/]+/, '').split(/[/-]/).join(' ');
              const textToSearch = `${getImageLabel(img)} ${img?.context || ''} ${img?.src || ''} ${pagePathText}`.toLowerCase();
              return specificTopicWords.some(kw => textToSearch.includes(kw));
            });

            if (strictlyRelevantImages.length > 0) {
              logger.debug('visual intent: showing strictly relevant images', {
                count: strictlyRelevantImages.length,
                words: specificTopicWords,
              });
              return { buttons: [], images: strictlyRelevantImages.slice(0, 6) };
            }

            // Second try: Broaden search — look at service/category pages for those keywords.
            // Many salon images live on CDN with opaque paths; the page they came from is key.
            const pageRelevantImages = usableImages.filter((img: any) => {
              const pageUrl = String(img?.pageUrl || img?.page_url || '').toLowerCase();
              // Score by how many topic words appear in the page URL (most reliable for salons)
              return specificTopicWords.some(kw => pageUrl.includes(kw));
            });

            if (pageRelevantImages.length > 0) {
              logger.debug('visual intent: found page-URL-relevant images', {
                count: pageRelevantImages.length,
                words: specificTopicWords,
              });
              return { buttons: [], images: pageRelevantImages.slice(0, 6) };
            }

            // Third try: Fall back to top usable images — better to show something than nothing
            logger.debug('visual intent: no topic match; showing top usable images as fallback', {
              specificTopicWords,
              fallbackCount: usableImages.length,
            });
            return { buttons: [], images: usableImages.slice(0, 6) };
          }

          // Generic visual query ("show me photos") — return best available images
          if (relevantValidatedCount >= 1) {
            const relevantOnly = usableImages
              .filter((img: any) => scoreImageRelevance(img) >= LOOSE_RELEVANCE_THRESHOLD);
            return { buttons: [], images: relevantOnly.slice(0, 8) };
          }

          return { buttons: [], images: usableImages.slice(0, 8) };
        }

        case 'info':
          {
            // For info queries, only show buttons that are validated CTAs AND
            // strongly match the query (multiple word overlap or high coverage)
            const queryWords = q.split(/\s+/).filter(w => w.length > 3);
            const infoButtons = buttons.filter((b: any) => {
              if (!isValidCTAButton(b)) return false;
              const txt = (b.text || '').toLowerCase();
              const matchCount = queryWords.filter(word => txt.includes(word)).length;
              // Require at least 2 matching words, OR a single match that covers >40% of button text
              if (matchCount >= 2) return true;
              if (matchCount === 1) {
                const matchedWord = queryWords.find(word => txt.includes(word)) || '';
                return matchedWord.length / txt.length > 0.4;
              }
              return false;
            });
            // ── Task 6.3: forceShow — AI mentioned an action even if query was info ──
            if (infoButtons.length === 0 && forceShow) {
              return { buttons: getButtonsForType(dominantIntent), images: [] };
            }
            return { buttons: infoButtons.slice(0, 2), images: [] };
          }

        case 'greeting':
          {
            const cta = getTopCTAButton();
            return { buttons: cta ? [cta] : [], images: [] };
          }

        default: {
          // ── Task 6.3: Fuzzy-match against button keywords the AI mentioned ────
          // e.g. AI response: 'click "Book a Demo" below' → match button labelled
          // "Book a Demo" even if the user's query was vague.
          const mentionedKws = responseSignals?.mentionedButtonKeywords ?? [];

          if (mentionedKws.length > 0) {
            const kwMatched = buttons.filter((b: any) => {
              if (!isValidCTAButton(b)) return false;
              const bText = (b.text || '').toLowerCase();
              return mentionedKws.some(kw => {
                const kwLower = kw.toLowerCase();
                // Accept if the button text contains the keyword or vice-versa
                return bText.includes(kwLower) || kwLower.includes(bText);
              });
            });
            if (kwMatched.length > 0) {
              logger.debug('getButtonsAndImages: matched via mentioned button keywords', {
                mentionedKws,
                matched: kwMatched.map((b: any) => b.text),
              });
              return { buttons: kwMatched.slice(0, 3), images: [] };
            }
          }

          // ── Task 6.3: forceShow — response explicitly said to click a button ──
          if (forceShow) {
            const cta = getTopCTAButton();
            return { buttons: cta ? [cta] : [], images: [] };
          }

          // Standard fallback: match by query word overlap — but only valid CTAs with strong match
          const queryWords2 = q.split(/\s+/).filter(w => w.length > 3);
          const ambiguousButtons = buttons.filter((b: any) => {
            if (!isValidCTAButton(b)) return false;
            const txt = (b.text || '').toLowerCase();
            const matchCount = queryWords2.filter(word => txt.includes(word)).length;
            // Require at least 2 matching words, OR a single match that covers >40% of button text
            if (matchCount >= 2) return true;
            if (matchCount === 1) {
              const matchedWord = queryWords2.find(word => txt.includes(word)) || '';
              return matchedWord.length / txt.length > 0.4;
            }
            return false;
          });
          return { buttons: ambiguousButtons.slice(0, 2), images: [] };
        }
      }
    } catch (error) {
      logger.warn('Failed to get buttons and images', { error });
      return { buttons: [], images: [] };
    }
  }

  public async detectInterestSignalPublic(
    message: string,
    conversationHistory: AgentMessage[]
  ): Promise<boolean> {
    return this.detectInterestSignal(message, conversationHistory);
  }

  public extractLeadDataPublic(message: string): Partial<LeadData> | null {
    return this.extractLeadData(message);
  }

  /**
   * Save conversation to database
   */
  private async saveConversation(
    conversationId: string,
    agentId: string,
    userMessage: string,
    assistantResponse: string,
    agentName?: string
  ): Promise<void> {
    try {
      const supabase = createServiceClient();

      const { error } = await supabase.from("conversations").insert({
        id: conversationId,
        agent_id: agentId,
        user_message: userMessage,
        assistant_response: assistantResponse,
        metadata: {},
      });

      if (error) {
        logger.error("Error saving conversation", { error });
      } else {
        // Log Activity for Realtime Feed
        try {
          await supabase.from("analytics_events").insert({
            event_type: "conversation_started",
            agent_id: agentId,
            metadata: {
              agent_name: agentName || "Agent",
              conversation_id: conversationId
            }
          });
        } catch (e) {
          logger.warn("Failed to log conversation event", { error: e });
        }
      }
    } catch (error) {
      logger.error("Exception saving conversation", { error });
    }
  }

  /**
   * Save lead to database
   */
  private async saveLead(
    conversationId: string,
    agentId: string,
    leadData: Partial<LeadData>
  ): Promise<string | null> {
    try {
      const supabase = createServiceClient();

      const { data, error } = await supabase
        .from("leads")
        .insert({
          agent_id: agentId,
          conversation_id: conversationId,
          name: leadData.name || null,
          email: leadData.email || null,
          phone: leadData.phone || null,
          company: leadData.company || null,
          interest: leadData.interest || null,
          status: "new",
          metadata: {},
        })
        .select()
        .single();

      if (error) {
        logger.error("Error saving lead", {
          error: error.message,
          conversationId,
          agentId
        });
        return null;
      }

      logger.info("Lead saved", { leadId: data.id, agentId });

      // Log Activity for Realtime Feed
      try {
        const { data: agent } = await supabase.from("agents").select("name").eq("id", agentId).single();
        await supabase.from("analytics_events").insert({
          event_type: "lead_captured",
          agent_id: agentId,
          metadata: {
            agent_name: agent?.name || "Agent",
            lead_id: data.id,
            conversation_id: conversationId
          }
        });
      } catch (e) {
        logger.warn("Failed to log lead event", { error: e });
      }

      return data.id;
    } catch (error) {
      logger.error("Exception saving lead", { error });
      return null;
    }
  }

  /**
   * Send lead notifications (webhook and CRM)
   */
  private async sendLeadNotifications(
    leadId: string,
    agentId: string,
    leadData: Partial<LeadData>,
    conversationId: string
  ): Promise<void> {
    try {
      const supabase = await createClient();

      // Get agent details
      const { data: agent } = await supabase
        .from("agents")
        .select("name, settings")
        .eq("id", agentId)
        .single();

      if (!agent) {
        logger.error("Agent not found for lead notifications", { agentId });
        return;
      }

      const settings = agent.settings as any;

      // Prepare full lead data
      const fullLeadData: LeadData = {
        name: leadData.name || "",
        email: leadData.email || "",
        phone: leadData.phone || "",
        company: leadData.company || "",
        interest: leadData.interest || "",
        capturedAt: new Date().toISOString(),
        conversationId,
      };

      // ✅ VALIDATION: Basic lead data check
      if (!fullLeadData.email && !fullLeadData.phone) {
        logger.warn("Lead captured without email or phone, skip notifications", { leadId });
        return;
      }

      // Send to webhook if configured
      if (settings?.webhookEnabled && settings?.webhookUrl) {
        try {
          await this.sendLeadToWebhook(settings.webhookUrl, fullLeadData);

          await supabase
            .from("leads")
            .update({
              sent_to_webhook: true,
              webhook_sent_at: new Date().toISOString(),
            })
            .eq("id", leadId);
        } catch (error) {
          logger.error("Error sending to webhook", { error });
        }
      }

      // Send to CRM if configured
      if (settings?.crmEnabled && this.crmService.isHubSpotConfigured()) {
        try {
          const crmResult = await this.crmService.syncToHubSpot(
            fullLeadData,
            agent.name
          );

          if (crmResult.success) {
            await supabase
              .from("leads")
              .update({
                crm_synced: true,
                crm_sync_id: crmResult.crmContactId,
                crm_synced_at: new Date().toISOString(),
              })
              .eq("id", leadId);
          }
        } catch (error) {
          logger.error("Error syncing to CRM", { error });
        }
      }

      logger.info("Lead notifications completed", { leadId });
    } catch (error) {
      logger.error("Error in sendLeadNotifications", { error });
    }
  }

  /**
   * Send lead to webhook
   */
  async sendLeadToWebhook(
    webhookUrl: string,
    leadData: LeadData
  ): Promise<boolean> {
    // ✅ VALIDATION: Webhook URL (SSRF protection)
    // Using import from top of file
    let validatedUrl: string;
    try {
      validatedUrl = validateAndSanitizeUrl(webhookUrl);
    } catch (err) {
      logger.error("Invalid webhook URL", { webhookUrl, error: err });
      return false;
    }
    try {
      const response = await fetch(validatedUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          event: "lead_captured",
          timestamp: new Date().toISOString(),
          lead: leadData,
        }),
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Webhook returned ${response.status}: ${errorText.substring(0, 100)}`);
      }

      logger.info("Lead sent to webhook", { webhookUrl });
      return true;
    } catch (error) {
      logger.error("Error sending lead to webhook", { error, webhookUrl });
      return false;
    }
  }

  /**
   * Submit feedback for a conversation
   */
  async submitFeedback(
    conversationId: string,
    rating: 1 | -1,
    comment?: string
  ): Promise<boolean> {
    try {
      const supabase = createServiceClient();

      logger.debug("Submitting feedback", {
        conversationId,
        rating,
        hasComment: !!comment,
      });

      // First, check if conversation exists
      const { data: existingConv, error: checkError } = await supabase
        .from("conversations")
        .select("id, agent_id")
        .eq("id", conversationId)
        .single();

      logger.debug("Existing conversation check", {
        found: !!existingConv,
        hasError: !!checkError,
      });

      if (checkError || !existingConv) {
        logger.error("Conversation not found for feedback", {
          conversationId,
          error: checkError,
        });
        return false;
      }

      // Update with feedback
      const { data, error } = await supabase
        .from("conversations")
        .update({
          feedback_rating: rating,
          feedback_comment: comment || null,
          feedback_submitted_at: new Date().toISOString(),
        })
        .eq("id", conversationId)
        .select();

      logger.debug("Feedback update result", {
        success: !!data && !error,
        hasError: !!error,
      });

      if (error) {
        logger.error("Error submitting feedback", { error, conversationId });
        return false;
      }

      // Log Activity for Realtime Feed
      try {
        const { data: agent } = await supabase.from("agents").select("name").eq("id", existingConv.agent_id).single();
        await supabase.from("analytics_events").insert({
          event_type: "feedback_received",
          agent_id: existingConv.agent_id,
          metadata: {
            agent_name: agent?.name || "Agent",
            rating,
            conversation_id: conversationId
          }
        });
      } catch (e) {
        logger.warn("Failed to log feedback event", { error: e });
      }

      logger.info("Feedback submitted", { conversationId, rating });
      return true;
    } catch (error) {
      logger.error("Error in submitFeedback", { error });
      return false;
    }
  }

  /**
   * Get feedback statistics for an agent
   */
  async getFeedbackStats(agentId: string): Promise<{
    totalFeedback: number;
    positiveCount: number;
    negativeCount: number;
    satisfactionRate: number;
  }> {
    try {
      const supabase = createServiceClient();

      logger.debug("Getting feedback stats", { agentId });

      // First, check if agent exists
      const { data: agent, error: agentError } = await supabase
        .from("agents")
        .select("id, name")
        .eq("id", agentId)
        .single();

      logger.debug("Agent lookup for feedback stats", {
        found: !!agent,
        hasError: !!agentError,
      });

      if (agentError || !agent) {
        logger.error("Agent not found for feedback stats", { agentId });
        return {
          totalFeedback: 0,
          positiveCount: 0,
          negativeCount: 0,
          satisfactionRate: 0,
        };
      }

      // Get all conversations with feedback for this agent
      const { data, error } = await supabase
        .from("conversations")
        .select("feedback_rating, id, created_at")
        .eq("agent_id", agentId)
        .not("feedback_rating", "is", null)
        .order("created_at", { ascending: false })
        .limit(1000);

      logger.debug("Feedback data retrieved", {
        count: data?.length || 0,
        hasError: !!error,
      });

      if (error) {
        logger.error("Error getting feedback stats", { error, agentId });
        throw error;
      }

      const totalFeedback = data?.length || 0;
      const positiveCount =
        data?.filter((f) => f.feedback_rating === 1).length || 0;
      const negativeCount =
        data?.filter((f) => f.feedback_rating === -1).length || 0;

      const stats = {
        totalFeedback,
        positiveCount,
        negativeCount,
        satisfactionRate: totalFeedback > 0 ? positiveCount / totalFeedback : 0,
      };

      logger.info("Feedback stats retrieved", { agentId, stats });

      return stats;
    } catch (error) {
      logger.error("Error getting feedback stats", { error });
      return {
        totalFeedback: 0,
        positiveCount: 0,
        negativeCount: 0,
        satisfactionRate: 0,
      };
    }
  }

  /**
   * Test agent with sample questions
   */
  async testAgent(
    agentId: string,
    websiteUrl: string,
    testQuestions: string[]
  ): Promise<{
    success: boolean;
    results: Array<{
      question: string;
      response: string;
      contextFound: boolean;
      error?: string;
    }>;
  }> {
    const results = [];

    for (const question of testQuestions) {
      try {
        const context: AgentContext = {
          agentId,
          websiteUrl,
          role: "support",
          conversationHistory: [],
        };

        const result = await this.chat(context, question, `test_${Date.now()}`);

        results.push({
          question,
          response: result.response,
          contextFound: (result.context?.length || 0) > 0,
        });
      } catch (error) {
        results.push({
          question,
          response: "",
          contextFound: false,
          error: error instanceof Error ? error.message : "Unknown error",
        });
      }
    }

    return {
      success: results.every((r) => !r.error),
      results,
    };
  }

  /**
   * ✅ PUBLIC VERSION: Save conversation for public/embedded chat (no auth required)
   * Used by the public chat widget endpoint
   */
  async saveConversationPublic(
    conversationId: string,
    agentId: string,
    userMessage: string,
    assistantResponse: string
  ): Promise<boolean> {
    try {
      const supabase = createServiceClient();

      logger.debug("Saving public conversation", {
        conversationId,
        agentId,
        messageLength: userMessage.length,
        responseLength: assistantResponse.length,
      });

      // Use UPSERT to handle both new conversations and updates to existing ones
      const { error } = await supabase
        .from("conversations")
        .upsert(
          {
            id: conversationId,
            agent_id: agentId,
            user_message: userMessage,
            assistant_response: assistantResponse,
            metadata: {
              source: "public_chat",
              timestamp: new Date().toISOString(),
            },
          },
          {
            onConflict: "id",
          }
        );

      if (error) {
        logger.error("Error saving public conversation", {
          error,
          conversationId,
        });
        return false;
      }

      // Log Activity for Realtime Feed
      try {
        const { data: agent } = await supabase.from("agents").select("name").eq("id", agentId).single();
        await supabase.from("analytics_events").insert({
          event_type: "conversation_started",
          agent_id: agentId,
          metadata: {
            agent_name: agent?.name || "Agent",
            conversation_id: conversationId,
            source: "public_chat"
          }
        });
      } catch (e) {
        logger.warn("Failed to log public conversation event", { error: e });
      }

      logger.info("Public conversation saved", { conversationId, agentId });
      return true;
    } catch (error) {
      logger.error("Error in saveConversationPublic", { error });
      return false;
    }
  }

  /**
   * ✅ PUBLIC VERSION: Save lead for public/embedded chat (no auth required)
   * Used by the public chat widget endpoint
   */
  async saveLeadPublic(
    conversationId: string,
    agentId: string,
    leadData: Partial<LeadData>
  ): Promise<string | null> {
    try {
      const supabase = createServiceClient();

      logger.debug("Saving public lead", {
        conversationId,
        agentId,
        hasEmail: !!leadData.email,
        hasPhone: !!leadData.phone,
        hasName: !!leadData.name,
      });

      // Prepare lead data
      const fullLeadData: Partial<LeadData> = {
        ...leadData,
        conversationId,
        capturedAt: new Date().toISOString(),
      };

      const { data, error } = await supabase
        .from("leads")
        .insert({
          agent_id: agentId,
          conversation_id: conversationId,
          name: fullLeadData.name || null,
          email: fullLeadData.email || null,
          phone: fullLeadData.phone || null,
          company: fullLeadData.company || null,
          interest: fullLeadData.interest || null,
          captured_at: fullLeadData.capturedAt,
          status: "new",
          metadata: {
            source: "public_chat",
            captured_at: fullLeadData.capturedAt,
          },
        })
        .select("id")
        .single();

      if (error) {
        logger.error("Error saving public lead", { error, conversationId });
        return null;
      }

      // Log Activity for Realtime Feed
      try {
        const { data: agent } = await supabase.from("agents").select("name").eq("id", agentId).single();
        await supabase.from("analytics_events").insert({
          event_type: "lead_captured",
          agent_id: agentId,
          metadata: {
            agent_name: agent?.name || "Agent",
            lead_id: data.id,
            conversation_id: conversationId,
            source: "public_chat"
          }
        });
      } catch (e) {
        logger.warn("Failed to log public lead event", { error: e });
      }

      logger.info("Public lead saved", {
        leadId: data.id,
        conversationId,
        agentId,
      });

      return data.id;
    } catch (error) {
      logger.error("Error in saveLeadPublic", { error });
      return null;
    }
  }

  /**
   * ✅ PUBLIC VERSION: Send lead notifications for public/embedded chat (no auth required)
   * Used by the public chat widget endpoint
   */
  async sendLeadNotificationsPublic(
    leadId: string,
    agentId: string,
    leadData: Partial<LeadData>,
    conversationId: string
  ): Promise<void> {
    try {
      const supabase = createServiceClient();

      logger.debug("Sending public lead notifications", { leadId, agentId });

      // Get agent details and settings
      const { data: agent, error: agentError } = await supabase
        .from("agents")
        .select("name, settings")
        .eq("id", agentId)
        .single();

      if (agentError || !agent) {
        logger.error("Agent not found for public lead notifications", {
          agentId,
          error: agentError,
        });
        return;
      }

      // ✅ FIXED: Proper type assertion
      const settings = agent.settings as unknown as AgentSettings;

      // Prepare full lead data
      const fullLeadData: LeadData = {
        name: leadData.name || "",
        email: leadData.email || "",
        phone: leadData.phone || "",
        company: leadData.company || "",
        interest: leadData.interest || "",
        capturedAt: leadData.capturedAt || new Date().toISOString(),
        conversationId,
      };

      // Send to webhook if configured
      if (settings?.webhookEnabled && settings?.webhookUrl) {
        try {
          await this.sendLeadToWebhook(settings.webhookUrl, fullLeadData);

          await supabase
            .from("leads")
            .update({
              sent_to_webhook: true,
              webhook_sent_at: new Date().toISOString(),
            })
            .eq("id", leadId);
        } catch (error) {
          logger.error("Error sending to webhook in public notifications", {
            error,
          });
        }
      }

      // Send to CRM if configured
      if (settings?.crmEnabled && this.crmService.isHubSpotConfigured()) {
        try {
          const crmResult = await this.crmService.syncToHubSpot(
            fullLeadData,
            agent.name
          );

          if (crmResult.success) {
            await supabase
              .from("leads")
              .update({
                crm_synced: true,
                crm_sync_id: crmResult.crmContactId,
                crm_synced_at: new Date().toISOString(),
              })
              .eq("id", leadId);
          }
        } catch (error) {
          logger.error("Error syncing to CRM in public notifications", {
            error,
          });
        }
      }

      logger.info("Public lead notifications completed", { leadId });
    } catch (error) {
      logger.error("Error in sendLeadNotificationsPublic", { error });
    }
  }

  // Also expose the LangChain service
  public get langChainService(): LangChainService {
    // ✅ Add return type
    return this._langChainService; // ✅ Use underscore
  }
}
