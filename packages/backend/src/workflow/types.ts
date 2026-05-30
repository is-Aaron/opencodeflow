/**
 * 工作流执行器相关类型定义
 */

import type {
  NodeExecutionResult,
  ExecutionContext,
  Workflow,
  WorkflowNode,
  Condition,
  OpenCodeCliNode,
} from '@workspace/shared/workflow';

/**
 * 节点状态更新回调
 */
export type NodeStateUpdateCallback = (
  nodeId: string,
  status: 'idle' | 'running' | 'success' | 'error' | 'skipped',
  result?: NodeExecutionResult
) => void;

/**
 * 节点执行器接口
 * 用于实际执行具体的节点操作
 */
export interface NodeExecutor {
  executeOpenCodeCliNode(
    node: OpenCodeCliNode,
    context: ExecutionContext
  ): Promise<NodeExecutionResult>;
}

/**
 * 执行上下文接口（用于节点执行器之间共享）
 */
export interface ExecutorContext {
  workflow: Workflow;
  context: ExecutionContext;
  nodeExecutor: NodeExecutor;
  onNodeStateUpdate?: NodeStateUpdateCallback;
  readonly aborted: boolean;
  executeNode: (nodeId: string) => Promise<void>;
  evaluateCondition: (condition: Condition) => boolean;
  getNode: (nodeId: string) => WorkflowNode | undefined;
}
