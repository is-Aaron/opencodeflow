/**
 * 高级工作流系统类型定义
 * 支持条件判断、循环控制、并行执行
 *
 * Re-exports core types from @workspace/shared/workflow for consistency (single source of truth).
 */
import type {
  NodeStatus,
  OpenCodeCliNodeConfig,
  ConditionNodeConfig,
  LoopNodeConfig,
  StartNodeConfig,
  NodeConfig,
  NodeExecutionResult,
  Condition,
  EdgeType,
} from '@workspace/shared/workflow';
import type { Node } from '@xyflow/react';

// ============================================================================
// Re-export shared types (single source of truth)
// ============================================================================
export type {
  NodeType,
  NodeStatus,
  EdgeType,
  ConditionMode,
  ConditionOperator,
  ConditionLogic,
  ConditionValue,
  SimpleCondition,
  Condition,
  FileReference,
  SkillReference,
  CustomField,
  Position,
  BaseNode,
  OpenCodeCliNodeConfig,
  ConditionNodeConfig,
  LoopType,
  LoopNodeConfig,
  StartNodeConfig,
  NodeConfig,
  VariableValue,
  LogEntry,
  NodeExecutionResult,
  WorkflowEdge,
  Workflow,
  OpenCodeCliNode,
  ConditionNode,
  LoopNode,
  StartNode,
  WorkflowNode,
  ExecutionContext,
  LoopState,
  ExecutionPlan,
  ExecutionResult,
  DependencyEdge,
  DependencyGraph,
} from '@workspace/shared/workflow';

export {
  isOpenCodeCliNode,
  isConditionNode,
  isLoopNode,
  isStartNode,
} from '@workspace/shared/workflow';

// ============================================================================
// 节点数据（React Flow 使用）
// ============================================================================

/**
 * NodeData.config 使用 NodeConfig 联合类型
 * 运行时根据节点类型确定具体配置结构
 */
export interface NodeData extends Record<string, unknown> {
  label: string;
  /** 节点配置，类型取决于节点类型 */
  config: NodeConfig;
  status?: NodeStatus;
  result?: NodeExecutionResult;
  // 循环节点特有
  currentIteration?: number;
  maxIterations?: number;
  // 条件节点特有
  evaluationResult?: boolean;
}

/**
 * 泛型版本的 NodeData，用于需要精确类型的场景。
 * Re-declares all NodeData fields (instead of Omit) to preserve the
 * Record<string, unknown> index signature required by React Flow's Node type.
 */
export interface TypedNodeData<T extends NodeConfig = NodeConfig> extends Record<string, unknown> {
  label: string;
  /** 节点配置，具体类型由泛型参数 T 确定 */
  config: T;
  status?: NodeStatus;
  result?: NodeExecutionResult;
  currentIteration?: number;
  maxIterations?: number;
  evaluationResult?: boolean;
}

/**
 * React Flow 边的数据属性类型
 * 用于类型安全地访问 edge.data 属性
 */
export interface EdgeData {
  edgeType?: EdgeType;
  condition?: Condition;
  priority?: number;
}

// ============================================================================
// React Flow Node Config Accessors
// ============================================================================

/**
 * Extract OpenCodeCliNodeConfig from a React Flow node.
 * Returns the config if the node type is 'opencodeCli', undefined otherwise.
 */
export function getOpenCodeCliConfig(node: Node<NodeData>): OpenCodeCliNodeConfig | undefined {
  return node.type === 'opencodeCli' ? (node.data.config as OpenCodeCliNodeConfig) : undefined;
}

/**
 * Extract LoopNodeConfig from a React Flow node.
 * Returns the config if the node type is 'loop', undefined otherwise.
 */
export function getLoopConfig(node: Node<NodeData>): LoopNodeConfig | undefined {
  return node.type === 'loop' ? (node.data.config as LoopNodeConfig) : undefined;
}

/**
 * Extract ConditionNodeConfig from a React Flow node.
 * Returns the config if the node type is 'condition', undefined otherwise.
 */
export function getConditionConfig(node: Node<NodeData>): ConditionNodeConfig | undefined {
  return node.type === 'condition' ? (node.data.config as ConditionNodeConfig) : undefined;
}

/**
 * Extract StartNodeConfig from a React Flow node.
 * Returns the config if the node type is 'start', undefined otherwise.
 */
export function getStartConfig(node: Node<NodeData>): StartNodeConfig | undefined {
  return node.type === 'start' ? (node.data.config as StartNodeConfig) : undefined;
}
