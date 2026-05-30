/**
 * @vitest-environment happy-dom
 */

/**
 * Settings Store 测试
 */

import { describe, it, expect } from 'vitest';

import { useSettingsStore } from '../stores/settingsStore';

describe('Settings Store', () => {
  describe('Theme Management', () => {
    it('should default to system theme', () => {
      const state = useSettingsStore.getState();
      expect(state.theme).toBe('system');
    });

    it('should change theme', () => {
      const { setTheme } = useSettingsStore.getState();

      setTheme('dark');

      expect(useSettingsStore.getState().theme).toBe('dark');
    });
  });

  describe('Language Management', () => {
    it('should default to Chinese (zh-CN)', () => {
      const state = useSettingsStore.getState();
      expect(state.language).toBe('zh-CN');
    });

    it('should change language', () => {
      const { setLanguage } = useSettingsStore.getState();

      setLanguage('en-US');

      expect(useSettingsStore.getState().language).toBe('en-US');
    });
  });
});
