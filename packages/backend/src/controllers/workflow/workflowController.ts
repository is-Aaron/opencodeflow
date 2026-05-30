/**
 * 工作流运行 API 控制器
 *
 * 供 Workflow Editor 调用，在服务端执行完整工作流（condition、loop、opencodeCli）
 */

import {
  WorkflowSchema,
  isSchedulableWorkflow,
  type Workflow,
  type ExecutionContext,
} from '@workspace/shared/workflow';

import { env } from '../../config/env.js';
import {
  registerExecution,
  unregisterExecution,
  updateExecution,
  getExecution,
} from '../../executions/index.js';
import { saveExecutionSnapshot } from '../../executionSnapshots/index.js';
import { resolveExecutorImageRef } from '../../executorImages/index.js';
import logger from '../../utils/logger.js';
import { sendSuccess, sendValidationError, sendNotFoundError } from '../../utils/response.js';
import {
  ensureWorkflowWorkspaceExists,
  ensureExecutionContainerDirs,
} from '../../utils/workflowWorkspace.js';
import {
  resolveSourceWorkspacePath,
  getTargetWorkspacePath,
  copyWorkspaceContents,
} from '../../utils/workspaceCopy.js';
import { initializeWorkspaceFromImageForWorkflow } from '../../utils/workspaceInit.js';
import { isWorkflowNodeError } from '../../workflow/errors.js';
import { getExecutionSession } from '../../workflow/executionSessionStore.js';
import {
  reinitializeWorkspace,
  evictExecutorContainer,
  getOrCreateExecutorContainer,
} from '../../workflow/index.js';
import {
  runWorkflowStream,
  type WorkflowStreamEvent,
  type ResumeState,
} from '../../workflow/workflowRunner.js';

import type { Request, Response, NextFunction } from 'express';

/** 使用 backend .env 中的 MINIMAX_API_KEY */
function getBackendApiKey(): string | null {
  return process.env.MINIMAX_API_KEY ?? null;
}

/**
 * POST /api/workflows/execute/stream
 * 流式执行工作流，返回 NDJSON 流（每行一个 JSON 事件）
 * 事件类型：execution_start, node_start, node_output, node_complete, workflow_complete, workflow_paused, workflow_cancelled, error
 */
export async function runWorkflowStreamHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { workflow, startNodeId, workflowIdForContainer, executionContainerId, workspaceId } =
      req.body || {};
    const apiKey = getBackendApiKey();
    if (!apiKey) {
      sendValidationError(res, 'MINIMAX_API_KEY not configured in backend .env');
      return;
    }

    if (!workflow || typeof workflow !== 'object') {
      sendValidationError(res, 'Please provide workflow data (workflow field)');
      return;
    }

    const parseResult = WorkflowSchema.safeParse(workflow);
    if (!parseResult.success) {
      const issues = parseResult.error.issues
        .slice(0, 3)
        .map((i) => `${String(i.path.join('.'))}: ${i.message}`)
        .join('; ');
      sendValidationError(res, `Invalid workflow format: ${issues}`);
      return;
    }

    const workflowData = parseResult.data as Workflow;

    const schedulableCheck = isSchedulableWorkflow(workflowData);
    if (!schedulableCheck.ok) {
      sendValidationError(res, schedulableCheck.reason ?? 'Workflow does not support execution');
      return;
    }

    res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
    res.setHeader('Transfer-Encoding', 'chunked');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-No-Compression', '1');

    if (res.socket) {
      res.socket.setNoDelay(true);
    }

    res.flushHeaders?.();

    const manualMaxAgeMin = Math.max(1, env.execution.manualMaxAgeMinutes);
    const execId = registerExecution(
      {
        source: 'manual',
        workflowName: workflowData.name || 'Unnamed workflow',
      },
      { maxDurationMs: manualMaxAgeMin * 60 * 1000 }
    );

    const startNodeIdResolved =
      typeof startNodeId === 'string' && startNodeId.trim() ? startNodeId.trim() : undefined;
    const workflowIdForContainerResolved =
      typeof workflowIdForContainer === 'string' && workflowIdForContainer.trim()
        ? workflowIdForContainer.trim()
        : undefined;

    const cleanup = () => unregisterExecution(execId);
    const exec = getExecution(execId);

    const writeEvent = (event: WorkflowStreamEvent) => {
      if (event.type === 'node_start') {
        updateExecution(execId, { currentNodeName: event.nodeName ?? event.nodeId });
      }
      if (event.type === 'workflow_complete' || event.type === 'workflow_cancelled') {
        // 子工作流 / 选中节点执行时 workflow.id 为临时 sub-workflow-*，必须用 workflowIdForContainer（画布已发布 ID）才能被历史快照拉取布局。
        saveExecutionSnapshot({
          executionId: execId,
          workflowId: workflowIdForContainerResolved ?? workflowData.id ?? null,
          workflowName: workflowData.name || 'Unnamed workflow',
          source: 'manual',
          startNodeId: startNodeIdResolved ?? null,
          startedAt: exec?.startedAt ?? new Date().toISOString(),
          result: {
            success: event.type === 'workflow_complete' ? event.success : false,
            executedNodes: event.executedNodes,
            failedNodes: event.failedNodes,
            skippedNodes: event.skippedNodes,
            totalDuration: event.totalDuration,
            context: {} as ExecutionContext,
          },
          contextPreSerialized: event.context as Record<string, unknown>,
        });
      }
      const line = `${JSON.stringify(event)}\n`;
      res.write(line);
      (res as unknown as { flush?: () => void }).flush?.();
    };

    const resumeState = req.body?.resumeState as ResumeState | undefined;
    const executionContainerIdResolved =
      typeof executionContainerId === 'string' && executionContainerId.trim()
        ? executionContainerId.trim()
        : undefined;
    const workspaceIdResolved =
      typeof workspaceId === 'string' && workspaceId.trim() ? workspaceId.trim() : undefined;

    const runOptions: {
      executionId: string;
      resumeState?: ResumeState;
      executionContainerId?: string;
      workspaceId?: string;
    } = { executionId: execId };
    if (
      resumeState &&
      typeof resumeState === 'object' &&
      resumeState.executionId &&
      resumeState.workflow
    ) {
      runOptions.resumeState = resumeState;
      // Resume 时沿用暂停时的容器与工作空间
      if (
        typeof resumeState.executionContainerId === 'string' &&
        resumeState.executionContainerId.trim()
      ) {
        runOptions.executionContainerId = resumeState.executionContainerId.trim();
      }
      if (typeof resumeState.workspaceId === 'string' && resumeState.workspaceId.trim()) {
        runOptions.workspaceId = resumeState.workspaceId.trim();
      }
    }
    if (!runOptions.executionContainerId && executionContainerIdResolved) {
      runOptions.executionContainerId = executionContainerIdResolved;
    }
    if (!runOptions.workspaceId && workspaceIdResolved) {
      runOptions.workspaceId = workspaceIdResolved;
    }

    runWorkflowStream(
      workflowData,
      apiKey,
      writeEvent,
      startNodeIdResolved,
      workflowIdForContainerResolved,
      runOptions
    )
      .then(() => {
        cleanup();
        res.end();
      })
      .catch((err) => {
        cleanup();
        logger.error('Workflow', 'Stream run failed', err as Error);
        if (!res.writableEnded) {
          const message = err instanceof Error ? err.message : String(err);
          writeEvent({
            type: 'error',
            message,
            ...(isWorkflowNodeError(err) ? { nodeId: err.nodeId } : {}),
          });
          res.end();
        }
      });
  } catch (err) {
    logger.error('Workflow', 'Stream handler error', err as Error);
    next(err);
  }
}

/**
 * PATCH /api/workflows/executions/:executionId
 * 更新执行状态：暂停或取消
 * Body: { status: "paused" | "cancelled" }
 */
export async function updateExecutionStatusHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const executionId = req.params.executionId;
    if (!executionId) {
      sendValidationError(res, 'executionId is required');
      return;
    }
    const status = (req.body?.status as string)?.trim()?.toLowerCase();
    if (status !== 'paused' && status !== 'cancelled') {
      sendValidationError(res, 'body.status must be "paused" or "cancelled"');
      return;
    }
    const session = getExecutionSession(executionId);
    if (!session) {
      sendNotFoundError(res, 'Execution not found or already finished');
      return;
    }
    if (status === 'paused') {
      session.pause();
      sendSuccess(res, { message: 'Pause requested' });
    } else {
      session.cancel();
      sendSuccess(res, { message: 'Cancel requested' });
    }
  } catch (err) {
    logger.error('Workflow', 'Update execution status failed', err as Error);
    next(err);
  }
}

/**
 * POST /api/workflows/executors/warm
 * 预启动执行器容器，使容器就绪供后续交互（如 Code Server、继续对话等）
 * 需要 API Key
 */
export async function warmExecutorHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { workflowId, executionContainerId, executorImageId, workspaceId } = req.body || {};
    const apiKey = getBackendApiKey();
    if (!apiKey) {
      sendValidationError(res, 'MINIMAX_API_KEY not configured in backend .env');
      return;
    }

    if (!workflowId || typeof workflowId !== 'string') {
      sendValidationError(res, 'Please provide workflowId (string)');
      return;
    }

    const effectiveWorkflowId = workflowId.trim();
    const imageRef = await resolveExecutorImageRef(
      typeof executorImageId === 'string' ? executorImageId : undefined
    );

    const { containerId } = await getOrCreateExecutorContainer(imageRef, effectiveWorkflowId, {
      executionContainerId:
        typeof executionContainerId === 'string' ? executionContainerId : undefined,
      workspaceId: typeof workspaceId === 'string' ? workspaceId : undefined,
    });

    sendSuccess(res, { containerId, ready: true });
  } catch (err) {
    logger.error('Workflow', 'Warm executor failed', err as Error);
    next(err);
  }
}

/**
 * POST /api/workflows/workspaces/ensure
 * 确保工作流文件夹及默认执行容器目录存在
 * 宿主机路径：workflows/{workflowId}/containers/{containerId}/workspaces/{workspaceId}
 * 供「Open in Code Server」首次打开前创建目录
 *
 * 请求体：workflowId 必填；指定容器时 executionContainerId 必填；指定工作空间时 workspaceId 必填
 */
export async function ensureWorkspaceHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { workflowId, executionContainerId, workspaceId } = req.body || {};

    if (!workflowId || typeof workflowId !== 'string') {
      sendValidationError(res, 'Please provide workflowId (string)');
      return;
    }

    const effectiveWorkflowId = workflowId.trim();
    const { folder, created } = ensureWorkflowWorkspaceExists(effectiveWorkflowId, undefined);

    const effContainerId =
      typeof executionContainerId === 'string' && executionContainerId.trim()
        ? executionContainerId.trim()
        : 'default';
    const effWorkspaceId =
      typeof workspaceId === 'string' && workspaceId.trim() ? workspaceId.trim() : 'workdir';

    const {
      containerPath,
      workspacePath,
      created: containerCreated,
    } = ensureExecutionContainerDirs(effectiveWorkflowId, effContainerId, effWorkspaceId);

    sendSuccess(res, {
      folder,
      created: created || containerCreated,
      containerPath,
      workspacePath,
    });
  } catch (err) {
    logger.error('Workflow', 'Ensure workspace failed', err as Error);
    next(err);
  }
}

/**
 * POST /api/workflows/workspaces/reinitialize
 * 完全初始化工作空间：将 containers/{containerId}/workspaces/{workspaceId} 重置为镜像 WORKDIR 内容
 * 需要 API Key
 */
export async function reinitializeWorkspaceHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { workflowId, executionContainerId, workspaceId, executorImageId } = req.body || {};
    const apiKey = getBackendApiKey();
    if (!apiKey) {
      sendValidationError(res, 'MINIMAX_API_KEY not configured in backend .env');
      return;
    }

    if (!workflowId || typeof workflowId !== 'string') {
      sendValidationError(res, 'Please provide workflowId (string)');
      return;
    }

    const imageRef = await resolveExecutorImageRef(
      typeof executorImageId === 'string' ? executorImageId : undefined
    );
    await reinitializeWorkspace(
      workflowId.trim(),
      typeof executionContainerId === 'string' ? executionContainerId : undefined,
      typeof workspaceId === 'string' ? workspaceId : undefined,
      imageRef
    );

    sendSuccess(res, { message: 'Workspace reinitialized from image' });
  } catch (err) {
    logger.error('Workflow', 'Reinitialize workspace failed', err as Error);
    next(err);
  }
}

/**
 * POST /api/workflows/containers/recreate
 * 新建执行器容器，保留现有工作空间内容（不执行 Init 复制）
 * 需要 API Key
 */
export async function recreateContainerHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { workflowId, executionContainerId, executorImageId, workspaceId } = req.body || {};
    const apiKey = getBackendApiKey();
    if (!apiKey) {
      sendValidationError(res, 'MINIMAX_API_KEY not configured in backend .env');
      return;
    }

    if (!workflowId || typeof workflowId !== 'string') {
      sendValidationError(res, 'Please provide workflowId (string)');
      return;
    }

    const effectiveWorkflowId = workflowId.trim();
    const imageRef = await resolveExecutorImageRef(
      typeof executorImageId === 'string' ? executorImageId : undefined
    );

    await evictExecutorContainer(
      effectiveWorkflowId,
      typeof executionContainerId === 'string' ? executionContainerId : undefined,
      imageRef
    );
    await getOrCreateExecutorContainer(imageRef, effectiveWorkflowId, {
      executionContainerId:
        typeof executionContainerId === 'string' ? executionContainerId : undefined,
      workspaceId: typeof workspaceId === 'string' ? workspaceId : undefined,
      skipInitCopy: true,
    });

    sendSuccess(res, { message: 'Container recreated with existing workspace' });
  } catch (err) {
    logger.error('Workflow', 'Recreate container failed', err as Error);
    next(err);
  }
}

/**
 * POST /api/workflows/workspaces/merge/prepare
 * 合并前准备目标工作流的 workspace：
 * - copy：将源 resources/workflows/{incomingWorkflowId} 复制到 resources/workflows/{currentWorkflowId}
 * - fresh：从 executor 镜像初始化 resources/workflows/{currentWorkflowId}/containers/.../workspaces/...
 */
export async function prepareMergeWorkspaceHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { incomingWorkflowId, currentWorkflowId, workspaceMode, workflow } = req.body || {};

    if (!currentWorkflowId || typeof currentWorkflowId !== 'string') {
      sendValidationError(res, 'Please provide currentWorkflowId (string)');
      return;
    }
    const mode = workspaceMode === 'fresh' ? 'fresh' : 'copy';
    if (mode === 'copy') {
      if (!incomingWorkflowId || typeof incomingWorkflowId !== 'string') {
        sendValidationError(res, 'Please provide incomingWorkflowId for copy mode');
        return;
      }
    }
    if (mode === 'fresh') {
      if (!workflow || typeof workflow !== 'object') {
        sendValidationError(res, 'Please provide workflow for fresh mode');
        return;
      }
    }

    const effCurrentId = String(currentWorkflowId).trim();

    if (mode === 'copy') {
      const sourcePath = resolveSourceWorkspacePath({ id: String(incomingWorkflowId).trim() });
      const targetPath = getTargetWorkspacePath(effCurrentId);
      try {
        copyWorkspaceContents(sourcePath, targetPath);
      } catch (copyErr) {
        sendValidationError(
          res,
          `Failed to copy workspace: ${copyErr instanceof Error ? copyErr.message : String(copyErr)}`
        );
        return;
      }
      logger.info('PrepareMergeWorkspace', 'Workspace copied for merge', {
        source: sourcePath,
        target: targetPath,
      });
    } else {
      await initializeWorkspaceFromImageForWorkflow(effCurrentId, workflow);
      logger.info('PrepareMergeWorkspace', 'Workspace initialized from image for merge', {
        currentWorkflowId: effCurrentId,
      });
    }

    sendSuccess(res, { workspaceMode: mode });
  } catch (err) {
    logger.error('Workflow', 'Prepare merge workspace failed', err as Error);
    next(err);
  }
}
