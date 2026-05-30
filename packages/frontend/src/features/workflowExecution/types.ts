/**
 * 工作流执行相关类型
 *
 * 与 workflowRunApi 和后端约定一致
 * LoopState、NodeExecutionResult 从 @workspace/shared 复用，保持单一数据源
 */

import type { NodeExecutionResult, LoopState } from '@workspace/shared/workflow';

export type { NodeExecutionResult, LoopState } from '@workspace/shared/workflow';

/** 流式事件类型 */
export type WorkflowStreamEvent =
  | { type: 'execution_start'; executionId: string }
  | { type: 'node_start'; nodeId: string; nodeName: string }
  | { type: 'node_output'; nodeId: string; chunk: string }
  | { type: 'node_complete'; nodeId: string; result: Record<string, unknown> }
  | {
      type: 'workflow_complete';
      success: boolean;
      executedNodes: string[];
      failedNodes: string[];
      skippedNodes: string[];
      totalDuration: number;
      context: WorkflowRunContext;
    }
  | {
      type: 'workflow_paused';
      executionId: string;
      executedNodes: string[];
      failedNodes: string[];
      totalDuration: number;
      context: WorkflowRunContext;
      workflow: import('@workspace/shared/workflow').Workflow;
      workflowIdForContainer: string | undefined;
      startNodeId: string | undefined;
      /** 暂停时使用的执行容器 ID，恢复时沿用 */
      executionContainerId?: string;
      /** 暂停时使用的工作空间 ID，恢复时沿用 */
      workspaceId?: string;
    }
  | {
      type: 'workflow_cancelled';
      executionId: string;
      executedNodes: string[];
      failedNodes: string[];
      skippedNodes: string[];
      totalDuration: number;
      context: Record<string, unknown>;
    }
  | { type: 'error'; message: string; nodeId?: string };

/** Resume 时传入的暂停状态 */
export interface ResumeState {
  executionId: string;
  workflow: import('@workspace/shared/workflow').Workflow;
  workflowIdForContainer: string | undefined;
  startNodeId: string | undefined;
  context: {
    nodeResults: Record<string, unknown>;
    loopStates: Record<string, unknown>;
    sessions: Record<string, string>;
    variables: Record<string, unknown>;
  };
  executedNodes: string[];
  failedNodes: string[];
  /** 暂停时使用的执行容器 ID，恢复时沿用 */
  executionContainerId?: string;
  /** 暂停时使用的工作空间 ID，恢复时沿用 */
  workspaceId?: string;
}

/** API 响应中的 context，使用 Record 便于 JSON 反序列化 */
export interface WorkflowRunContext {
  nodeResults: Record<string, NodeExecutionResult>;
  loopStates: Record<string, LoopState>;
  sessions: Record<string, string>;
  variables: Record<string, unknown>;
}

export interface WorkflowRunResult {
  success: boolean;
  executedNodes: string[];
  failedNodes: string[];
  skippedNodes: string[];
  totalDuration: number;
  context: WorkflowRunContext;
}

/** 执行结果摘要（供 UI 展示） */
export interface ExecutionResultSummary {
  success: boolean;
  executedCount: number;
  failedCount: number;
  skippedCount: number;
  error?: string;
  /** 执行被暂停时为 true */
  paused?: boolean;
  /** 执行被取消时为 true */
  cancelled?: boolean;
}
