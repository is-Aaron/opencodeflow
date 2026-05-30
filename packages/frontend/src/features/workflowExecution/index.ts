/**
 * 工作流执行 Feature 模块
 *
 * 提供工作流执行相关能力，模块化设计便于维护和扩展：
 * - buildSubWorkflow: 构建子工作流（纯函数）
 * - applyRunResultToNodes: 应用执行结果到节点
 * - streamEventHandlers: 流式事件处理
 * - useWorkflowExecution: 执行 Hook
 */

export { buildSubWorkflow } from './buildSubWorkflow';
export type { BuildSubWorkflowParams } from './buildSubWorkflow';

export { createApplyRunResultToNodes } from './applyRunResultToNodes';
export type { ApplyRunResultFn } from './applyRunResultToNodes';

export { createStreamEventHandlers, createMarkNodesErrorHandler } from './streamEventHandlers';
export type { CreateStreamHandlersParams } from './streamEventHandlers';

export { useWorkflowExecution } from './useWorkflowExecution';
export type { UseWorkflowExecutionProps, UseWorkflowExecutionReturn } from './useWorkflowExecution';

export type {
  WorkflowStreamEvent,
  WorkflowRunResult,
  WorkflowRunContext,
  NodeExecutionResult,
  LoopState,
  ExecutionResultSummary,
} from './types';
