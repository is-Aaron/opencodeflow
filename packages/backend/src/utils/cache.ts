/**
 * 通用缓存工具
 * 提供 TTL（生存时间）和 LRU（最近最少使用）淘汰策略
 */

import logger from './logger.js';

/**
 * 缓存条目
 */
interface CacheEntry<T> {
  value: T;
  createdAt: number;
  lastAccessedAt: number;
  accessCount: number;
}

/**
 * 缓存配置选项
 */
export interface CacheOptions {
  /** 最大缓存条目数，默认 100 */
  maxSize?: number;
  /** TTL（毫秒），默认 30 分钟。0 表示永不过期 */
  ttl?: number;
  /** 清理间隔（毫秒），默认 5 分钟 */
  cleanupInterval?: number;
  /** 缓存名称，用于日志 */
  name?: string;
  /** 是否在访问时更新 TTL，默认 true */
  updateTtlOnAccess?: boolean;
}

/**
 * 缓存统计信息
 */
export interface CacheStats {
  /** 当前缓存大小 */
  size: number;
  /** 最大缓存大小 */
  maxSize: number;
  /** 命中次数 */
  hits: number;
  /** 未命中次数 */
  misses: number;
  /** 命中率 */
  hitRate: number;
  /** 过期淘汰次数 */
  expirations: number;
  /** LRU 淘汰次数 */
  evictions: number;
}

/**
 * 默认配置
 */
const DEFAULT_OPTIONS: Required<CacheOptions> = {
  maxSize: 100,
  ttl: 30 * 60 * 1000, // 30 分钟
  cleanupInterval: 5 * 60 * 1000, // 5 分钟
  name: 'Cache',
  updateTtlOnAccess: true,
};

/**
 * LRU 缓存实现
 * 支持 TTL 过期和 LRU 淘汰策略
 */
export class LRUCache<K, V> {
  private cache: Map<K, CacheEntry<V>>;
  private options: Required<CacheOptions>;
  private cleanupTimer: ReturnType<typeof setInterval> | null = null;

  // 统计
  private hits = 0;
  private misses = 0;
  private expirations = 0;
  private evictions = 0;

  constructor(options: CacheOptions = {}) {
    this.cache = new Map();
    this.options = { ...DEFAULT_OPTIONS, ...options };

    // 启动定期清理
    if (this.options.cleanupInterval > 0) {
      this.startCleanup();
    }
  }

  /**
   * 获取缓存值
   * @param key - 缓存键
   * @returns 缓存值，如果不存在或已过期则返回 undefined
   */
  get(key: K): V | undefined {
    const entry = this.cache.get(key);

    if (!entry) {
      this.misses++;
      return undefined;
    }

    // 检查是否过期
    if (this.isExpired(entry)) {
      this.cache.delete(key);
      this.expirations++;
      this.misses++;
      logger.debug(this.options.name, 'Cache entry expired', { key: String(key) });
      return undefined;
    }

    // 更新访问信息
    entry.lastAccessedAt = Date.now();
    entry.accessCount++;

    // Re-insert to move to end (most recently used) for O(1) LRU eviction
    this.cache.delete(key);
    this.cache.set(key, entry);

    this.hits++;
    return entry.value;
  }

  /**
   * 设置缓存值
   * @param key - 缓存键
   * @param value - 缓存值
   */
  set(key: K, value: V): void {
    // 如果已存在，更新值并 re-insert to maintain LRU order
    const existing = this.cache.get(key);
    if (existing) {
      existing.value = value;
      existing.lastAccessedAt = Date.now();
      existing.accessCount++;
      this.cache.delete(key);
      this.cache.set(key, existing);
      return;
    }

    // 检查是否需要淘汰
    if (this.cache.size >= this.options.maxSize) {
      this.evictLRU();
    }

    // 添加新条目
    const now = Date.now();
    this.cache.set(key, {
      value,
      createdAt: now,
      lastAccessedAt: now,
      accessCount: 1,
    });

    logger.debug(this.options.name, 'Cache entry added', {
      key: String(key),
      size: this.cache.size,
      maxSize: this.options.maxSize,
    });
  }

  /**
   * 检查缓存中是否存在某个键
   * @param key - 缓存键
   * @returns 是否存在且未过期
   */
  has(key: K): boolean {
    const entry = this.cache.get(key);
    if (!entry) return false;

    if (this.isExpired(entry)) {
      this.cache.delete(key);
      this.expirations++;
      return false;
    }

    return true;
  }

  /**
   * 删除缓存条目
   * @param key - 缓存键
   * @returns 是否删除成功
   */
  delete(key: K): boolean {
    return this.cache.delete(key);
  }

  /**
   * 清空缓存
   */
  clear(): void {
    this.cache.clear();
    logger.debug(this.options.name, 'Cache cleared');
  }

  /**
   * 获取缓存大小
   */
  get size(): number {
    return this.cache.size;
  }

  /**
   * 获取缓存统计信息
   */
  getStats(): CacheStats {
    const total = this.hits + this.misses;
    return {
      size: this.cache.size,
      maxSize: this.options.maxSize,
      hits: this.hits,
      misses: this.misses,
      hitRate: total > 0 ? this.hits / total : 0,
      expirations: this.expirations,
      evictions: this.evictions,
    };
  }

  /**
   * 重置统计信息
   */
  resetStats(): void {
    this.hits = 0;
    this.misses = 0;
    this.expirations = 0;
    this.evictions = 0;
  }

  /**
   * 获取所有键
   */
  keys(): K[] {
    return Array.from(this.cache.keys());
  }

  /**
   * 获取所有值
   */
  values(): V[] {
    return Array.from(this.cache.values())
      .filter((entry) => !this.isExpired(entry))
      .map((entry) => entry.value);
  }

  /**
   * 停止清理定时器
   */
  destroy(): void {
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
      this.cleanupTimer = null;
    }
    this.cache.clear();
  }

  /**
   * 检查条目是否过期
   */
  private isExpired(entry: CacheEntry<V>): boolean {
    if (this.options.ttl === 0) return false;

    const referenceTime = this.options.updateTtlOnAccess ? entry.lastAccessedAt : entry.createdAt;

    return Date.now() - referenceTime > this.options.ttl;
  }

  /**
   * 淘汰最近最少使用的条目
   * O(1) 实现：Map 保持插入顺序，get/set 时 re-insert 维护 LRU 顺序，
   * 因此第一个 key 就是最近最少使用的条目
   */
  private evictLRU(): void {
    const firstKey = this.cache.keys().next().value;
    if (firstKey !== undefined) {
      this.cache.delete(firstKey);
      this.evictions++;
      logger.debug(this.options.name, 'LRU entry evicted', {
        key: String(firstKey),
      });
    }
  }

  /**
   * 启动定期清理
   */
  private startCleanup(): void {
    this.cleanupTimer = setInterval(() => {
      this.cleanup();
    }, this.options.cleanupInterval);

    // 确保定时器不会阻止进程退出
    this.cleanupTimer.unref();
  }

  /**
   * 清理过期条目
   */
  private cleanup(): void {
    let cleaned = 0;

    for (const [key, entry] of this.cache.entries()) {
      if (this.isExpired(entry)) {
        this.cache.delete(key);
        this.expirations++;
        cleaned++;
      }
    }

    if (cleaned > 0) {
      logger.debug(this.options.name, 'Cleanup completed', {
        cleaned,
        remaining: this.cache.size,
      });
    }
  }
}

/**
 * 创建 SDK 缓存实例
 * 专门用于缓存 OpenCode CLI SDK 实例
 */
export function createSdkCache<V>(options?: Partial<CacheOptions>): LRUCache<string, V> {
  return new LRUCache<string, V>({
    name: 'SDK Cache',
    maxSize: 50, // SDK 实例相对占用资源较多，限制数量
    ttl: 60 * 60 * 1000, // 1 小时
    cleanupInterval: 10 * 60 * 1000, // 10 分钟清理一次
    updateTtlOnAccess: true,
    ...options,
  });
}
