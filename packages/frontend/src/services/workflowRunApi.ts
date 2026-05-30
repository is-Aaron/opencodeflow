/**
 * 工作流执行 API
 *
 * 调用后端执行完整工作流（condition、loop、opencodeCli）
 * 替代前端 WorkflowExecutor，实现逻辑完全迁移到后端
 */

import { getApiBaseUrl } from '../config/env';

import type {
  WorkflowStreamEvent,
  WorkflowRunResult,
  WorkflowRunContext,
  NodeExecutionResult,
  LoopState,
  ResumeState,
} from '../features/workflowExecution/types';
import type { Workflow } from '@workspace/shared/workflow';

const API_BASE_URL = getApiBaseUrl();

/**
 * 确保工作流文件夹及指定容器/工作空间目录存在
 * 新工作流在首次打开前目录不存在，点击「Open in Code Server」会报「文件夹不存在」
 * 调用此 API 后即可安全打开
 *
 * 宿主机路径：containers/{containerId}/workspaces/{workspaceId}
 *
 * @param workflowId - 工作流 ID
 * @param executionContainerId - 指定容器 ID
 * @param workspaceId - 指定工作空间 ID
 */
export async function ensureWorkflowWorkspace(
  workflowId: string,
  executionContainerId?: string | null,
  workspaceId?: string | null
): Promise<{ folder: string; created: boolean }> {
  const body: Record<string, string> = { workflowId };
  if (executionContainerId?.trim()) body.executionContainerId = executionContainerId.trim();
  if (workspaceId?.trim()) body.workspaceId = workspaceId.trim();
  const response = await fetch(`${API_BASE_URL}/workflows/workspaces/ensure`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    const message =
      (err as { error?: { message?: string } })?.error?.message ||
      response.statusText ||
      'Ensure workspace failed';
    throw new Error(message);
  }

  const data = (await response.json()) as { folder?: string; created?: boolean };
  return {
    folder: data.folder ?? '',
    created: data.created ?? false,
  };
}

/**
 * 合并前准备 workspace（copy 或 fresh）
 *
 * - copy: 将 resources/workflows/{incomingWorkflowId} 复制到 resources/workflows/{currentWorkflowId}
 * - fresh: 从 executor 镜像初始化 resources/workflows/{currentWorkflowId}/containers/.../workspaces/...
 *
 * @param currentWorkflowId 当前画布工作流 ID
 * @param workspaceMode 'copy' | 'fresh'
 * @param incomingWorkflowId copy 模式必填（源工作流 ID）
 * @param workflow fresh 模式必填（用于解析 executionContainers 结构）
 */
export async function prepareMergeWorkspace(
  currentWorkflowId: string,
  workspaceMode: 'copy' | 'fresh',
  options: {
    incomingWorkflowId?: string;
    workflow?: Workflow;
  }
): Promise<{ workspaceMode: string }> {
  const body: Record<string, unknown> = {
    currentWorkflowId,
    workspaceMode,
  };
  if (workspaceMode === 'copy' && options.incomingWorkflowId) {
    body.incomingWorkflowId = options.incomingWorkflowId;
  }
  if (workspaceMode === 'fresh' && options.workflow) {
    body.workflow = options.workflow;
  }

  const response = await fetch(`${API_BASE_URL}/workflows/workspaces/merge/prepare`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    const message =
      (err as { error?: { message?: string } })?.error?.message ||
      response.statusText ||
      'Prepare merge workspace failed';
    throw new Error(message);
  }

  const data = (await response.json()) as { workspaceMode?: string };
  return { workspaceMode: data.workspaceMode ?? workspaceMode };
}

/**
 * 预启动执行器容器，使容器就绪供后续交互（如 Code Server、继续对话等）
 */
export async function warmExecutor(
  workflowId: string,
  options?: {
    executionContainerId?: string | null;
    executorImageId?: string | null;
    workspaceId?: string | null;
  }
): Promise<{ containerId: string; ready: boolean }> {
  const response = await fetch(`${API_BASE_URL}/workflows/executors/warm`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      workflowId,
      ...(options?.executionContainerId?.trim()
        ? { executionContainerId: options.executionContainerId.trim() }
        : {}),
      ...(options?.executorImageId?.trim()
        ? { executorImageId: options.executorImageId.trim() }
        : {}),
      ...(options?.workspaceId?.trim() ? { workspaceId: options.workspaceId.trim() } : {}),
    }),
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    const message =
      (err as { error?: { message?: string } })?.error?.message ||
      response.statusText ||
      'Warm executor failed';
    throw new Error(message);
  }

  const data = (await response.json()) as { containerId?: string; ready?: boolean };
  return {
    containerId: data.containerId ?? '',
    ready: data.ready ?? true,
  };
}

/**
 * 完全初始化工作空间：将 containers/{containerId}/workspaces/{workspaceId} 重置为镜像 WORKDIR 内容（覆盖现有文件）
 */
export async function reinitializeWorkspace(
  workflowId: string,
  executorImageId?: string | null,
  executionContainerId?: string | null,
  workspaceId?: string | null
): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/workflows/workspaces/reinitialize`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      workflowId,
      ...(executorImageId?.trim() ? { executorImageId: executorImageId.trim() } : {}),
      ...(executionContainerId?.trim()
        ? { executionContainerId: executionContainerId.trim() }
        : {}),
      ...(workspaceId?.trim() ? { workspaceId: workspaceId.trim() } : {}),
    }),
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    const message =
      (err as { error?: { message?: string } })?.error?.message ||
      response.statusText ||
      'Reinitialize workspace failed';
    throw new Error(message);
  }
}

/**
 * 新建执行器容器，保留现有工作空间内容（不执行 Init 复制）
 * 宿主机路径：containers/{containerId}/workspaces/{workspaceId}
 */
export async function recreateContainer(
  workflowId: string,
  executorImageId?: string | null,
  executionContainerId?: string | null,
  workspaceId?: string | null
): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/workflows/containers/recreate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      workflowId,
      ...(executorImageId?.trim() ? { executorImageId: executorImageId.trim() } : {}),
      ...(executionContainerId?.trim()
        ? { executionContainerId: executionContainerId.trim() }
        : {}),
      ...(workspaceId?.trim() ? { workspaceId: workspaceId.trim() } : {}),
    }),
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    const message =
      (err as { error?: { message?: string } })?.error?.message ||
      response.statusText ||
      'Recreate container failed';
    throw new Error(message);
  }
}

// Re-export types for backwards compatibility
export type {
  WorkflowStreamEvent,
  WorkflowRunResult,
  WorkflowRunContext,
  NodeExecutionResult,
  LoopState,
  ResumeState,
};

/**
 * 暂停正在执行的工作流
 */
export async function pauseExecution(executionId: string): Promise<void> {
  const response = await fetch(
    `${API_BASE_URL}/workflows/executions/${encodeURIComponent(executionId)}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'paused' }),
    }
  );
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    const message =
      (err as { error?: { message?: string } })?.error?.message ||
      response.statusText ||
      'Pause failed';
    throw new Error(message);
  }
}

/**
 * 取消正在执行的工作流
 */
export async function cancelExecution(executionId: string): Promise<void> {
  const response = await fetch(
    `${API_BASE_URL}/workflows/executions/${encodeURIComponent(executionId)}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'cancelled' }),
    }
  );
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    const message =
      (err as { error?: { message?: string } })?.error?.message ||
      response.statusText ||
      'Cancel failed';
    throw new Error(message);
  }
}

/**
 * 流式执行工作流
 *
 * 通过 NDJSON 流实时接收 execution_start、node_start、node_output、node_complete、
 * workflow_complete、workflow_paused、workflow_cancelled 事件
 *
 * @param workflow 工作流数据
 * @param onEvent 事件回调
 * @param startNodeId 可选起始节点 ID
 * @param workflowIdForContainer 用于按工作流隔离执行器容器的 ID
 * @param options 可选，resumeState 用于继续执行，executionContainerId 指定执行容器
 */
/** runWorkflowStream 返回值：完成时返回结果，暂停/取消时返回对应标记 */
export type RunWorkflowStreamResult = WorkflowRunResult | { paused: true } | { cancelled: true };

export async function runWorkflowStream(
  workflow: Workflow,
  onEvent: (event: WorkflowStreamEvent) => void,
  startNodeId?: string,
  workflowIdForContainer?: string,
  options?: {
    resumeState?: ResumeState;
    executionContainerId?: string;
    workspaceId?: string;
  }
): Promise<RunWorkflowStreamResult> {
  const body: Record<string, unknown> = {
    workflow,
    ...(startNodeId ? { startNodeId } : {}),
    ...(workflowIdForContainer ? { workflowIdForContainer } : {}),
    ...(options?.executionContainerId?.trim()
      ? { executionContainerId: options.executionContainerId.trim() }
      : {}),
    ...(options?.workspaceId?.trim() ? { workspaceId: options.workspaceId.trim() } : {}),
  };
  if (options?.resumeState) {
    body.resumeState = options.resumeState;
  }

  const response = await fetch(`${API_BASE_URL}/workflows/execute/stream`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    const message =
      (err as { error?: { message?: string } })?.error?.message ||
      response.statusText ||
      'Workflow execution failed';
    throw new Error(message);
  }

  const reader = response.body?.getReader();
  if (!reader) throw new Error('Response body not readable');

  const decoder = new TextDecoder();
  let buffer = '';
  let finalResult: RunWorkflowStreamResult | null = null;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;

      try {
        const event = JSON.parse(trimmed) as WorkflowStreamEvent;
        onEvent(event);

        if (event.type === 'workflow_complete') {
          finalResult = {
            success: event.success,
            executedNodes: event.executedNodes,
            failedNodes: event.failedNodes,
            skippedNodes: event.skippedNodes,
            totalDuration: event.totalDuration,
            context: event.context,
          };
        } else if (event.type === 'workflow_paused') {
          finalResult = { paused: true };
        } else if (event.type === 'workflow_cancelled') {
          finalResult = { cancelled: true };
        }
      } catch {
        // 忽略解析错误的行（可能是流中的部分数据）
      }
    }
  }

  return finalResult ?? { cancelled: true };
}
