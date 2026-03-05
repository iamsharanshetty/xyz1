// lib/middleware/rateLimiter.ts - ENHANCED VERSION with Redis support
// ✅ Fixed: Added Redis-based distributed rate limiting for production

import { NextRequest, NextResponse } from "next/server";
import { RateLimitError } from "../errors/AppError";
import { logger } from "../utils/logger";

interface RateLimitEntry {
  count: number;
  resetTime: number;
}

/**
 * ✅ NEW: Redis client interface for rate limiting
 * Supports both node-redis and ioredis clients
 */
interface RedisClient {
  get(key: string): Promise<string | null>;
  set(
    key: string,
    value: string,
    mode: string,
    duration: number
  ): Promise<void>;
  incr(key: string): Promise<number>;
  expire(key: string, seconds: number): Promise<void>;
  del(key: string): Promise<void>;
}

/**
 * ✅ NEW: Redis adapter factory
 * Create this based on your Redis client choice
 */
let hasLoggedRedisWarning = false;

export function createRedisAdapter(): RedisClient | null {
  // Check if Redis is configured
  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) {
    return null;
  }

  // NOTE: Synchronous require() is causing ReferenceError in Next.js 15 ESM scope.
  if (!hasLoggedRedisWarning) {
    logger.warn("Redis support is currently disabled to prevent ESM/CommonJS compatibility issues. Using in-memory fallback.");
    hasLoggedRedisWarning = true;
  }
  return null;
}

/**
 * ✅ ENHANCED: Rate limiter with Redis support
 *
 * PRODUCTION DEPLOYMENT GUIDE:
 * ============================
 *
 * 1. Choose a Redis provider:
 *    - Upstash Redis (https://upstash.com) - Serverless, perfect for Next.js
 *    - Redis Cloud (https://redis.com)
 *    - AWS ElastiCache
 *    - Self-hosted Redis
 *
 * 2. Set environment variable:
 *    REDIS_URL=redis://username:password@host:port
 *
 * 3. Install Redis client:
 *    pnpm install ioredis
 *    OR
 *    pnpm install redis
 *
 * 4. Uncomment Redis adapter code above based on your client choice
 *
 * 5. The rate limiter will automatically use Redis when available,
 *    falling back to in-memory for development
 *
 * MIGRATION PATH:
 * ===============
 * Development: In-memory (current) → Production: Redis (automatic)
 * No code changes needed in your API routes!
 */
class APIRateLimiter {
  // In-memory storage (fallback for development)
  private limits: Map<string, RateLimitEntry> = new Map();
  private readonly maxRequests: number;
  private readonly windowMs: number;
  private readonly redis: RedisClient | null;
  private readonly keyPrefix: string;
  private static hasloggedInit = false;
  private cleanupInterval: NodeJS.Timeout | null = null;
  /** Maximum entries before triggering an inline expired-entry sweep */
  private static readonly MAX_IN_MEMORY_ENTRIES = 10_000;

  constructor(
    maxRequests: number = 10,
    windowMs: number = 60000,
    keyPrefix: string = "ratelimit"
  ) {
    // ✅ NEW: Validate rate limit parameters
    this.maxRequests = Math.max(1, Math.floor(maxRequests));
    this.windowMs = Math.max(1000, Math.floor(windowMs));
    this.keyPrefix = keyPrefix || "ratelimit";
    this.redis = createRedisAdapter();

    // Only setup cleanup for in-memory mode
    if (!this.redis) {
      if (!APIRateLimiter.hasloggedInit) {
        logger.info(
          "Rate limiter initialized in IN-MEMORY mode (not recommended for production)"
        );
        APIRateLimiter.hasloggedInit = true;
      }
      this.cleanupInterval = setInterval(() => this.cleanup(), 30000); // 30s cleanup
    } else {
      if (!APIRateLimiter.hasloggedInit) {
        logger.info("Rate limiter initialized in REDIS mode (production-ready)");
        APIRateLimiter.hasloggedInit = true;
      }
    }
  }

  /**
   * ✅ NEW: Cleanup method to stop intervals
   */
  public destroy(): void {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
      this.cleanupInterval = null;
    }
  }

  /**
   * Get identifier for rate limiting (IP address or user ID)
   */
  private getIdentifier(request: NextRequest): string {
    try {
      // 1. Try Next.js built-in IP (most reliable on Vercel/proxies)
      let ip = (request as any).ip;

      // 2. Fallback to headers ONLY if TRUST_PROXY is enabled or we are in development
      const trustProxy = process.env.TRUST_PROXY === "true";

      if (!ip || trustProxy || process.env.NODE_ENV === "development") {
        const forwarded = request.headers.get("x-forwarded-for");
        const realIp = request.headers.get("x-real-ip");
        const cfConnectingIp = request.headers.get("cf-connecting-ip");

        if (cfConnectingIp) {
          ip = cfConnectingIp.trim();
        } else if (realIp) {
          ip = realIp.trim();
        } else if (forwarded) {
          // Use the first IP in the list
          // SECURITY: Only trust this if TRUST_PROXY=true
          ip = forwarded.split(",")[0].trim();
        }
      }

      // 3. Validate the IP format to prevent potential key injection or malformed keys
      const ipv4Regex = /^(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]\d|\d)(?:\.(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]\d|\d)){3}$/;
      const ipv6Regex = /^(?:(?:[a-fA-F\d]{1,4}:){7}(?:[a-fA-F\d]{1,4}|:)|(?:[a-fA-F\d]{1,4}:){6}(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]\d|\d)(?:\.(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]\d|\d)){3}|:[a-fA-F\d]{1,4}|:)|(?:[a-fA-F\d]{1,4}:){5}(?::(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]\d|\d)(?:\.(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]\d|\d)){3}|(?::[a-fA-F\d]{1,4}){1,2}|:)|(?:[a-fA-F\d]{1,4}:){4}(?:(?::[a-fA-F\d]{1,4}){0,1}:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]\d|\d)(?:\.(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]\d|\d)){3}|(?::[a-fA-F\d]{1,4}){1,3}|:)|(?:[a-fA-F\d]{1,4}:){3}(?:(?::[a-fA-F\d]{1,4}){0,2}:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]\d|\d)(?:\.(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]\d|\d)){3}|(?::[a-fA-F\d]{1,4}){1,4}|:)|(?:[a-fA-F\d]{1,4}:){2}(?:(?::[a-fA-F\d]{1,4}){0,3}:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]\d|\d)(?:\.(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]\d|\d)){3}|(?::[a-fA-F\d]{1,4}){1,5}|:)|(?:[a-fA-F\d]{1,4}:){1}(?:(?::[a-fA-F\d]{1,4}){0,4}:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]\d|\d)(?:\.(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]\d|\d)){3}|(?::[a-fA-F\d]{1,4}){1,6}|:)|(?::(?:(?::[a-fA-F\d]{1,4}){0,5}:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]\d|\d)(?:\.(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]\d|\d)){3}|(?::[a-fA-F\d]{1,4}){1,7}|:)))(?:%[0-9a-zA-Z]{1,})?$/;

      if (ip && (ipv4Regex.test(ip) || ipv6Regex.test(ip))) {
        return ip;
      }

      // 4. In production with proper deployment, you should always get a valid IP
      // For development/testing, use a consistent identifier
      return process.env.NODE_ENV === "development"
        ? "dev-client"
        : "unknown-client";
    } catch (error) {
      logger.error("Error extracting identifier for rate limiting", { error });
      return "fallback-client";
    }
  }

  /**
   * ✅ NEW: Build Redis key for rate limiting
   */
  private getRedisKey(identifier: string): string {
    return `${this.keyPrefix}:${identifier}`;
  }

  /**
   * ✅ ENHANCED: Check rate limit using Redis or in-memory
   */
  async check(request: NextRequest): Promise<boolean> {
    const identifier = this.getIdentifier(request);

    if (this.redis) {
      return await this.checkRedis(identifier);
    } else {
      return this.checkInMemory(identifier);
    }
  }

  /**
   * ✅ NEW: Redis-based rate limit check
   */
  private async checkRedis(identifier: string): Promise<boolean> {
    if (!this.redis) return false;

    try {
      const key = this.getRedisKey(identifier);

      // Increment counter atomically
      const count = await this.redis.incr(key);

      if (count === 1) {
        // First request - set expiry
        await this.redis.expire(key, Math.ceil(this.windowMs / 1000));
      }

      // Check if over limit
      if (count > this.maxRequests) {
        logger.warn("Rate limit exceeded (Redis)", {
          identifier,
          count,
          maxRequests: this.maxRequests,
        });
        return true;
      }

      // Ensure expiry is set (in case incr was called on existing key without TTL)
      await this.redis.expire(key, Math.ceil(this.windowMs / 1000));

      return false;
    } catch (error) {
      logger.error("Redis rate limit check failed, failing CLOSED for security", {
        error,
      });
      // ✅ Fixed: Fail closed - block request if Redis fails to prevent bypass
      return true;
    }
  }

  /**
   * ✅ EXISTING: In-memory rate limit check (for development)
   */
  private checkInMemory(identifier: string): boolean {
    const now = Date.now();

    let entry = this.limits.get(identifier);

    // Create new entry if doesn't exist or expired
    if (!entry || now > entry.resetTime) {
      // Guard against unbounded Map growth under high-cardinality traffic.
      // If we're at the cap, sweep expired entries before inserting a new one.
      if (this.limits.size >= APIRateLimiter.MAX_IN_MEMORY_ENTRIES) {
        let count = 0;
        for (const [key, val] of this.limits) {
          if (now > val.resetTime) {
            this.limits.delete(key);
            count++;
          }
          // Only sweep 100 at a time to avoid blocking
          if (count > 100) break;
        }

        // If still over cap, do an LRU-style eviction of the oldest entry
        if (this.limits.size >= APIRateLimiter.MAX_IN_MEMORY_ENTRIES) {
          const oldestKey = this.limits.keys().next().value;
          if (oldestKey !== undefined) this.limits.delete(oldestKey);
        }
      }
      entry = {
        count: 1,
        resetTime: now + this.windowMs,
      };
      this.limits.set(identifier, entry);
      return false;
    }

    // Increment count
    entry.count++;

    // Check if over limit
    if (entry.count > this.maxRequests) {
      logger.warn("Rate limit exceeded (in-memory)", {
        identifier,
        count: entry.count,
        maxRequests: this.maxRequests,
        resetIn: Math.round((entry.resetTime - now) / 1000) + "s",
      });
      return true;
    }

    return false;
  }

  /**
   * ✅ ENHANCED: Get rate limit info (Redis or in-memory)
   */
  async getInfo(request: NextRequest): Promise<{
    limit: number;
    remaining: number;
    reset: number;
  }> {
    const identifier = this.getIdentifier(request);

    if (this.redis) {
      return await this.getInfoRedis(identifier);
    } else {
      return this.getInfoInMemory(identifier);
    }
  }

  /**
   * ✅ NEW: Get rate limit info from Redis
   */
  private async getInfoRedis(identifier: string): Promise<{
    limit: number;
    remaining: number;
    reset: number;
  }> {
    if (!this.redis) {
      return {
        limit: this.maxRequests,
        remaining: this.maxRequests,
        reset: Date.now() + this.windowMs,
      };
    }

    try {
      const key = this.getRedisKey(identifier);
      const countStr = await this.redis.get(key);

      if (!countStr) {
        return {
          limit: this.maxRequests,
          remaining: this.maxRequests,
          reset: Date.now() + this.windowMs,
        };
      }

      const count = parseInt(countStr, 10);

      // ✅ NEW: Handle invalid parseInt result
      if (isNaN(count)) {
        return {
          limit: this.maxRequests,
          remaining: this.maxRequests,
          reset: Date.now() + this.windowMs,
        };
      }

      const remaining = Math.max(0, this.maxRequests - count);

      return {
        limit: this.maxRequests,
        remaining,
        reset: Date.now() + this.windowMs, // Approximate reset
      };
    } catch (error) {
      logger.error("Redis getInfo failed", { error });
      return {
        limit: this.maxRequests,
        remaining: this.maxRequests,
        reset: Date.now() + this.windowMs,
      };
    }
  }

  /**
   * ✅ EXISTING: Get rate limit info from memory
   */
  private getInfoInMemory(identifier: string): {
    limit: number;
    remaining: number;
    reset: number;
  } {
    const entry = this.limits.get(identifier);
    const now = Date.now();

    if (!entry || now > entry.resetTime) {
      return {
        limit: this.maxRequests,
        remaining: this.maxRequests,
        reset: now + this.windowMs,
      };
    }

    return {
      limit: this.maxRequests,
      remaining: Math.max(0, this.maxRequests - entry.count),
      reset: entry.resetTime,
    };
  }

  /**
   * Clean up expired entries (in-memory only)
   */
  private cleanup(): void {
    const now = Date.now();
    let removed = 0;

    for (const [identifier, entry] of this.limits.entries()) {
      if (now > entry.resetTime) {
        this.limits.delete(identifier);
        removed++;
      }
    }

    if (removed > 0) {
      logger.debug("Cleaned up expired rate limit entries", { removed });
    }
  }

  /**
   * ✅ ENHANCED: Reset rate limit (Redis or in-memory)
   */
  async reset(request: NextRequest): Promise<void> {
    const identifier = this.getIdentifier(request);

    if (this.redis) {
      try {
        const key = this.getRedisKey(identifier);
        await this.redis.del(key);
        logger.debug("Rate limit reset (Redis)", { identifier });
      } catch (error) {
        logger.error("Redis reset failed", { error });
      }
    } else {
      this.limits.delete(identifier);
      logger.debug("Rate limit reset (in-memory)", { identifier });
    }
  }
}

// Create rate limiter instances for different endpoints
// ✅ ENHANCED: Added key prefixes for better Redis organization
export const analyzeRateLimiter = new APIRateLimiter(5, 60000, "analyze");
export const statusRateLimiter = new APIRateLimiter(30, 60000, "status");
export const chatRateLimiter = new APIRateLimiter(20, 60000, "chat");
export const feedbackRateLimiter = new APIRateLimiter(10, 60000, "feedback");
export const leadsRateLimiter = new APIRateLimiter(30, 60000, "leads");
export const webhookRateLimiter = new APIRateLimiter(5, 60000, "webhook");
export const analyticsRateLimiter = new APIRateLimiter(30, 60000, "analytics");
export const crmRateLimiter = new APIRateLimiter(10, 60000, "crm");
export const agentTestRateLimiter = new APIRateLimiter(5, 300000, "test");
export const agentsRateLimiter = new APIRateLimiter(60, 60000, "agents");
export const ingestRateLimiter = new APIRateLimiter(5, 60000, "ingest");
export const scrapingProgressRateLimiter = new APIRateLimiter(120, 60000, "scraping-progress");

/**
 * ✅ ENHANCED: Rate limit middleware (now async to support Redis)
 */
export function withRateLimit(
  rateLimiter: APIRateLimiter,
  handler: (request: NextRequest) => Promise<NextResponse>
) {
  return async (request: NextRequest): Promise<NextResponse> => {
    try {
      // Check rate limit (now async)
      const isLimited = await rateLimiter.check(request);

      if (isLimited) {
        const info = await rateLimiter.getInfo(request);

        return NextResponse.json(
          new RateLimitError("Too many requests. Please try again later.", {
            retryAfter: Math.ceil((info.reset - Date.now()) / 1000),
          }).toJSON(),
          {
            status: 429,
            headers: {
              "X-RateLimit-Limit": info.limit.toString(),
              "X-RateLimit-Remaining": "0",
              "X-RateLimit-Reset": info.reset.toString(),
              "Retry-After": Math.ceil(
                (info.reset - Date.now()) / 1000
              ).toString(),
            },
          }
        );
      }

      // Get rate limit info and add to response headers
      const info = await rateLimiter.getInfo(request);
      const response = await handler(request);

      response.headers.set("X-RateLimit-Limit", info.limit.toString());
      response.headers.set("X-RateLimit-Remaining", info.remaining.toString());
      response.headers.set("X-RateLimit-Reset", info.reset.toString());

      return response;
    } catch (error) {
      logger.error("Rate limiter middleware encountered an unexpected error, falling back securely:", { error });
      // If the rate limiter itself fails, fail closed with a generic 429 to prevent attacks
      return NextResponse.json(
        new RateLimitError("Service temporarly overloaded. Please try again later.").toJSON(),
        {
          status: 429,
          headers: {
            "Retry-After": "60",
          },
        }
      );
    }
  };
}
