/**
 * 工作流执行器
 *
 * 使用完整的 WorkflowExecutor，支持 condition、loop 等所有节点类型。
 * 支持 Pause/Cancel/Resume 生命周期。
 */

import { generateId } from '@workspace/shared';
import {
  isSchedulableWorkflow,
  type Workflow,
  type ExecutionResult,
  type ExecutionContext,
  type VariableValue,
} from '@workspace/shared/workflow';

import { createDockerNodeExecutor } from './DockerNodeExecutor.js';
import {
  registerExecutionSession,
  unregisterExecutionSession,
  serializeContext,
  deserializeContext,
  type SerializedExecutionContext,
} from './executionSessionStore.js';
import { WorkflowExecutor } from './WorkflowExecutor.js';

import type { WorkflowStreamEvent } from './events/index.js';

export { isSchedulableWorkflow };
export type { WorkflowStreamEvent } from './events/index.js';

/** Resume 时传入的暂停状态 */
export interface ResumeState {
  executionId: string;
  workflow: Workflow;
  workflowIdForContainer: string | undefined;
  startNodeId: string | undefined;
  context: SerializedExecutionContext;
  executedNodes: string[];
  failedNodes: string[];
  /** 暂停时使用的执行容器 ID，恢复时沿用 */
  executionContainerId?: string;
  /** 暂停时使用的工作空间 ID，恢复时沿用 */
  workspaceId?: string;
}

/** 执行工作流（完整执行器，支持所有节点类型） */
export async function runWorkflow(
  workflow: Workflow,
  apiKey: string,
  startNodeId?: string,
  workflowIdForContainer?: string,
  options?: { userMessage?: string }
): Promise<ExecutionResult> {
  const check = isSchedulableWorkflow(workflow);
  if (!check.ok) {
    throw new Error(check.reason);
  }

  const wfId = workflowIdForContainer || workflow.id;
  const nodeExecutor = createDockerNodeExecutor(apiKey, workflow, {
    workflowIdForExecutor: wfId,
    executionContainerId: undefined,
  });

  let initialContext: ExecutionContext | undefined;
  if (options?.userMessage) {
    const variables = new Map<string, VariableValue>([['userMessage', options.userMessage]]);
    initialContext = {
      variables,
      nodeResults: new Map(),
      loopStates: new Map(),
      sessions: new Map(),
    };
  }

  const executor = new WorkflowExecutor(workflow, nodeExecutor, undefined, {
    initialContext,
  });
  const resolvedStartNodeId = startNodeId || workflow.nodes.find((n) => n.type === 'start')?.id;
  return executor.execute(resolvedStartNodeId);
}

/** 执行工作流（流式输出，通过 onEvent 推送），支持 Pause/Cancel/Resume */
export async function runWorkflowStream(
  workflow: Workflow,
  apiKey: string,
  onEvent: (event: WorkflowStreamEvent) => void,
  startNodeId?: string,
  workflowIdForContainer?: string,
  options?: {
    executionId?: string;
    resumeState?: ResumeState;
    executionContainerId?: string;
    workspaceId?: string;
  }
): Promise<ExecutionResult | null> {
  const check = isSchedulableWorkflow(workflow);
  if (!check.ok) {
    throw new Error(check.reason);
  }

  const isResume = !!options?.resumeState;
  const executionId =
    options?.executionId ?? options?.resumeState?.executionId ?? generateId('exec');

  const session = registerExecutionSession(executionId);
  const control = {
    getPaused: session.getPaused,
    getCancelled: session.getCancelled,
  };

  const effectiveWorkflow = isResume ? options!.resumeState!.workflow : workflow;
  const effectiveStartNodeId = isResume
    ? options!.resumeState!.startNodeId
    : (startNodeId ?? workflow.nodes.find((n) => n.type === 'start')?.id);
  const effectiveWfId = isResume
    ? (options!.resumeState!.workflowIdForContainer ?? options!.resumeState!.workflow.id)
    : (workflowIdForContainer ?? workflow.id);

  const wfId = effectiveWfId;
  const effectiveContainerId = options?.executionContainerId?.trim() || undefined;
  const effectiveWorkspaceId = options?.workspaceId?.trim() || undefined;
  const nodeExecutor = createDockerNodeExecutor(apiKey, effectiveWorkflow, {
    workflowIdForExecutor: wfId,
    executionContainerId: effectiveContainerId,
    workspaceId: effectiveWorkspaceId,
    onStreamChunk: (nodeId, chunk) => {
      onEvent({ type: 'node_output', nodeId, chunk });
    },
    getCancelled: control.getCancelled,
    getPaused: control.getPaused,
  });

  const initialContext = isResume ? deserializeContext(options!.resumeState!.context) : undefined;

  const executor = new WorkflowExecutor(
    effectiveWorkflow,
    nodeExecutor,
    (nodeId, status, result) => {
      if (status === 'running') {
        const node = effectiveWorkflow.nodes.find((n) => n.id === nodeId);
        onEvent({ type: 'node_start', nodeId, nodeName: node?.name ?? nodeId });
      } else if (status === 'success' || status === 'error') {
        onEvent({
          type: 'node_complete',
          nodeId,
          result: result
            ? {
                success: result.success,
                stdout: result.stdout,
                stderr: result.stderr,
                exitCode: result.exitCode,
                sessionId: result.sessionId,
                duration: result.duration,
                cwd: result.cwd,
              }
            : {},
        });
      }
    },
    { control, initialContext }
  );

  onEvent({ type: 'execution_start', executionId });

  const executionResult = await executor.execute(effectiveStartNodeId);

  const contextObj = serializeContext(executionResult.context);

  const resultWithMeta = executionResult as ExecutionResult & {
    paused?: true;
    cancelled?: true;
  };

  if (resultWithMeta.paused) {
    onEvent({
      type: 'workflow_paused',
      executionId,
      workflow: effectiveWorkflow,
      workflowIdForContainer: effectiveWfId,
      startNodeId: effectiveStartNodeId,
      executedNodes: executionResult.executedNodes,
      failedNodes: executionResult.failedNodes,
      totalDuration: executionResult.totalDuration,
      context: contextObj as unknown as Record<string, unknown>,
      ...(effectiveContainerId ? { executionContainerId: effectiveContainerId } : {}),
      ...(effectiveWorkspaceId ? { workspaceId: effectiveWorkspaceId } : {}),
    });
    unregisterExecutionSession(executionId);
    return null;
  }

  if (resultWithMeta.cancelled) {
    onEvent({
      type: 'workflow_cancelled',
      executionId,
      executedNodes: executionResult.executedNodes,
      failedNodes: executionResult.failedNodes,
      skippedNodes: executionResult.skippedNodes,
      totalDuration: executionResult.totalDuration,
      context: contextObj as unknown as Record<string, unknown>,
    });
    unregisterExecutionSession(executionId);
    return executionResult;
  }

  onEvent({
    type: 'workflow_complete',
    success: executionResult.success,
    executedNodes: executionResult.executedNodes,
    failedNodes: executionResult.failedNodes,
    skippedNodes: executionResult.skippedNodes,
    totalDuration: executionResult.totalDuration,
    context: contextObj as unknown as Record<string, unknown>,
  });

  unregisterExecutionSession(executionId);
  return executionResult;
}
