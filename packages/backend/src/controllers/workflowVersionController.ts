/**
 * 工作流版本历史控制器
 *
 * 工作流版本：全量快照，每次保存需 comment。
 */

import { getPool } from '../db/index.js';
import * as workflowVersionsDb from '../db/workflowVersionsDb.js';
import logger from '../utils/logger.js';
import { sendSuccess, sendNotFoundError, sendValidationError } from '../utils/response.js';

import type { Workflow } from '@workspace/shared/workflow';
import type { Request, Response, NextFunction } from 'express';

function requirePool() {
  const pool = getPool();
  if (!pool) {
    throw new Error('MySQL not configured. Set DB_HOST and DB_PASSWORD env vars.');
  }
  return pool;
}

/**
 * POST /api/workflows/:id/versions
 * 创建版本（工作流保存时调用）
 * Body: { workflowId (由路径注入), snapshot, comment }
 */
export async function createVersion(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { workflowId, snapshot, comment } = req.body ?? {};

    if (!workflowId || typeof workflowId !== 'string' || !workflowId.trim()) {
      sendValidationError(res, 'workflowId is required');
      return;
    }
    if (!snapshot || typeof snapshot !== 'object') {
      sendValidationError(res, 'snapshot (workflow object) is required');
      return;
    }
    if (comment == null || String(comment).trim() === '') {
      sendValidationError(res, 'comment (version tag) is required and cannot be empty');
      return;
    }

    const pool = requirePool();
    const version = await workflowVersionsDb.createVersion(
      pool,
      workflowId.trim(),
      snapshot as Workflow,
      String(comment).trim().slice(0, 500)
    );

    sendSuccess(res, { version }, 201);
  } catch (err) {
    logger.error('WorkflowVersion', 'Failed to create version', err as Error);
    next(err);
  }
}

/**
 * GET /api/workflows/:id/versions
 * 列出某工作流的版本列表（workflowId 由路径参数注入）
 */
export async function listVersions(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const workflowId = (req.query.workflowId as string)?.trim();
    if (!workflowId) {
      sendValidationError(res, 'workflowId query is required');
      return;
    }

    const pool = requirePool();
    const versions = await workflowVersionsDb.listByWorkflowId(pool, workflowId);

    sendSuccess(res, { versions });
  } catch (err) {
    logger.error('WorkflowVersion', 'Failed to list versions', err as Error);
    next(err);
  }
}

/**
 * DELETE /api/workflows/:id/versions/:versionId
 * 删除某工作流的单个版本（需校验归属）
 */
export async function deleteVersion(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { workflowId, versionId } = req.params;
    if (!workflowId?.trim() || !versionId?.trim()) {
      sendValidationError(res, 'workflowId and versionId are required');
      return;
    }

    const pool = requirePool();
    const deleted = await workflowVersionsDb.deleteById(pool, versionId.trim(), workflowId.trim());

    if (deleted === 0) {
      sendNotFoundError(res, `Version ${versionId} not found`);
      return;
    }

    sendSuccess(res, { deleted });
  } catch (err) {
    logger.error('WorkflowVersion', 'Failed to delete version', err as Error);
    next(err);
  }
}
