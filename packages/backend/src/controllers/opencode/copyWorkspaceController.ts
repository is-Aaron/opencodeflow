/**
 * 复制 workspace 控制器
 *
 * 用于合并时复制源 workspace 内容到目标路径。
 * 无需 API Key，与 browse/mkdir 一致。
 */

import logger from '../../utils/logger.js';
import { sendSuccess, sendValidationError } from '../../utils/response.js';
import {
  resolveSourceWorkspacePath,
  getTargetWorkspacePath,
  copyWorkspaceContents,
  resolveTargetWorkspace,
} from '../../utils/workspaceCopy.js';

import type { Request, Response, NextFunction } from 'express';

/**
 * POST /api/opencode/workspaces/copy
 * 将源工作流 workspace 复制到目标路径
 *
 * Body: { sourceWorkflow: { id }, targetWorkspace?, newWorkflowId }
 * - targetWorkspace 为空则使用 resources/workflows/{newWorkflowId}
 */
export async function copyWorkspace(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { sourceWorkflow, targetWorkspace, newWorkflowId } = req.body || {};

    if (!sourceWorkflow || typeof sourceWorkflow !== 'object' || !sourceWorkflow.id) {
      sendValidationError(res, 'Please provide sourceWorkflow with id');
      return;
    }
    if (!newWorkflowId || typeof newWorkflowId !== 'string') {
      sendValidationError(res, 'Please provide newWorkflowId');
      return;
    }

    const defaultPath = getTargetWorkspacePath(newWorkflowId);
    const defaultValue = `resources/workflows/${newWorkflowId}`;
    const { absPath: targetPath, workflowValue } = resolveTargetWorkspace(
      targetWorkspace,
      defaultPath,
      defaultValue
    );

    const sourcePath = resolveSourceWorkspacePath(sourceWorkflow);
    try {
      copyWorkspaceContents(sourcePath, targetPath);
    } catch (copyErr) {
      sendValidationError(
        res,
        `Failed to copy workspace: ${copyErr instanceof Error ? copyErr.message : String(copyErr)}`
      );
      return;
    }

    logger.info('CopyWorkspace', 'Workspace copied', {
      source: sourcePath,
      target: targetPath,
    });

    sendSuccess(res, { workspaceValue: workflowValue });
  } catch (err) {
    logger.error('CopyWorkspace', 'Failed to copy workspace', err as Error);
    next(err);
  }
}
