/**
 * Frontend Vitest 配置
 * 用于 React 组件测试
 */

import { resolve } from 'path';

import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Type cast required: @vitejs/plugin-react targets vite 5.x but vitest 4.x
  // bundles vite 7.x internally, causing a Plugin type mismatch.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  plugins: [react() as any],

  test: {
    // 测试环境 - 使用 happy-dom 以获得更快的速度
    environment: 'happy-dom',

    // 测试文件匹配
    include: ['src/**/*.{test,spec}.{ts,tsx,js,jsx}'],
    exclude: ['node_modules', 'dist', 'tests/regression.test.ts'],

    // 全局变量
    globals: true,

    // 设置文件
    setupFiles: ['./src/__tests__/setup.ts'],

    // 覆盖率配置
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      reportsDirectory: './coverage',
      include: ['src/**/*.{ts,tsx}'],
      exclude: [
        'src/**/*.d.ts',
        'src/types/**',
        'src/**/*.test.{ts,tsx}',
        'src/**/*.spec.{ts,tsx}',
        'src/__tests__/**',
        'src/main.tsx',
        'src/vite-env.d.ts',
      ],
    },

    // 设置别名
    alias: {
      '@': resolve(__dirname, './src'),
    },

    // 超时
    testTimeout: 10000,
    hookTimeout: 10000,

    // CSS 处理
    css: true,
  },

  resolve: {
    alias: {
      '@': resolve(__dirname, './src'),
    },
  },
});
