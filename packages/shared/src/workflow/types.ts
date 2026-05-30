/**
 * 工作流相关类型定义
 *
 * 包含 Workflow、StoredWorkflow、节点/边类型、执行上下文等。
 */

import { generateId } from '../idGenerator.js';

import type { ExecutionMode, SandboxMode, EdgeType } from '../constants/index.js';

// =============================================================================
// Workflow Building Blocks
// =============================================================================

export interface FileReference {
  path: string;
  description?: string;
  isMedia?: boolean;
}

export interface CustomField {
  key: string;
  value: string;
}

export interface SkillReference {
  path: string;
  description?: string;
}

export interface Position {
  x: number;
  y: number;
}

export type ConditionOperator =
  | '=='
  | '!='
  | '>'
  | '<'
  | '>='
  | '<='
  | 'contains'
  | 'not_contains'
  | 'exists'
  | 'not_exists';

export type ConditionLogic = 'AND' | 'OR';

export type ConditionMode = 'simple' | 'expression';

export type ConditionValue = string | number | boolean | null | undefined;

export interface SimpleCondition {
  field: string;
  operator: ConditionOperator;
  value: ConditionValue;
  logic?: ConditionLogic;
  next?: SimpleCondition;
}

export interface Condition {
  mode: ConditionMode;
  simple?: SimpleCondition;
  expression?: string;
}

export type LoopType = 'fixed' | 'condition';

export type VariableValue =
  | string
  | number
  | boolean
  | null
  | undefined
  | VariableValue[]
  | { [key: string]: VariableValue };

export interface LogEntry {
  level: string;
  message: string;
  timestamp: string;
  data?: Record<string, VariableValue>;
}

export interface NodeExecutionResult {
  success: boolean;
  stdout: string;
  stderr: string;
  exitCode: number;
  modifiedFiles?: string[];
  duration?: number;
  sessionId?: string;
  /** 实际执行时的工作目录（resolveWorkspacePath 结果），供继续对话时沿用 */
  cwd?: string;
  variables?: Record<string, VariableValue>;
  iterationResults?: NodeExecutionResult[];
  logs?: LogEntry[];
  /** OpenCode 节点执行时的完整 prompt，供 response 生成使用 */
  prompt?: string;
}

// =============================================================================
// Workflow Node & Edge Types
// =============================================================================

export interface WorkflowEdge {
  id: string;
  source: string;
  target: string;
  edgeType?: EdgeType;
  condition?: Condition;
  label?: string;
  priority?: number;
  type?: string;
}

export interface BaseNode {
  id: string;
  name: string;
  position: Position;
}

export interface OpenCodeCliNodeConfig {
  workingDirectory?: string;
  executorImageId?: string | null;
  executionContainerId?: string | null;
  workspaceId?: string | null;
  model?: string;
  timeout?: number;
  prompt: string;
  fileReferences?: FileReference[];
  skillReferences?: SkillReference[];
  customFields?: CustomField[];
  sessionId?: string;
  inheritSessionId?: boolean;
  mode?: ExecutionMode;
  sandbox?: SandboxMode;
  mcpPluginIds?: string[];
  mcpPluginVars?: Record<string, Record<string, string>>;
}

export interface ConditionNodeConfig {
  condition: Condition;
  description?: string;
}

export interface LoopNodeConfig {
  loopType: LoopType;
  maxIterations?: number;
  continueCondition?: Condition;
  iteratorVar?: string;
  maxSafetyIterations?: number;
}

export type StartNodeConfig = Record<string, never>;

export type NodeConfig =
  | OpenCodeCliNodeConfig
  | ConditionNodeConfig
  | LoopNodeConfig
  | StartNodeConfig;

export interface OpenCodeCliNode extends BaseNode {
  type: 'opencodeCli';
  config: OpenCodeCliNodeConfig;
}

export interface ConditionNode extends BaseNode {
  type: 'condition';
  config: ConditionNodeConfig;
}

export interface LoopNode extends BaseNode {
  type: 'loop';
  config: LoopNodeConfig;
}

export interface StartNode extends BaseNode {
  type: 'start';
  config: StartNodeConfig;
}

export type WorkflowNode = OpenCodeCliNode | ConditionNode | LoopNode | StartNode;

// =============================================================================
// Execution Container & Workspace (设计 B：容器与工作空间分离)
// =============================================================================

/** 执行容器下的工作空间 */
export interface ExecutionWorkspace {
  /** 唯一 ID（默认 workdir 或自动生成 ws-xxx），用于宿主机路径、API */
  id: string;
  /** 展示名称（用户可编辑），留空时显示 id */
  name?: string;
}

/** 工作流的执行容器：一个工作流对应多个执行容器，每个容器有多个工作空间 */
export interface ExecutionContainer {
  /** 唯一 ID（自动生成），用于 API、路径 */
  id: string;
  /** 展示名称（用户可编辑） */
  name: string;
  /** 执行器镜像 ID（来自 executor_images 表），未设置时使用系统默认 */
  executorImageId?: string | null;
  /** 该容器下的工作空间列表 */
  workspaces: ExecutionWorkspace[];
}

// =============================================================================
// Workflow Models
// =============================================================================

export interface Workflow {
  id: string;
  name: string;
  description?: string;
  /** 执行容器列表：工作流 → 多个执行容器 → 每容器多个工作空间 */
  executionContainers?: ExecutionContainer[];
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
  createdAt: string;
  updatedAt: string;
  version?: string;
}

/** 持久化工作流（含 workflow 与元数据） */
export interface StoredWorkflow {
  id: string;
  workflow: Workflow;
  publishedAt: string;
  updatedAt: string;
}

// =============================================================================
// Workflow Execution Types
// =============================================================================

export interface LoopState {
  nodeId: string;
  currentIteration: number;
  maxIterations?: number;
  shouldContinue: boolean;
  results: NodeExecutionResult[];
  startTime?: number;
}

export interface ExecutionContext {
  variables: Map<string, VariableValue>;
  nodeResults: Map<string, NodeExecutionResult>;
  loopStates: Map<string, LoopState>;
  sessions: Map<string, string>;
}

export interface DependencyEdge {
  target: string;
  edgeType?: EdgeType;
  condition?: Condition;
}

export type DependencyGraph = Map<string, DependencyEdge[]>;

export interface ExecutionPlan {
  levels: string[][];
}

export interface ExecutionResult {
  success: boolean;
  executedNodes: string[];
  failedNodes: string[];
  skippedNodes: string[];
  totalDuration: number;
  context: ExecutionContext;
}

// =============================================================================
// Brand Types
// =============================================================================

export type Brand<T, B> = T & { __brand: B };
export type WorkflowId = Brand<string, 'WorkflowId'>;

// =============================================================================
// Type Guards & Utilities
// =============================================================================

export function isOpenCodeCliNode(node: WorkflowNode): node is OpenCodeCliNode {
  return node.type === 'opencodeCli';
}
export function isConditionNode(node: WorkflowNode): node is ConditionNode {
  return node.type === 'condition';
}
export function isLoopNode(node: WorkflowNode): node is LoopNode {
  return node.type === 'loop';
}
export function isStartNode(node: WorkflowNode): node is StartNode {
  return node.type === 'start';
}

export function isSchedulableWorkflow(workflow: Workflow): { ok: boolean; reason?: string } {
  const hasOpenCodeCli = workflow.nodes.some((n) => n.type === 'opencodeCli');
  if (!hasOpenCodeCli) {
    return { ok: false, reason: 'Workflow has no executable opencodeCli nodes' };
  }
  return { ok: true };
}

/** 默认工作空间 ID（对应镜像 WORKDIR，Docker 术语） */
export const DEFAULT_WORKSPACE_ID = 'workdir';

/** 获取工作流的第一个执行容器（默认容器） */
export function getDefaultExecutionContainer(workflow: Workflow): ExecutionContainer | undefined {
  const containers = workflow.executionContainers;
  if (!containers || containers.length === 0) return undefined;
  return containers[0];
}

/** 创建默认执行容器结构（含一个 workdir 工作空间，对应镜像 WORKDIR） */
export function createDefaultExecutionContainer(): ExecutionContainer {
  const id = generateId('container');
  return {
    id,
    name: 'default',
    workspaces: [{ id: DEFAULT_WORKSPACE_ID, name: 'Workdir' }],
  };
}
