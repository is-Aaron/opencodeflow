/**
 * 执行注册表 - 内存中追踪正在执行的工作流
 *
 * 支持：
 * - 手动触发的工作流 (manual)
 * - 执行超时：超过 maxDurationMs 的记录会被定时清理
 */

import { generateId } from '@workspace/shared';

import logger from '../utils/logger.js';

import type { RunningExecution } from './types.js';

const executions = new Map<string, RunningExecution>();

/** 注册时的可选参数 */
export interface RegisterExecutionOptions {
  /** 单次执行超时（毫秒），超时后将被定时清理移除。不填则使用全局默认 */
  maxDurationMs?: number;
}

export function registerExecution(
  entry: Omit<RunningExecution, 'id' | 'startedAt'> & { id?: string },
  options?: RegisterExecutionOptions
): string {
  const id = entry.id ?? generateId('exec');
  const execution: RunningExecution & { maxDurationMs?: number } = {
    ...entry,
    id,
    startedAt: new Date().toISOString(),
  };
  if (options?.maxDurationMs != null) {
    (execution as RunningExecution & { maxDurationMs: number }).maxDurationMs =
      options.maxDurationMs;
  }
  executions.set(id, execution);
  return id;
}

export function unregisterExecution(id: string): void {
  executions.delete(id);
}

/**
 * 获取单个执行记录（用于快照保存时读取 startedAt 等）
 */
export function getExecution(id: string): RunningExecution | undefined {
  const exec = executions.get(id);
  if (!exec) return undefined;
  const { maxDurationMs: _omit, ...rest } = exec as RunningExecution & { maxDurationMs?: number };
  return rest;
}

export function updateExecution(
  id: string,
  updates: Partial<Pick<RunningExecution, 'currentNodeName'>>
): void {
  const existing = executions.get(id);
  if (existing) {
    Object.assign(existing, updates);
  }
}

export function getRunningExecutions(): RunningExecution[] {
  return Array.from(executions.values()).map((exec) => {
    const { maxDurationMs: _omit, ...rest } = exec as RunningExecution & {
      maxDurationMs?: number;
    };
    return rest;
  });
}

/**
 * 扫描并移除超时的执行记录
 * @param defaultMaxAgeMs 默认最大存活时间（毫秒），单条记录未设置 maxDurationMs 时使用
 * @returns 被移除的记录数量
 */
export function cleanupStaleExecutions(defaultMaxAgeMs: number = 30 * 60 * 1000): number {
  const now = Date.now();
  const toRemove: string[] = [];

  for (const [id, exec] of executions.entries()) {
    const startedAt = new Date(exec.startedAt).getTime();
    if (Number.isNaN(startedAt)) {
      toRemove.push(id);
      continue;
    }
    const ageMs = now - startedAt;
    const maxAgeMs =
      (exec as RunningExecution & { maxDurationMs?: number }).maxDurationMs ?? defaultMaxAgeMs;
    if (ageMs >= maxAgeMs) {
      toRemove.push(id);
      logger.info('Executions', 'Removed timed-out/stale execution', {
        id,
        workflowName: exec.workflowName,
        source: exec.source,
        ageMinutes: Math.round(ageMs / 60000),
      });
    }
  }

  for (const id of toRemove) {
    executions.delete(id);
  }
  return toRemove.length;
}
