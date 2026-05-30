/**
 * 安全存储服务
 * 提供多种存储策略（session/local/memory）
 *
 * 安全建议：
 * - 生产环境建议使用 'session' 模式
 * - 'local' 模式存在 XSS 攻击风险
 */

// =============================================================================
// 常量定义
// =============================================================================

export const STORAGE_KEYS = {
  STORAGE_MODE: 'opencode_storage_mode',
} as const;

export type StorageMode = 'local' | 'session' | 'memory';

// =============================================================================
// 内存存储（最安全，但刷新后丢失）
// =============================================================================

const memoryStore = new Map<string, string>();

// =============================================================================
// 安全存储类
// =============================================================================

class SecureStorage {
  private mode: StorageMode = 'session';

  constructor() {
    // 从 localStorage 读取用户偏好的存储模式
    const savedMode = localStorage.getItem(STORAGE_KEYS.STORAGE_MODE) as StorageMode;
    if (savedMode && ['local', 'session', 'memory'].includes(savedMode)) {
      this.mode = savedMode;
    }
  }

  /**
   * 设置存储模式
   */
  setMode(mode: StorageMode): void {
    this.mode = mode;
    localStorage.setItem(STORAGE_KEYS.STORAGE_MODE, mode);

    // 如果切换模式，迁移现有数据
    this.migrateData(mode);
  }

  /**
   * 获取当前存储模式
   */
  getMode(): StorageMode {
    return this.mode;
  }

  /**
   * 迁移数据到新的存储模式（预留，当前无迁移需求）
   */
  private migrateData(_newMode: StorageMode): void {
    // 预留：未来若有其他键需要迁移可在此处理
  }

  /**
   * 获取存储的值
   */
  get(key: string): string | null {
    switch (this.mode) {
      case 'memory':
        return memoryStore.get(key) || null;
      case 'session':
        return sessionStorage.getItem(key);
      case 'local':
      default:
        return localStorage.getItem(key);
    }
  }

  /**
   * 设置值
   */
  set(key: string, value: string): void {
    switch (this.mode) {
      case 'memory':
        memoryStore.set(key, value);
        break;
      case 'session':
        sessionStorage.setItem(key, value);
        break;
      case 'local':
      default:
        localStorage.setItem(key, value);
    }
  }

  /**
   * 删除值
   */
  remove(key: string): void {
    // 从所有存储位置删除，确保完全清除
    memoryStore.delete(key);
    sessionStorage.removeItem(key);
    localStorage.removeItem(key);
  }

  /**
   * 检查键是否存在
   */
  has(key: string): boolean {
    return this.get(key) !== null;
  }
}

// =============================================================================
// 导出单例实例
// =============================================================================

export const secureStorage = new SecureStorage();
