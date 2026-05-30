/**
 * 缓存工具测试
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

import { LRUCache, createSdkCache } from '../utils/cache.js';

// Mock logger to prevent console output during tests
vi.mock('../utils/logger.js', () => ({
  default: {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
}));

describe('LRUCache', () => {
  let cache: LRUCache<string, string>;

  beforeEach(() => {
    cache = new LRUCache<string, string>({
      maxSize: 3,
      ttl: 1000, // 1 second TTL for testing
      cleanupInterval: 0, // Disable auto cleanup for tests
      name: 'Test Cache',
    });
  });

  afterEach(() => {
    cache.destroy();
  });

  describe('basic operations', () => {
    it('should set and get values', () => {
      cache.set('key1', 'value1');

      expect(cache.get('key1')).toBe('value1');
    });

    it('should return undefined for non-existent keys', () => {
      expect(cache.get('nonexistent')).toBeUndefined();
    });

    it('should update existing keys', () => {
      cache.set('key1', 'value1');
      cache.set('key1', 'updated');

      expect(cache.get('key1')).toBe('updated');
    });

    it('should check if key exists', () => {
      cache.set('key1', 'value1');

      expect(cache.has('key1')).toBe(true);
      expect(cache.has('nonexistent')).toBe(false);
    });

    it('should delete keys', () => {
      cache.set('key1', 'value1');

      expect(cache.delete('key1')).toBe(true);
      expect(cache.get('key1')).toBeUndefined();
    });

    it('should clear all entries', () => {
      cache.set('key1', 'value1');
      cache.set('key2', 'value2');

      cache.clear();

      expect(cache.size).toBe(0);
      expect(cache.get('key1')).toBeUndefined();
    });
  });

  describe('LRU eviction', () => {
    it('should evict least recently used when max size is reached', () => {
      // Use fake timers to control timestamps precisely
      vi.useFakeTimers();
      const baseTime = Date.now();

      // Create fresh cache with fake timers active
      const testCache = new LRUCache<string, string>({
        maxSize: 3,
        ttl: 10000, // Long TTL to avoid expiration
        cleanupInterval: 0,
        name: 'LRU Test Cache',
      });

      // Set initial keys with advancing timestamps
      vi.setSystemTime(baseTime);
      testCache.set('key1', 'value1');

      vi.setSystemTime(baseTime + 100);
      testCache.set('key2', 'value2');

      vi.setSystemTime(baseTime + 200);
      testCache.set('key3', 'value3');

      // Access key1 to make it recently used (timestamp now > key2, key3)
      vi.setSystemTime(baseTime + 300);
      testCache.get('key1');

      // Add key4 - should evict key2 (oldest lastAccessedAt at baseTime+100)
      vi.setSystemTime(baseTime + 400);
      testCache.set('key4', 'value4');

      expect(testCache.get('key1')).toBe('value1');
      expect(testCache.get('key2')).toBeUndefined();
      expect(testCache.get('key3')).toBe('value3');
      expect(testCache.get('key4')).toBe('value4');

      testCache.destroy();
      vi.useRealTimers();
    });

    it('should track eviction count', () => {
      cache.set('key1', 'value1');
      cache.set('key2', 'value2');
      cache.set('key3', 'value3');
      cache.set('key4', 'value4'); // This should evict key1

      const stats = cache.getStats();
      expect(stats.evictions).toBe(1);
    });
  });

  describe('TTL expiration', () => {
    it('should expire entries after TTL', async () => {
      cache.set('key1', 'value1');

      // Wait for TTL to expire
      await new Promise((resolve) => setTimeout(resolve, 1100));

      expect(cache.get('key1')).toBeUndefined();
    });

    it('should track expiration count', async () => {
      cache.set('key1', 'value1');

      await new Promise((resolve) => setTimeout(resolve, 1100));

      cache.get('key1'); // This should detect expiration

      const stats = cache.getStats();
      expect(stats.expirations).toBe(1);
    });

    it('should update TTL on access when configured', () => {
      vi.useFakeTimers();
      const baseTime = Date.now();

      const updatingCache = new LRUCache<string, string>({
        maxSize: 3,
        ttl: 1000,
        cleanupInterval: 0,
        updateTtlOnAccess: true,
      });

      vi.setSystemTime(baseTime);
      updatingCache.set('key1', 'value1');

      // Access before expiration - at 600ms
      vi.setSystemTime(baseTime + 600);
      updatingCache.get('key1');

      // Wait again - should not expire because TTL was updated
      // At 1200ms total, but only 600ms since last access
      vi.setSystemTime(baseTime + 1200);
      expect(updatingCache.get('key1')).toBe('value1');

      updatingCache.destroy();
      vi.useRealTimers();
    });
  });

  describe('statistics', () => {
    it('should track hits and misses', () => {
      cache.set('key1', 'value1');

      cache.get('key1'); // hit
      cache.get('key1'); // hit
      cache.get('nonexistent'); // miss

      const stats = cache.getStats();
      expect(stats.hits).toBe(2);
      expect(stats.misses).toBe(1);
      expect(stats.hitRate).toBeCloseTo(0.667, 2);
    });

    it('should track size', () => {
      cache.set('key1', 'value1');
      cache.set('key2', 'value2');

      const stats = cache.getStats();
      expect(stats.size).toBe(2);
      expect(stats.maxSize).toBe(3);
    });

    it('should reset statistics', () => {
      cache.set('key1', 'value1');
      cache.get('key1');
      cache.get('nonexistent');

      cache.resetStats();

      const stats = cache.getStats();
      expect(stats.hits).toBe(0);
      expect(stats.misses).toBe(0);
    });
  });

  describe('utility methods', () => {
    it('should return all keys', () => {
      cache.set('key1', 'value1');
      cache.set('key2', 'value2');

      const keys = cache.keys();
      expect(keys).toContain('key1');
      expect(keys).toContain('key2');
    });

    it('should return all values (excluding expired)', () => {
      cache.set('key1', 'value1');
      cache.set('key2', 'value2');

      const values = cache.values();
      expect(values).toContain('value1');
      expect(values).toContain('value2');
    });
  });
});

describe('createSdkCache', () => {
  it('should create a cache with SDK-specific defaults', () => {
    const sdkCache = createSdkCache<object>();

    expect(sdkCache).toBeInstanceOf(LRUCache);

    const stats = sdkCache.getStats();
    expect(stats.maxSize).toBe(50); // Default SDK cache size

    sdkCache.destroy();
  });

  it('should allow custom options', () => {
    const sdkCache = createSdkCache<object>({
      maxSize: 10,
    });

    const stats = sdkCache.getStats();
    expect(stats.maxSize).toBe(10);

    sdkCache.destroy();
  });
});
