/**
 * 执行快照业务逻辑
 *
 * 供工作流执行模块在完成后调用，将执行结果持久化。
 * 写入失败仅打日志，不阻塞、不重试。
 */

import { getPool } from '../db/index.js';
import logger from '../utils/logger.js';

import * as db from './db.js';

import type { SaveSnapshotInput, SaveSnapshotParams } from './types.js';
import type { ExecutionResult } from '@workspace/shared/workflow';

/**
 * 保存执行快照（元数据 + payload）
 * 失败时打日志并返回，不抛出
 */
export function saveExecutionSnapshot(params: SaveSnapshotParams): void {
  const pool = getPool();
  if (!pool) {
    logger.warn('ExecutionSnapshots', 'MySQL not configured, skip saving snapshot', {
      executionId: params.executionId,
    });
    return;
  }

  const finishedAt = new Date().toISOString();
  const context = params.contextPreSerialized ?? serializeContextForSnapshot(params.result.context);

  const input: SaveSnapshotInput = {
    id: params.executionId,
    workflowId: params.workflowId,
    workflowName: params.workflowName,
    source: params.source ?? 'manual',
    success: params.result.success,
    totalDurationMs: params.result.totalDuration,
    executedNodes: params.result.executedNodes,
    failedNodes: params.result.failedNodes,
    skippedNodes: params.result.skippedNodes,
    startNodeId: params.startNodeId ?? null,
    startedAt: params.startedAt,
    finishedAt,
    context,
  };

  db.insert(pool, input).catch((err) => {
    logger.error('ExecutionSnapshots', 'Failed to save execution snapshot', err as Error, {
      executionId: params.executionId,
      workflowId: params.workflowId,
    });
  });
}

function serializeContextForSnapshot(ctx: ExecutionResult['context']): Record<string, unknown> {
  return {
    nodeResults: Object.fromEntries(ctx.nodeResults),
    loopStates: Object.fromEntries(ctx.loopStates),
    sessions: Object.fromEntries(ctx.sessions),
    variables: Object.fromEntries(ctx.variables),
  };
}
