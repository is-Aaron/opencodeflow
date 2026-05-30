/**
 * Backend Vitest 配置
 */

import { defineConfig } from 'vitest/config';
import { resolve } from 'path';

export default defineConfig({
  test: {
    // 测试环境
    environment: 'node',

    // 测试文件匹配
    include: ['src/**/*.{test,spec}.{ts,js}'],
    exclude: ['node_modules', 'dist', 'tests/regression.test.ts'],

    // 全局变量
    globals: true,

    // 覆盖率配置
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      reportsDirectory: './coverage',
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.d.ts', 'src/types/**', 'src/**/*.test.ts', 'src/**/*.spec.ts'],
    },

    // 设置别名
    alias: {
      '@': resolve(__dirname, './src'),
    },

    // 超时
    testTimeout: 30000,
    hookTimeout: 30000,

    // 隔离测试
    isolate: true,
  },

  resolve: {
    alias: {
      '@': resolve(__dirname, './src'),
    },
  },
});
