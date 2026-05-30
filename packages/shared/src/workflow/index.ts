/**
 * 工作流模型统一入口
 *
 * 工作流存储形态：StoredWorkflow（MySQL workflows.payload）
 */

export type { NodeType, NodeStatus, EdgeType } from '../constants/index.js';

export type {
  Workflow,
  ExecutionContainer,
  ExecutionWorkspace,
  StoredWorkflow,
  WorkflowNode,
  WorkflowEdge,
  BaseNode,
  OpenCodeCliNode,
  ConditionNode,
  LoopNode,
  StartNode,
  OpenCodeCliNodeConfig,
  ConditionNodeConfig,
  LoopNodeConfig,
  StartNodeConfig,
  NodeConfig,
  FileReference,
  CustomField,
  SkillReference,
  Position,
  Condition,
  SimpleCondition,
  ConditionOperator,
  ConditionLogic,
  ConditionMode,
  ConditionValue,
  LoopType,
  VariableValue,
  LogEntry,
  NodeExecutionResult,
  LoopState,
  ExecutionContext,
  DependencyEdge,
  DependencyGraph,
  ExecutionPlan,
  ExecutionResult,
  WorkflowId,
  Brand,
} from './types.js';

export {
  isSchedulableWorkflow,
  isOpenCodeCliNode,
  isConditionNode,
  isLoopNode,
  isStartNode,
  getDefaultExecutionContainer,
  createDefaultExecutionContainer,
  DEFAULT_WORKSPACE_ID,
} from './types.js';

export {
  regenerateWorkflowIds,
  regenerateIdsForMerge,
  type RegenerateWorkflowIdsOptions,
} from './regenerateIds.js';

export { sanitizePathComponent, DEFAULT_CONTAINER_ID } from './pathUtils.js';

export {
  WorkflowSchema,
  ExecutionContainerSchema,
  ExecutionWorkspaceSchema,
  StoredWorkflowSchema,
  WorkflowNodeSchema,
  WorkflowEdgeSchema,
  OpenCodeCliNodeSchema,
  ConditionNodeSchema,
  LoopNodeSchema,
  StartNodeSchema,
  NodeTypeSchema,
  NodeStatusSchema,
  EdgeTypeSchema,
  PositionSchema,
  FileReferenceSchema,
  SkillReferenceSchema,
  CustomFieldSchema,
  ConditionSchema,
  SimpleConditionSchema,
  OpenCodeCliNodeConfigSchema,
  ConditionNodeConfigSchema,
  LoopNodeConfigSchema,
  StartNodeConfigSchema,
  type WorkflowInput,
  type WorkflowOutput,
  type StoredWorkflowInput,
  type StoredWorkflowOutput,
} from './schemas.js';
