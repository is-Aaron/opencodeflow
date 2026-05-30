/**
 * 执行快照 API 控制器
 */

import { getPool } from '../db/index.js';
import { sendSuccess, sendNotFoundError, sendServiceUnavailableError } from '../utils/response.js';

import * as db from './db.js';

import type { Request, Response, NextFunction } from 'express';

/**
 * GET / 分页获取执行快照列表（仅元数据）
 */
export async function listHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const pool = getPool();
    if (!pool) {
      sendServiceUnavailableError(res, 'Database not configured');
      return;
    }
    const rawWfId = req.query.workflowId;
    const workflowId =
      typeof rawWfId === 'string'
        ? rawWfId.trim() || undefined
        : Array.isArray(rawWfId) && typeof rawWfId[0] === 'string'
          ? rawWfId[0].trim() || undefined
          : undefined;
    const limit = Math.min(100, Math.max(1, parseInt(String(req.query.limit), 10) || 20));
    const offset = Math.max(0, parseInt(String(req.query.offset), 10) || 0);
    const { items, total } = await db.list(pool, {
      workflowId: workflowId || undefined,
      limit,
      offset,
    });
    sendSuccess(res, { items, total });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /:id 获取执行快照详情（含 context）
 */
export async function getByIdHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const pool = getPool();
    if (!pool) {
      sendServiceUnavailableError(res, 'Database not configured');
      return;
    }
    const id = req.params.id?.trim();
    if (!id) {
      sendNotFoundError(res, 'Snapshot ID is required');
      return;
    }
    const snapshot = await db.findById(pool, id);
    if (!snapshot) {
      sendNotFoundError(res, `Snapshot ${id} not found`);
      return;
    }
    sendSuccess(res, snapshot);
  } catch (err) {
    next(err);
  }
}
