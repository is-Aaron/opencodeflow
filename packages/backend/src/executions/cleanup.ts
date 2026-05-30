/**
 * 执行记录定时清理
 *
 * 定期扫描 registry，移除超过超时时间的执行记录。
 * 用于：1) 执行超时自动摘除 2)  zombie 记录清理（进程崩溃未 unregister）
 */

import { cleanupStaleJobs } from '../jobs/jobStore.js';
import logger from '../utils/logger.js';

import { cleanupStaleExecutions } from './registry.js';

const DEFAULT_MAX_AGE_MS = 30 * 60 * 1000; // 30 分钟
const DEFAULT_INTERVAL_MS = 60 * 1000; // 每 60 秒扫描一次
const MIN_INTERVAL_MS = 10 * 1000; // 扫描间隔最小 10 秒，避免过于频繁

let cleanupTimer: ReturnType<typeof setInterval> | null = null;

export interface CleanupOptions {
  /** 默认最大存活时间（毫秒），超时执行将被移除 */
  maxAgeMs?: number;
  /** 扫描间隔（毫秒） */
  intervalMs?: number;
}

/**
 * 启动定时清理任务
 */
export function startExecutionCleanup(options?: CleanupOptions): void {
  if (cleanupTimer) {
    logger.warn('Executions', 'Cleanup already running, ignoring start');
    return;
  }

  const maxAgeMs =
    options?.maxAgeMs != null && options.maxAgeMs >= 60_000 ? options.maxAgeMs : DEFAULT_MAX_AGE_MS;
  const intervalMs =
    options?.intervalMs != null && options.intervalMs >= MIN_INTERVAL_MS
      ? options.intervalMs
      : DEFAULT_INTERVAL_MS;

  cleanupTimer = setInterval(() => {
    try {
      const execRemoved = cleanupStaleExecutions(maxAgeMs);
      const jobRemoved = cleanupStaleJobs();
      if (execRemoved > 0 || jobRemoved > 0) {
        logger.info(
          'Executions',
          `Cleanup removed ${execRemoved} execution(s), ${jobRemoved} job(s)`
        );
      }
    } catch (err) {
      logger.error('Executions', 'Cleanup failed', err as Error);
    }
  }, intervalMs);

  logger.info('Executions', 'Cleanup scheduler started', {
    maxAgeMinutes: Math.round(maxAgeMs / 60000),
    intervalSeconds: Math.round(intervalMs / 1000),
  });
}

/**
 * 停止定时清理任务
 */
export function stopExecutionCleanup(): void {
  if (cleanupTimer) {
    clearInterval(cleanupTimer);
    cleanupTimer = null;
    logger.info('Executions', 'Cleanup scheduler stopped');
  }
}
