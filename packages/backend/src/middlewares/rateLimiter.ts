/**
 * Rate Limiting Middleware
 *
 * Provides per-API-key and IP-based rate limiting to prevent abuse
 * and protect against brute force attacks.
 *
 * Features:
 * - Per-API-key rate limiting
 * - Per-IP rate limiting (fallback when no API key)
 * - Sliding window algorithm
 * - Configurable limits per endpoint
 * - Rate limit headers in responses
 */

import { env } from '../config/env.js';
import { auditLogger } from '../utils/auditLogger.js';
import logger from '../utils/logger.js';
import { sendTooManyRequestsError } from '../utils/response.js';

import type { RequestWithId } from '../types/index.js';
import type { Request, Response, NextFunction } from 'express';

// =============================================================================
// Types
// =============================================================================

interface RateLimitEntry {
  count: number;
  windowStart: number;
  tokens: number[]; // For sliding window: timestamps of each request
}

interface RateLimitConfig {
  /** Maximum requests per window */
  maxRequests: number;
  /** Window size in milliseconds */
  windowMs: number;
  /** Use sliding window (more accurate but more memory) */
  slidingWindow?: boolean;
  /** Custom key extractor */
  keyExtractor?: (req: Request) => string | null;
  /** Skip rate limiting for certain requests */
  skip?: (req: Request) => boolean;
  /** Message to return when rate limited */
  message?: string;
  /** Handler for rate limit exceeded */
  onLimitReached?: (req: Request, key: string) => void;
}

// =============================================================================
// Rate Limit Store
// =============================================================================

class RateLimitStore {
  private entries = new Map<string, RateLimitEntry>();
  private cleanupInterval: ReturnType<typeof setInterval> | null = null;

  constructor(cleanupIntervalMs: number = 60 * 1000) {
    // Start cleanup timer
    this.cleanupInterval = setInterval(() => {
      this.cleanup();
    }, cleanupIntervalMs);

    // Allow process to exit
    this.cleanupInterval.unref();
  }

  /**
   * Check and increment rate limit
   * Returns remaining requests (negative if exceeded)
   */
  check(
    key: string,
    config: RateLimitConfig
  ): {
    allowed: boolean;
    remaining: number;
    resetAt: number;
    limit: number;
  } {
    const now = Date.now();
    const entry = this.entries.get(key);

    if (!entry) {
      // First request for this key
      this.entries.set(key, {
        count: 1,
        windowStart: now,
        tokens: config.slidingWindow ? [now] : [],
      });

      return {
        allowed: true,
        remaining: config.maxRequests - 1,
        resetAt: now + config.windowMs,
        limit: config.maxRequests,
      };
    }

    if (config.slidingWindow) {
      // Sliding window implementation
      return this.checkSlidingWindow(key, entry, config, now);
    }

    // Fixed window implementation
    return this.checkFixedWindow(key, entry, config, now);
  }

  private checkFixedWindow(
    _key: string,
    entry: RateLimitEntry,
    config: RateLimitConfig,
    now: number
  ): { allowed: boolean; remaining: number; resetAt: number; limit: number } {
    // Check if window has expired
    if (now - entry.windowStart >= config.windowMs) {
      // Reset window
      entry.count = 1;
      entry.windowStart = now;

      return {
        allowed: true,
        remaining: config.maxRequests - 1,
        resetAt: now + config.windowMs,
        limit: config.maxRequests,
      };
    }

    // Increment count
    entry.count += 1;
    const resetAt = entry.windowStart + config.windowMs;
    const remaining = config.maxRequests - entry.count;

    return {
      allowed: remaining >= 0,
      remaining: Math.max(0, remaining),
      resetAt,
      limit: config.maxRequests,
    };
  }

  private checkSlidingWindow(
    _key: string,
    entry: RateLimitEntry,
    config: RateLimitConfig,
    now: number
  ): { allowed: boolean; remaining: number; resetAt: number; limit: number } {
    // Remove expired tokens
    const cutoff = now - config.windowMs;
    entry.tokens = entry.tokens.filter((t) => t > cutoff);

    // Check if limit exceeded
    if (entry.tokens.length >= config.maxRequests) {
      const oldestToken = entry.tokens[0] ?? now;
      return {
        allowed: false,
        remaining: 0,
        resetAt: oldestToken + config.windowMs,
        limit: config.maxRequests,
      };
    }

    // Add new token
    entry.tokens.push(now);

    const resetAt =
      entry.tokens.length > 0 ? (entry.tokens[0] ?? now) + config.windowMs : now + config.windowMs;

    return {
      allowed: true,
      remaining: config.maxRequests - entry.tokens.length,
      resetAt,
      limit: config.maxRequests,
    };
  }

  /**
   * Clear entry for a key
   */
  reset(key: string): void {
    this.entries.delete(key);
  }

  /**
   * Clean up expired entries
   */
  private cleanup(): void {
    const now = Date.now();
    let cleaned = 0;

    for (const [key, entry] of this.entries.entries()) {
      // For sliding window, check if all tokens are expired
      if (entry.tokens.length > 0) {
        const maxTtl = Math.max(...entry.tokens) + 60 * 60 * 1000; // 1 hour buffer
        if (now > maxTtl) {
          this.entries.delete(key);
          cleaned++;
        }
      } else {
        // For fixed window, check if window is long expired
        if (now - entry.windowStart > 60 * 60 * 1000) {
          this.entries.delete(key);
          cleaned++;
        }
      }
    }

    if (cleaned > 0) {
      logger.debug('RateLimiter', 'Cleaned expired entries', { cleaned });
    }
  }

  /**
   * Get statistics
   */
  getStats(): { size: number } {
    return { size: this.entries.size };
  }

  /**
   * Destroy store
   */
  destroy(): void {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
      this.cleanupInterval = null;
    }
    this.entries.clear();
  }
}

// =============================================================================
// Default Store Instance
// =============================================================================

const defaultStore = new RateLimitStore();

// =============================================================================
// Middleware Factory
// =============================================================================

/**
 * Default key extractor - uses client IP for rate limiting
 */
function defaultKeyExtractor(req: Request): string {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  return `ip:${ip}`;
}

/**
 * Create a rate limiting middleware
 */
export function createRateLimiter(config: Partial<RateLimitConfig> = {}) {
  const fullConfig: RateLimitConfig = {
    maxRequests: config.maxRequests ?? 100,
    windowMs: config.windowMs ?? 15 * 60 * 1000, // 15 minutes
    slidingWindow: config.slidingWindow ?? false,
    keyExtractor: config.keyExtractor ?? defaultKeyExtractor,
    skip: config.skip,
    message: config.message ?? 'Too many requests, please try again later.',
    onLimitReached: config.onLimitReached,
  };

  return (req: Request, res: Response, next: NextFunction): void => {
    // Check if we should skip rate limiting
    if (fullConfig.skip?.(req)) {
      next();
      return;
    }

    // Extract rate limit key
    const keyExtractor = fullConfig.keyExtractor;
    const key = keyExtractor ? keyExtractor(req) : undefined;
    if (!key) {
      next();
      return;
    }

    // Check rate limit
    const result = defaultStore.check(key, fullConfig);

    // Set rate limit headers
    res.setHeader('X-RateLimit-Limit', result.limit);
    res.setHeader('X-RateLimit-Remaining', result.remaining);
    res.setHeader('X-RateLimit-Reset', Math.ceil(result.resetAt / 1000));

    if (!result.allowed) {
      // Rate limit exceeded
      const requestId = (req as RequestWithId).requestId;
      const clientIp = req.ip || req.socket.remoteAddress || 'unknown';

      // Log the event
      const keyPreview = key;

      logger.warn('RateLimiter', 'Rate limit exceeded', {
        key: keyPreview,
        limit: result.limit,
        requestId,
      });

      // Audit log
      auditLogger.logSecurityAlert(
        'rate_limit_exceeded',
        'warning',
        { type: 'system', id: keyPreview, ip: clientIp },
        { limit: result.limit, windowMs: fullConfig.windowMs }
      );

      // Custom handler
      fullConfig.onLimitReached?.(req, key);

      // Set Retry-After header
      const retryAfter = Math.ceil((result.resetAt - Date.now()) / 1000);
      res.setHeader('Retry-After', Math.max(1, retryAfter));

      sendTooManyRequestsError(
        res,
        fullConfig.message ?? 'Rate limit exceeded',
        `Rate limit of ${result.limit} requests per ${fullConfig.windowMs / 1000}s exceeded.`
      );
      return;
    }

    next();
  };
}

// =============================================================================
// Preset Configurations
// =============================================================================

/**
 * Standard API rate limiter
 * 默认 500 请求/15 分钟，可通过 RATE_LIMIT_MAX_REQUESTS、RATE_LIMIT_WINDOW_MS 配置
 */
export const apiRateLimiter = createRateLimiter({
  maxRequests: env.rateLimit.maxRequests,
  windowMs: env.rateLimit.windowMs,
  skip: (req) => {
    // Skip health checks
    return req.path === '/health' || req.path.startsWith('/health/');
  },
});

// =============================================================================
// Exports
// =============================================================================

export { RateLimitStore, defaultStore };
export type { RateLimitConfig, RateLimitEntry };
