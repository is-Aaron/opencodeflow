/**
 * 设置状态管理 Store
 * 使用 Zustand 管理应用设置状态
 */

import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';

import { secureStorage, type StorageMode } from '../services/secureStorage';

// =============================================================================
// 类型定义
// =============================================================================

interface SettingsState {
  // 存储设置
  storageMode: StorageMode;

  // 应用设置
  theme: 'light' | 'dark' | 'system';
  language: 'zh-CN' | 'en-US';

  // UI 状态
  isSettingsLoaded: boolean;
}

interface SettingsActions {
  // 存储模式
  setStorageMode: (mode: StorageMode) => void;

  // 应用设置
  setTheme: (theme: 'light' | 'dark' | 'system') => void;
  setLanguage: (language: 'zh-CN' | 'en-US') => void;

  // 初始化
  initialize: () => void;
}

type SettingsStore = SettingsState & SettingsActions;

// =============================================================================
// Store 创建
// =============================================================================

export const useSettingsStore = create<SettingsStore>()(
  persist(
    (set) => ({
      // 初始状态
      storageMode: 'session',
      theme: 'system',
      language: 'zh-CN',
      isSettingsLoaded: false,

      // 存储模式
      setStorageMode: (mode: StorageMode) => {
        secureStorage.setMode(mode);
        set({ storageMode: mode });
      },

      // 应用设置
      setTheme: (theme) => set({ theme }),
      setLanguage: (language) => set({ language }),

      // 初始化 - 从存储加载偏好
      initialize: () => {
        const currentMode = secureStorage.getMode();
        set({ storageMode: currentMode, isSettingsLoaded: true });
      },
    }),
    {
      name: 'opencode-settings',
      storage: createJSONStorage(() => localStorage),
      // 只持久化非敏感设置
      partialize: (state) => ({
        theme: state.theme,
        language: state.language,
        storageMode: state.storageMode,
      }),
    }
  )
);

// =============================================================================
// 选择器 Hooks（优化性能）
// =============================================================================

export const useTheme = () => useSettingsStore((state) => state.theme);
export const useStorageMode = () => useSettingsStore((state) => state.storageMode);
