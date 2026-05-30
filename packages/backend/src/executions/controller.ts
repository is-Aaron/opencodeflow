/**
 * 执行状态 API 控制器
 *
 * 提供正在执行的工作流列表（手动触发）
 * 执行快照由 executionSnapshots 模块提供
 */

import { sendSuccess } from '../utils/response.js';

import { getRunningExecutions } from './registry.js';

import type { Request, Response, NextFunction } from 'express';

/**
 * GET /api/executions/running
 * 返回当前正在执行的工作流列表
 */
export async function getRunningExecutionsHandler(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const executions = getRunningExecutions();
    sendSuccess(res, { executions, count: executions.length });
  } catch (err) {
    next(err);
  }
}
