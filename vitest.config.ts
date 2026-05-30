/**
 * Vitest 根配置文件
 * 工作空间级别的测试配置
 *
 * 覆盖率门槛:
 * - 当前目标: 60%
 * - 长期目标: 80%
 */

import { defineConfig } from 'vitest/config';

// 从环境变量读取覆盖率门槛，便于 CI 配置
const COVERAGE_THRESHOLD = {
  statements: parseInt(process.env.COVERAGE_THRESHOLD_STATEMENTS || '60', 10),
  branches: parseInt(process.env.COVERAGE_THRESHOLD_BRANCHES || '60', 10),
  functions: parseInt(process.env.COVERAGE_THRESHOLD_FUNCTIONS || '60', 10),
  lines: parseInt(process.env.COVERAGE_THRESHOLD_LINES || '60', 10),
};

export default defineConfig({
  test: {
    // 全局测试配置
    globals: true,

    // 并行测试（Vitest 4：pool 选项为顶层，见 migration guide）
    pool: 'threads',
    maxThreads: 4,
    minThreads: 1,

    // 覆盖率配置
    coverage: {
      provider: 'v8',
      reporter: ['text', 'text-summary', 'json', 'json-summary', 'html', 'lcov'],
      reportsDirectory: './coverage',
      exclude: [
        'node_modules/**',
        'dist/**',
        '**/types/**',
        '**/*.d.ts',
        '**/test/**',
        '**/__tests__/**',
        '**/__mocks__/**',
        '**/vitest.config.*',
        '**/vite.config.*',
        '**/examples/**',
        '**/scripts/**',
      ],
      thresholds: COVERAGE_THRESHOLD,
      // 生成覆盖率摘要
      include: ['src/**/*.{ts,tsx}'],
    },

    // 测试报告
    reporters: ['default', 'html', 'json'],
    outputFile: {
      json: './test-results.json',
    },

    // 超时配置
    testTimeout: 30000,
    hookTimeout: 30000,

    // 监视模式配置
    watch: false,

    // 隔离测试环境
    isolate: true,

    // 失败时的行为
    bail: 0, // 不提前退出，运行所有测试

    // 测试文件匹配
    include: ['**/src/**/*.{test,spec}.{ts,tsx}'],
    exclude: [
      '**/node_modules/**',
      '**/dist/**',
      '**/tests/regression.test.ts',
      // 避免匹配 workflow sandbox 等资源目录里嵌套的 packages/** 镜像（与 packages/ 下测试重复且缺依赖）
      '**/resources/**',
    ],
  },
});
