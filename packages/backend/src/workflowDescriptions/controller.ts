/**
 * 工作流描述列表 — HTTP 控制器
 */

import { getPool } from '../db/index.js';
import logger from '../utils/logger.js';
import { sendSuccess, sendServiceUnavailableError } from '../utils/response.js';

import * as repository from './repository.js';

import type { Request, Response, NextFunction } from 'express';

export async function listWorkflowDescriptions(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const pool = getPool();
    if (!pool) {
      sendServiceUnavailableError(
        res,
        'MySQL not configured. Set DB_HOST and DB_PASSWORD env vars.'
      );
      return;
    }

    const workflowDescriptions = await repository.listAll(pool);
    res.set('Cache-Control', 'no-store');
    sendSuccess(res, { workflowDescriptions, count: workflowDescriptions.length });
  } catch (err) {
    logger.error('WorkflowDescriptions', 'Failed to list workflow descriptions', err as Error);
    next(err);
  }
}
