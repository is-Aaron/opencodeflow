/**
 * 工作流 CRUD 控制器
 *
 * 提供工作流列表、详情、发布、更新、恢复、删除、执行接口。
 */

import { generateId } from '@workspace/shared';
import {
  isSchedulableWorkflow,
  type Workflow,
  type ExecutionContext,
} from '@workspace/shared/workflow';

import { env } from '../../config/env.js';
import { registerExecution, unregisterExecution, getExecution } from '../../executions/index.js';
import { saveExecutionSnapshot } from '../../executionSnapshots/index.js';
import {
  buildContextFromResult,
  writeContextMd,
  writeResponseError,
  readResponse,
  readResponseError,
} from '../../jobs/jobOutput.js';
import {
  createJob,
  setJobRunning,
  setJobCompleted,
  setJobFailed,
  getJob,
  removeJob,
} from '../../jobs/jobStore.js';
import { runOpenCodeResponse } from '../../jobs/runOpenCodeResponse.js';
import logger from '../../utils/logger.js';
import { sendSuccess, sendNotFoundError, sendValidationError } from '../../utils/response.js';
import * as workflowStorage from '../../utils/workflowStorage.js';
import { runWorkflow } from '../../workflow/workflowRunner.js';

import type { Request, Response, NextFunction } from 'express';

function getBackendApiKey(): string | null {
  return process.env.MINIMAX_API_KEY ?? null;
}

function serializeContext(ctx: ExecutionContext): Record<string, unknown> {
  return {
    nodeResults: Object.fromEntries(ctx.nodeResults),
    loopStates: Object.fromEntries(ctx.loopStates),
    sessions: Object.fromEntries(ctx.sessions),
    variables: Object.fromEntries(ctx.variables),
  };
}

type WorkspaceMode = 'copy' | 'fresh';

export async function listWorkflows(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const workflows = await workflowStorage.findAll();
    const list = workflows.map((w) => ({
      id: w.id,
      name: w.workflow.name,
      description: w.workflow.description,
      nodeCount: w.workflow.nodes.length,
      publishedAt: w.publishedAt,
      updatedAt: w.updatedAt,
    }));

    res.set('Cache-Control', 'no-store');
    sendSuccess(res, { workflows: list, count: list.length });
  } catch (err) {
    logger.error('Workflow', 'Failed to list workflows', err as Error);
    next(err);
  }
}

export async function getWorkflow(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;

    if (!id) {
      sendValidationError(res, 'Workflow ID is required');
      return;
    }

    const w = await workflowStorage.findById(id);

    if (!w) {
      sendNotFoundError(res, `Workflow ${id} not found`);
      return;
    }

    res.set('Cache-Control', 'no-store');
    sendSuccess(res, { workflow: w });
  } catch (err) {
    logger.error('Workflow', 'Failed to get workflow', err as Error);
    next(err);
  }
}

export async function publishWorkflow(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const workflow = req.body?.workflow as Workflow | undefined;
    const workspaceMode: WorkspaceMode = req.body?.workspaceMode === 'fresh' ? 'fresh' : 'copy';
    const targetWorkspace = req.body?.targetWorkspace as string | undefined;

    if (!workflow) {
      sendValidationError(res, 'Please provide workflow data (workflow field)');
      return;
    }

    let w;
    try {
      w = workflowStorage.createStoredWorkflow(workflow, { copyWorkspace: true });
    } catch (err) {
      sendValidationError(
        res,
        'Invalid workflow data format',
        err instanceof Error ? err.message : undefined
      );
      return;
    }

    if (workspaceMode === 'copy') {
      try {
        const {
          resolveSourceWorkspacePath,
          getTargetWorkspacePath,
          copyWorkspaceContents,
          resolveTargetWorkspace,
        } = await import('../../utils/workspaceCopy.js');
        const sourcePath = resolveSourceWorkspacePath(workflow);
        const defaultPath = getTargetWorkspacePath(w.id);
        const defaultValue = `resources/workflows/${w.id}`;
        const { absPath: targetPath } = resolveTargetWorkspace(
          targetWorkspace,
          defaultPath,
          defaultValue
        );
        copyWorkspaceContents(sourcePath, targetPath);
        logger.info('Workflow', `Copied workspace to ${w.id}`, {
          source: sourcePath,
          target: targetPath,
        });
      } catch (err) {
        sendValidationError(
          res,
          `Failed to copy workspace: ${err instanceof Error ? err.message : String(err)}`
        );
        return;
      }
    } else {
      try {
        const { initializeWorkspaceFromImageForWorkflow } =
          await import('../../utils/workspaceInit.js');
        await initializeWorkspaceFromImageForWorkflow(w.id, workflow);
        logger.info('Workflow', `Initialized workspace from image for ${w.id}`);
      } catch (err) {
        sendValidationError(
          res,
          `Failed to initialize workspace from image: ${err instanceof Error ? err.message : String(err)}`
        );
        return;
      }
    }

    await workflowStorage.save(w);

    const versionComment = (req.body?.versionComment as string)?.trim() || 'Initial publish';
    await workflowStorage.createWorkflowVersion(w.id, w.workflow, versionComment);

    logger.info('Workflow', `Published workflow: ${w.id}`, {
      name: workflow.name,
      workspaceMode,
    });

    sendSuccess(res, { workflow: w }, 201);
  } catch (err) {
    logger.error('Workflow', 'Failed to publish workflow', err as Error);
    next(err);
  }
}

export async function updateWorkflow(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { id } = req.params;

    if (!id) {
      sendValidationError(res, 'Workflow ID is required');
      return;
    }

    const workflow = req.body?.workflow as Workflow | undefined;
    const versionComment = req.body?.versionComment as string | undefined;

    if (!workflow) {
      sendValidationError(res, 'Please provide workflow data (workflow field)');
      return;
    }
    if (versionComment == null || String(versionComment).trim() === '') {
      sendValidationError(res, 'versionComment (version tag) is required and cannot be empty');
      return;
    }

    const result = await workflowStorage.withLock(id, async () => {
      const existing = await workflowStorage.findById(id);

      if (!existing) {
        return { error: 'not_found' as const };
      }

      let updated;
      try {
        updated = workflowStorage.updateStoredWorkflow(existing, workflow);
      } catch (err) {
        return {
          error: 'validation' as const,
          message: err instanceof Error ? err.message : undefined,
        };
      }

      await workflowStorage.save(updated);
      await workflowStorage.createWorkflowVersion(id, updated.workflow, versionComment.trim());
      return { data: updated };
    });

    if (result.error === 'not_found') {
      sendNotFoundError(res, `Workflow ${id} not found`);
      return;
    }
    if (result.error === 'validation') {
      sendValidationError(res, 'Invalid workflow data format', result.message);
      return;
    }

    logger.info('Workflow', `Updated workflow: ${id}`, {
      name: workflow.name,
    });

    sendSuccess(res, { workflow: result.data });
  } catch (err) {
    logger.error('Workflow', 'Failed to update workflow', err as Error);
    next(err);
  }
}

export async function restoreWorkflow(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { id } = req.params;

    if (!id) {
      sendValidationError(res, 'Workflow ID is required');
      return;
    }

    const versionId = req.body?.versionId as string | undefined;
    const commentForCurrent = req.body?.commentForCurrent as string | undefined;
    const commentForRestored = req.body?.commentForRestored as string | undefined;

    if (!versionId || typeof versionId !== 'string' || !versionId.trim()) {
      sendValidationError(res, 'versionId is required');
      return;
    }
    if (commentForCurrent == null || String(commentForCurrent).trim() === '') {
      sendValidationError(res, 'commentForCurrent is required and cannot be empty');
      return;
    }
    if (commentForRestored == null || String(commentForRestored).trim() === '') {
      sendValidationError(res, 'commentForRestored is required and cannot be empty');
      return;
    }

    const result = await workflowStorage.restoreWorkflow(id, {
      versionId: versionId.trim(),
      commentForCurrent: String(commentForCurrent).trim().slice(0, 500),
      commentForRestored: String(commentForRestored).trim().slice(0, 500),
    });

    if ('error' in result) {
      sendNotFoundError(res, result.message ?? 'Workflow or version not found');
      return;
    }

    sendSuccess(res, { workflow: result.data });
  } catch (err) {
    logger.error('Workflow', 'Failed to restore workflow', err as Error);
    next(err);
  }
}

export async function deleteWorkflow(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { id } = req.params;

    if (!id) {
      sendValidationError(res, 'Workflow ID is required');
      return;
    }

    const deleted = await workflowStorage.withLock(id, () => workflowStorage.remove(id));

    if (!deleted) {
      sendNotFoundError(res, `Workflow ${id} not found`);
      return;
    }

    logger.info('Workflow', `Deleted workflow: ${id}`);

    sendSuccess(res, { message: `Workflow ${id} deleted` });
  } catch (err) {
    logger.error('Workflow', 'Failed to delete workflow', err as Error);
    next(err);
  }
}

export async function runWorkflowByIdAsyncHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  let didStartRun = false;
  let jobId: string | undefined;

  try {
    const { id } = req.params;
    const startNodeId = req.body?.startNodeId as string | undefined;
    const userMessage =
      typeof req.body?.userMessage === 'string' && req.body.userMessage.trim()
        ? req.body.userMessage.trim()
        : undefined;

    if (!id?.trim()) {
      sendValidationError(res, 'Workflow ID is required');
      return;
    }

    const apiKey = getBackendApiKey();
    if (!apiKey) {
      sendValidationError(res, 'MINIMAX_API_KEY not configured in backend .env');
      return;
    }

    const w = await workflowStorage.findById(id.trim());
    if (!w) {
      sendNotFoundError(res, `Workflow ${id} not found`);
      return;
    }

    const workflow = w.workflow;
    const schedulableCheck = isSchedulableWorkflow(workflow);
    if (!schedulableCheck.ok) {
      sendValidationError(res, schedulableCheck.reason ?? 'Workflow does not support execution');
      return;
    }

    jobId = generateId('job');
    const jobIdForRun = jobId;
    createJob(jobIdForRun, w.id, workflow.name ?? 'Unnamed workflow', 'queued');

    const manualMaxAgeMin = Math.max(1, env.execution.manualMaxAgeMinutes);
    const execId = registerExecution(
      { source: 'manual', workflowName: workflow.name || 'Unnamed workflow' },
      { maxDurationMs: manualMaxAgeMin * 60 * 1000 }
    );

    const resolvedStartNodeId =
      typeof startNodeId === 'string' && startNodeId.trim() ? startNodeId.trim() : undefined;

    setJobRunning(jobIdForRun);
    const exec = getExecution(execId);
    runWorkflow(workflow, apiKey, resolvedStartNodeId, w.id, { userMessage })
      .then(async (result) => {
        saveExecutionSnapshot({
          executionId: execId,
          workflowId: w.id,
          workflowName: workflow.name || 'Unnamed workflow',
          source: 'manual',
          startNodeId: resolvedStartNodeId ?? null,
          startedAt: exec?.startedAt ?? new Date().toISOString(),
          result,
        });

        const context = buildContextFromResult(
          workflow.name ?? 'Unnamed workflow',
          result,
          userMessage
        );
        writeContextMd(w.id, jobIdForRun, context);

        try {
          await runOpenCodeResponse(workflow, w.id, jobIdForRun, apiKey, { userMessage });
        } catch (responseErr) {
          const msg = responseErr instanceof Error ? responseErr.message : String(responseErr);
          writeResponseError(w.id, jobIdForRun, msg);
          logger.warn('Workflow', 'OpenCode response failed, wrote response-error.txt', {
            jobId: jobIdForRun,
            error: msg,
          });
        }

        setJobCompleted(jobIdForRun, result);
        logger.info('Workflow', `Async job ${jobIdForRun} completed`, {
          success: result.success,
          workflowId: w.id,
        });
      })
      .catch((err) => {
        const message = err instanceof Error ? err.message : String(err);
        setJobFailed(jobIdForRun, message);
        logger.error('Workflow', `Async job ${jobIdForRun} failed`, err as Error);
      })
      .finally(() => {
        unregisterExecution(execId);
      });
    didStartRun = true;

    sendSuccess(res, { jobId, status: 'queued' }, 202);
  } catch (err) {
    if (!didStartRun && jobId) removeJob(jobId);
    logger.error('Workflow', 'Run workflow async failed', err as Error);
    next(err);
  }
}

export async function getJobStatusHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { jobId } = req.params;

    if (!jobId?.trim()) {
      sendValidationError(res, 'jobId is required');
      return;
    }

    const job = getJob(jobId.trim());
    if (!job) {
      sendNotFoundError(res, `Job ${jobId} not found`);
      return;
    }

    const payload: Record<string, unknown> = {
      jobId: job.jobId,
      workflowId: job.workflowId,
      status: job.status,
      workflowName: job.workflowName,
      createdAt: job.createdAt,
    };
    if (job.completedAt) payload.completedAt = job.completedAt;
    if (job.status === 'completed' && job.result) {
      payload.success = job.result.success;
      payload.executedNodes = job.result.executedNodes;
      payload.failedNodes = job.result.failedNodes;
      payload.skippedNodes = job.result.skippedNodes;
      payload.totalDuration = job.result.totalDuration;
      payload.context = serializeContext(job.result.context);

      const responseErrText = readResponseError(job.workflowId, job.jobId);
      if (responseErrText) {
        payload.response = null;
        payload.responseError = responseErrText;
      } else {
        payload.response = readResponse(job.workflowId, job.jobId) ?? null;
      }
    }
    if (job.status === 'failed' && job.error) payload.error = job.error;

    sendSuccess(res, payload);
  } catch (err) {
    logger.error('Workflow', 'Get job status failed', err as Error);
    next(err);
  }
}
