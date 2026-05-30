/**
 * Backend API 回归测试套件
 *
 * 测试 Express API 端点和业务逻辑
 *
 * 运行方式：
 *   pnpm test
 *   或
 *   pnpm run test:regression
 */

import * as http from 'http';
import { DEFAULT_MODEL } from '@workspace/shared';
import {
  recordSession,
  getSessionHistory,
  findSession,
  deleteSession,
  clearHistory,
  getHistoryStats,
} from '../src/utils/sessionHistory';

// ==========================================
// 测试工具函数
// ==========================================

interface TestResult {
  category: string;
  name: string;
  passed: boolean;
  error?: string;
  duration?: number;
}

const results: TestResult[] = [];
let currentCategory = '';

function setCategory(category: string) {
  currentCategory = category;
  console.log(`\n${'='.repeat(60)}`);
  console.log(`📦 ${category}`);
  console.log('='.repeat(60));
}

function test(name: string, fn: () => void | Promise<void>) {
  return async () => {
    const startTime = Date.now();
    try {
      await fn();
      const duration = Date.now() - startTime;
      results.push({ category: currentCategory, name, passed: true, duration });
      console.log(`  ✓ ${name} (${duration}ms)`);
    } catch (error: any) {
      const duration = Date.now() - startTime;
      results.push({
        category: currentCategory,
        name,
        passed: false,
        error: error.message,
        duration,
      });
      console.log(`  ✗ ${name} (${duration}ms)`);
      console.log(`    Error: ${error.message}`);
    }
  };
}

function assert(condition: boolean, message: string) {
  if (!condition) {
    throw new Error(`断言失败: ${message}`);
  }
}

function assertEquals<T>(actual: T, expected: T, message?: string) {
  if (actual !== expected) {
    throw new Error(message || `期望 ${expected}, 实际 ${actual}`);
  }
}

function assertNotNull<T>(value: T | null | undefined, message?: string) {
  if (value === null || value === undefined) {
    throw new Error(message || '值不应为 null 或 undefined');
  }
}

async function assertAsyncThrows(fn: () => Promise<void>, message?: string) {
  let threw = false;
  try {
    await fn();
  } catch {
    threw = true;
  }
  if (!threw) {
    throw new Error(message || '期望抛出异步异常但没有抛出');
  }
}

// ==========================================
// 测试套件
// ==========================================

async function runRegressionTests() {
  console.log('╔═══════════════════════════════════════════════════════════╗');
  console.log('║           Backend API 回归测试套件 v1.0.0              ║');
  console.log('╚═══════════════════════════════════════════════════════════╝');

  // ==========================================
  // 1. Session History 测试
  // ==========================================
  setCategory('1. Session History 管理');

  // 清空历史记录以确保测试干净
  await clearHistory();

  await test('2.1 recordSession 函数存在', () => {
    assert(typeof recordSession === 'function', '函数不存在');
  })();

  await test('2.2 getSessionHistory 函数存在', () => {
    assert(typeof getSessionHistory === 'function', '函数不存在');
  })();

  await test('2.3 findSession 函数存在', () => {
    assert(typeof findSession === 'function', '函数不存在');
  })();

  await test('2.4 deleteSession 函数存在', () => {
    assert(typeof deleteSession === 'function', '函数不存在');
  })();

  await test('2.5 clearHistory 函数存在', () => {
    assert(typeof clearHistory === 'function', '函数不存在');
  })();

  await test('2.6 getHistoryStats 函数存在', () => {
    assert(typeof getHistoryStats === 'function', '函数不存在');
  })();

  await test('2.7 记录新会话', async () => {
    const sessionId = 'test-session-001';
    const prompt = '测试提示词';
    const model = DEFAULT_MODEL;

    await recordSession(sessionId, prompt, model);
    const sessions = await getSessionHistory(10);

    const found = sessions.some((s) => s.sessionId === sessionId);
    assert(found, '会话记录失败');
  })();

  await test('2.8 获取会话历史', async () => {
    const sessions = await getSessionHistory(10);
    assert(Array.isArray(sessions), '返回值应为数组');
  })();

  await test('2.9 查找特定会话', async () => {
    const sessionId = 'test-session-001';
    const session = await findSession(sessionId);
    assertNotNull(session, '应该找到会话');
    assertEquals(session?.sessionId, sessionId, '会话 ID 不匹配');
  })();

  await test('2.10 获取历史统计', async () => {
    const stats = await getHistoryStats();
    assert(typeof stats === 'object', '统计信息应为对象');
    assert('total' in stats, '统计信息应包含 total');
    assert(stats.total >= 1, '应该至少有 1 条记录');
  })();

  await test('2.11 删除会话', async () => {
    const sessionId = 'test-session-001';
    const deleted = await deleteSession(sessionId);
    assert(deleted, '删除应成功');

    const session = await findSession(sessionId);
    assertEquals(session, undefined, '会话应该被删除');
  })();

  await test('2.12 清空历史记录', async () => {
    // 先添加一个会话
    await recordSession('temp-session', 'test', DEFAULT_MODEL);

    // 清空
    await clearHistory();

    // 验证
    const sessions = await getSessionHistory(10);
    assertEquals(sessions.length, 0, '历史记录应为空');
  })();

  // ==========================================
  // 3. Session History 边界情况测试
  // ==========================================
  setCategory('3. Session History 边界情况');

  await test('3.1 查找不存在的会话', async () => {
    const session = await findSession('non-existent-session-id');
    assertEquals(session, undefined, '不存在的会话应返回 undefined');
  })();

  await test('3.2 删除不存在的会话', async () => {
    const deleted = await deleteSession('non-existent-session-id');
    assertEquals(deleted, false, '删除不存在的会话应返回 false');
  })();

  await test('3.3 获取空历史记录', async () => {
    await clearHistory();
    const sessions = await getSessionHistory(10);
    assertEquals(sessions.length, 0, '空历史记录应返回空数组');
  })();

  await test('3.4 批量添加会话', async () => {
    for (let i = 0; i < 5; i++) {
      await recordSession(`batch-session-${i}`, `prompt ${i}`, DEFAULT_MODEL);
    }

    const sessions = await getSessionHistory(10);
    assert(sessions.length >= 5, '应该有至少 5 条记录');
  })();

  await test('3.5 限制返回数量', async () => {
    const sessions = await getSessionHistory(3);
    assert(sessions.length <= 3, '返回的会话数应不超过限制');
  })();

  await test('3.6 重复会话 ID 处理', async () => {
    const sessionId = 'duplicate-session';
    await recordSession(sessionId, 'first', DEFAULT_MODEL);
    await recordSession(sessionId, 'second', DEFAULT_MODEL);

    const session = await findSession(sessionId);
    assertNotNull(session, '会话应存在');
    // 验证是否被更新（根据实现而定）
  })();

  // ==========================================
  // 4. API 端点接口测试（模拟请求）
  // ==========================================
  setCategory('4. API 路由和控制器');

  await test('4.1 验证控制器函数导出', async () => {
    // 动态导入各个控制器模块
    const opencodeController = await import('../src/controllers/opencode/index.js');
    const sessionController = await import('../src/controllers/session/index.js');
    const statsController = await import('../src/controllers/stats/index.js');

    assert(typeof opencodeController.verifyApiKey === 'function', 'verifyApiKey 应导出');
    assert(typeof opencodeController.executeCommand === 'function', 'executeCommand 应导出');
    assert(typeof statsController.getUsageStats === 'function', 'getUsageStats 应导出');
    assert(typeof sessionController.getSessions === 'function', 'getSessions 应导出');
    assert(typeof sessionController.getSessionStats === 'function', 'getSessionStats 应导出');
    assert(typeof sessionController.getSessionDetail === 'function', 'getSessionDetail 应导出');
    assert(
      typeof sessionController.deleteSessionRecord === 'function',
      'deleteSessionRecord 应导出'
    );
    assert(typeof sessionController.clearAllSessions === 'function', 'clearAllSessions 应导出');
  })();

  await test('4.2 验证路由定义', async () => {
    const routes = await import('../src/routes/opencode.js');
    assertNotNull(routes.default, '路由应该导出 Router 实例');
  })();

  await test('4.3 验证中间件导出', async () => {
    const middleware = await import('../src/middlewares/errorHandler.js');
    assert(typeof middleware.errorHandler === 'function', 'errorHandler 应导出');
  })();

  // ==========================================
  // 5. 数据持久化测试
  // ==========================================
  setCategory('5. 数据持久化');

  await test('5.1 会话数据结构完整性', async () => {
    const sessionId = 'data-test-001';
    const prompt = '测试数据结构';
    const model = DEFAULT_MODEL;

    await recordSession(sessionId, prompt, model);
    const session = await findSession(sessionId);

    assertNotNull(session, '会话应存在');
    assertEquals(session?.sessionId, sessionId, 'sessionId 不匹配');
    assertEquals(session?.prompt, prompt, 'prompt 不匹配');
    assertEquals(session?.model, model, 'model 不匹配');
    assertNotNull(session?.createdAt, 'createdAt 应存在');
    assertNotNull(session?.lastUsedAt, 'lastUsedAt 应存在');
  })();

  await test('5.2 会话按时间排序', async () => {
    await clearHistory();

    // 添加多个会话
    for (let i = 0; i < 3; i++) {
      await recordSession(`time-test-${i}`, `prompt ${i}`, DEFAULT_MODEL);
      // 短暂延迟确保时间戳不同
      await new Promise((resolve) => setTimeout(resolve, 10));
    }

    const sessions = await getSessionHistory(10);
    assert(sessions.length >= 3, '应该有至少 3 条记录');

    // 验证是否按时间降序排列（最新的在前）
    for (let i = 0; i < sessions.length - 1; i++) {
      const current = new Date(sessions[i].lastUsedAt).getTime();
      const next = new Date(sessions[i + 1].lastUsedAt).getTime();
      assert(current >= next, '会话应按时间降序排列');
    }
  })();

  // ==========================================
  // 6. 性能基准测试
  // ==========================================
  setCategory('6. 性能基准');

  await test('6.1 批量记录会话性能', async () => {
    await clearHistory();

    const start = Date.now();
    for (let i = 0; i < 100; i++) {
      await recordSession(`perf-test-${i}`, `prompt ${i}`, DEFAULT_MODEL);
    }
    const elapsed = Date.now() - start;

    assert(elapsed < 5000, `批量记录过慢: ${elapsed}ms (期望 < 5000ms)`);
    console.log(`    性能: 100 条记录耗时 ${elapsed}ms`);
  })();

  await test('6.2 批量查询性能', async () => {
    const start = Date.now();
    for (let i = 0; i < 50; i++) {
      await getSessionHistory(20);
    }
    const elapsed = Date.now() - start;

    assert(elapsed < 2000, `批量查询过慢: ${elapsed}ms (期望 < 2000ms)`);
    console.log(`    性能: 50 次查询耗时 ${elapsed}ms`);
  })();

  await test('6.3 统计查询性能', async () => {
    const start = Date.now();
    for (let i = 0; i < 100; i++) {
      await getHistoryStats();
    }
    const elapsed = Date.now() - start;

    assert(elapsed < 1000, `统计查询过慢: ${elapsed}ms (期望 < 1000ms)`);
    console.log(`    性能: 100 次统计查询耗时 ${elapsed}ms`);
  })();

  // ==========================================
  // 7. Logger 测试
  // ==========================================
  setCategory('7. Logger 工具');

  await test('7.1 Logger 模块存在', async () => {
    const logger = await import('../src/utils/logger.js');
    assertNotNull(logger.default, 'logger 应导出');
  })();

  await test('7.2 Logger 方法存在', async () => {
    const loggerModule = await import('../src/utils/logger.js');
    const logger = loggerModule.default;

    assert(typeof logger.info === 'function', 'info 方法应存在');
    assert(typeof logger.error === 'function', 'error 方法应存在');
    assert(typeof logger.warn === 'function', 'warn 方法应存在');
  })();

  // 测试完成，清理数据
  await clearHistory();

  printSummary();
}

// ==========================================
// 结果汇总
// ==========================================

function printSummary() {
  console.log('\n' + '═'.repeat(60));
  console.log('📊 测试结果汇总');
  console.log('═'.repeat(60));

  const passed = results.filter((r) => r.passed);
  const failed = results.filter((r) => !r.passed);
  const total = results.length;
  const passRate = ((passed.length / total) * 100).toFixed(1);

  console.log(`\n总测试数: ${total}`);
  console.log(`✓ 通过: ${passed.length}`);
  console.log(`✗ 失败: ${failed.length}`);
  console.log(`通过率: ${passRate}%`);

  // 按分类统计
  const categories = [...new Set(results.map((r) => r.category))];
  console.log('\n分类统计:');
  categories.forEach((category) => {
    const categoryResults = results.filter((r) => r.category === category);
    const categoryPassed = categoryResults.filter((r) => r.passed).length;
    console.log(`  ${category}: ${categoryPassed}/${categoryResults.length}`);
  });

  // 性能统计
  const totalDuration = results.reduce((sum, r) => sum + (r.duration || 0), 0);
  console.log(`\n总耗时: ${totalDuration}ms`);

  // 失败详情
  if (failed.length > 0) {
    console.log('\n' + '═'.repeat(60));
    console.log('❌ 失败的测试:');
    console.log('═'.repeat(60));
    failed.forEach((r) => {
      console.log(`\n  ${r.category}`);
      console.log(`  测试: ${r.name}`);
      console.log(`  错误: ${r.error}`);
    });
  }

  console.log('\n' + '═'.repeat(60));

  // 退出码
  if (failed.length > 0) {
    console.log('❌ 回归测试失败');
    process.exit(1);
  } else {
    console.log('✅ 回归测试通过');
    process.exit(0);
  }
}

// ==========================================
// 运行测试
// ==========================================

runRegressionTests().catch((error) => {
  console.error('\n❌ 测试执行过程中发生严重错误:');
  console.error(error);
  process.exit(1);
});
