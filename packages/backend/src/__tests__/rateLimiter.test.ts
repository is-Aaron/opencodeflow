/**
 * Rate Limiter Middleware Tests
 *
 * Tests for the rate limiting middleware including fixed and sliding window algorithms.
 */
/* eslint-disable import/order -- vi.mock creates virtual deps that conflict with import-order heuristics */
import type { Request, Response } from 'express';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

import { createRateLimiter, RateLimitStore } from '../middlewares/rateLimiter.js';

// Mock dependencies
vi.mock('../utils/response.js', () => ({
  sendTooManyRequestsError: vi.fn((res, message) => {
    res.status(429).json({ error: message });
  }),
}));

vi.mock('../utils/auditLogger.js', () => ({
  auditLogger: {
    logSecurityAlert: vi.fn(),
  },
}));

vi.mock('../utils/logger.js', () => ({
  default: {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
}));

describe('RateLimitStore', () => {
  let store: RateLimitStore;

  beforeEach(() => {
    vi.useFakeTimers();
    store = new RateLimitStore(60000);
  });

  afterEach(() => {
    store.destroy();
    vi.useRealTimers();
  });

  describe('fixed window', () => {
    const config = {
      maxRequests: 3,
      windowMs: 60000,
      slidingWindow: false,
    };

    it('should allow requests within limit', () => {
      const result1 = store.check('key1', config);
      expect(result1.allowed).toBe(true);
      expect(result1.remaining).toBe(2);

      const result2 = store.check('key1', config);
      expect(result2.allowed).toBe(true);
      expect(result2.remaining).toBe(1);

      const result3 = store.check('key1', config);
      expect(result3.allowed).toBe(true);
      expect(result3.remaining).toBe(0);
    });

    it('should block requests exceeding limit', () => {
      store.check('key1', config); // 1
      store.check('key1', config); // 2
      store.check('key1', config); // 3

      const result = store.check('key1', config); // 4 - should be blocked
      expect(result.allowed).toBe(false);
      expect(result.remaining).toBe(0);
    });

    it('should reset after window expires', () => {
      store.check('key1', config);
      store.check('key1', config);
      store.check('key1', config);

      // Advance time past window
      vi.advanceTimersByTime(60001);

      const result = store.check('key1', config);
      expect(result.allowed).toBe(true);
      expect(result.remaining).toBe(2);
    });

    it('should track different keys separately', () => {
      store.check('key1', config);
      store.check('key1', config);
      store.check('key1', config);

      const result1 = store.check('key1', config);
      expect(result1.allowed).toBe(false);

      // Different key should have full limit
      const result2 = store.check('key2', config);
      expect(result2.allowed).toBe(true);
      expect(result2.remaining).toBe(2);
    });
  });

  describe('sliding window', () => {
    const config = {
      maxRequests: 3,
      windowMs: 60000,
      slidingWindow: true,
    };

    it('should allow requests within limit', () => {
      const result1 = store.check('key1', config);
      expect(result1.allowed).toBe(true);
      expect(result1.remaining).toBe(2);

      vi.advanceTimersByTime(1000);
      const result2 = store.check('key1', config);
      expect(result2.allowed).toBe(true);
      expect(result2.remaining).toBe(1);
    });

    it('should block requests exceeding limit', () => {
      store.check('key1', config);
      vi.advanceTimersByTime(1000);
      store.check('key1', config);
      vi.advanceTimersByTime(1000);
      store.check('key1', config);

      const result = store.check('key1', config);
      expect(result.allowed).toBe(false);
    });

    it('should allow new requests as old ones expire', () => {
      store.check('key1', config);
      vi.advanceTimersByTime(20000);
      store.check('key1', config);
      vi.advanceTimersByTime(20000);
      store.check('key1', config);

      // At this point, first request should expire after 20 more seconds
      vi.advanceTimersByTime(20001);

      // First request has expired, should allow new one
      const result = store.check('key1', config);
      expect(result.allowed).toBe(true);
    });
  });

  describe('reset', () => {
    it('should clear entry for a key', () => {
      const config = { maxRequests: 1, windowMs: 60000, slidingWindow: false };

      store.check('key1', config);

      const blocked = store.check('key1', config);
      expect(blocked.allowed).toBe(false);

      store.reset('key1');

      const result = store.check('key1', config);
      expect(result.allowed).toBe(true);
    });
  });

  describe('getStats', () => {
    it('should return store size', () => {
      const config = { maxRequests: 10, windowMs: 60000, slidingWindow: false };

      expect(store.getStats().size).toBe(0);

      store.check('key1', config);
      store.check('key2', config);
      store.check('key3', config);

      expect(store.getStats().size).toBe(3);
    });
  });
});

describe('createRateLimiter middleware', () => {
  let mockReq: Partial<Request>;
  let mockRes: Partial<Response>;

  let mockNext: any;
  let testIpCounter: number;

  beforeEach(() => {
    vi.useFakeTimers();
    // Use unique IP for each test to avoid cross-test contamination
    testIpCounter = (testIpCounter || 0) + 1;
    const testIp = `192.168.${testIpCounter}.1`;
    mockReq = {
      ip: testIp,
      socket: { remoteAddress: testIp } as Request['socket'],
      path: '/api/test',
    };
    mockRes = {
      setHeader: vi.fn(),
      status: vi.fn().mockReturnThis(),
      json: vi.fn(),
    };
    mockNext = vi.fn();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it('should allow requests within limit', () => {
    const limiter = createRateLimiter({ maxRequests: 5, windowMs: 60000 });

    limiter(mockReq as Request, mockRes as Response, mockNext);

    expect(mockNext).toHaveBeenCalled();
    expect(mockRes.setHeader).toHaveBeenCalledWith('X-RateLimit-Limit', 5);
    expect(mockRes.setHeader).toHaveBeenCalledWith('X-RateLimit-Remaining', 4);
  });

  it('should use IP as rate limit key', () => {
    const limiter = createRateLimiter({ maxRequests: 2, windowMs: 60000 });

    // First request
    limiter(mockReq as Request, mockRes as Response, mockNext);
    expect(mockNext).toHaveBeenCalledTimes(1);

    // Second request with same IP
    limiter(mockReq as Request, mockRes as Response, mockNext);
    expect(mockNext).toHaveBeenCalledTimes(2);

    // Third request should be blocked
    mockNext.mockClear();
    limiter(mockReq as Request, mockRes as Response, mockNext);
    expect(mockNext).not.toHaveBeenCalled();
    expect(mockRes.status).toHaveBeenCalledWith(429);
  });

  it('should skip rate limiting when skip function returns true', () => {
    const limiter = createRateLimiter({
      maxRequests: 1,
      windowMs: 60000,
      skip: (req) => req.path === '/api/test',
    });

    // Even with maxRequests: 1, multiple requests should be allowed
    limiter(mockReq as Request, mockRes as Response, mockNext);
    limiter(mockReq as Request, mockRes as Response, mockNext);
    limiter(mockReq as Request, mockRes as Response, mockNext);

    expect(mockNext).toHaveBeenCalledTimes(3);
  });

  it('should call onLimitReached when limit is exceeded', () => {
    const onLimitReached = vi.fn();
    const limiter = createRateLimiter({
      maxRequests: 2,
      windowMs: 60000,
      onLimitReached,
    });

    // First two requests should succeed
    limiter(mockReq as Request, mockRes as Response, mockNext);
    limiter(mockReq as Request, mockRes as Response, mockNext);

    // onLimitReached should not be called yet
    expect(onLimitReached).not.toHaveBeenCalled();

    // Third request should trigger onLimitReached
    limiter(mockReq as Request, mockRes as Response, mockNext);

    expect(onLimitReached).toHaveBeenCalledTimes(1);
    expect(onLimitReached).toHaveBeenCalledWith(mockReq, expect.stringContaining('ip:'));
  });

  it('should set Retry-After header when rate limited', () => {
    const limiter = createRateLimiter({
      maxRequests: 1,
      windowMs: 60000,
    });

    limiter(mockReq as Request, mockRes as Response, mockNext);
    limiter(mockReq as Request, mockRes as Response, mockNext);

    expect(mockRes.setHeader).toHaveBeenCalledWith('Retry-After', expect.any(Number));
  });

  it('should use custom key extractor', () => {
    const limiter = createRateLimiter({
      maxRequests: 1,
      windowMs: 60000,
      keyExtractor: () => 'custom-key',
    });

    // First request
    limiter(mockReq as Request, mockRes as Response, mockNext);
    expect(mockNext).toHaveBeenCalledTimes(1);

    // Different IP but same custom key
    const anotherReq = { ...mockReq, ip: '10.0.0.1' };
    mockNext.mockClear();
    limiter(anotherReq as Request, mockRes as Response, mockNext);
    expect(mockNext).not.toHaveBeenCalled();
  });
});
