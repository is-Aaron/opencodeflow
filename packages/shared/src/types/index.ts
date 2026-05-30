/**
 * Shared Type Definitions
 *
 * This module contains all shared types used across frontend and backend.
 * These types define the contract for API requests, responses, and domain models.
 */

import type {
  ErrorCode,
  ExecutionMode,
  SandboxMode,
  NodeType,
  NodeStatus,
  EdgeType,
} from '../constants/index.js';
import type { Brand, Workflow } from '../workflow/index.js';

// =============================================================================
// API Request Types
// =============================================================================

/** 方案 D：execute 时附带的活跃工作流快照 */
export interface ExecuteMetadataActiveWorkflow {
  id: string;
  name: string;
  workflow: Workflow;
}

/**
 * Execute OpenCode CLI command request
 */
export interface ExecuteRequest {
  /** Prompt/instruction for the CLI */
  prompt: string;
  /** Working directory */
  cwd?: string;
  /** Timeout in milliseconds */
  timeout?: number;
  /** AI model to use */
  model?: string;
  /** Enable streaming output */
  stream?: boolean;
  /** Session ID for context reuse */
  sessionId?: string;
  /** Execution mode: plan or ask */
  mode?: ExecutionMode;
  /** Workspace path */
  workspace?: string;
  /** Custom headers */
  headers?: string[];
  /** Sandbox mode */
  sandbox?: SandboxMode;
  /** 执行器镜像 ID（来自 executor_images），未设置时使用系统默认 */
  executorImageId?: string;
  /** 工作流 ID，用于按工作流隔离执行器容器（继续对话等沿用同一容器） */
  workflowId?: string;
  /** 执行容器 ID，用于绑定工作流的执行容器 */
  executionContainerId?: string;
  /** MCP 插件 ID 列表，写入 .opencode/opencode.json 的 mcp 字段 */
  mcpPluginIds?: string[];
  /** MCP 插件变量：pluginId -> { varName -> value }，用于 ${VAR} 占位符 */
  mcpPluginVars?: Record<string, Record<string, string>>;
  /** 方案 D：clientId + 发送时的活跃工作流快照，供 get_active_workflow 使用 */
  metadata?: {
    clientId: string;
    activeWorkflow?: ExecuteMetadataActiveWorkflow | null;
  };
}

/**
 * Get sessions request
 */
export interface GetSessionsRequest {
  limit?: number;
}

/**
 * Cancel execution request
 */
export interface CancelExecutionRequest {
  /** Execution context ID */
  contextId: string;
}

// =============================================================================
// API Response Types
// =============================================================================

/**
 * Standard API response format
 */
export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: {
    message: string;
    code: ErrorCode;
    details?: string;
  };
  requestId?: string;
}

/**
 * Execute command response
 */
export interface ExecuteResponse {
  success: boolean;
  stdout: string;
  stderr: string;
  exitCode: number;
  modifiedFiles?: string[];
  sessionId?: string;
  /** Execution context ID for cancellation */
  contextId?: string;
  /** Execution duration in milliseconds */
  duration?: number;
}

/**
 * Cancel execution response
 */
export interface CancelResponse {
  cancelled: boolean;
  contextId: string;
}

/**
 * Session record
 */
export interface SessionRecord {
  sessionId: string;
  prompt: string;
  createdAt: string;
  lastUsedAt: string;
  model?: string;
  usageCount: number;
}

/**
 * Sessions list response
 */
export interface SessionsResponse {
  sessions: SessionRecord[];
  count: number;
}

/**
 * Session statistics
 */
export interface SessionStats {
  total: number;
  recentCount: number;
  mostUsedModel?: string;
}

/**
 * Usage statistics
 */
export interface UsageStats {
  totalCalls: number;
  callsToday: number;
  callsThisMonth: number;
  lastCall: string;
  rateLimit: {
    limit: number;
    remaining: number;
    resetAt: string;
  };
}

// =============================================================================
// Workflow Types (re-exported from workflow module)
// =============================================================================

export type {
  Workflow,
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
} from '../workflow/index.js';

export {
  isSchedulableWorkflow,
  isOpenCodeCliNode,
  isConditionNode,
  isLoopNode,
  isStartNode,
} from '../workflow/index.js';

// =============================================================================
// Skill Types
// =============================================================================

/**
 * Skill file metadata
 */
export interface SkillFile {
  /** Relative path within the skill folder */
  path: string;
  /** File size in bytes */
  size: number;
}

/**
 * Skill (server-side storage)
 *
 * id = name = 文件夹名，与 OpenCode Skill 目录结构一致。
 */
export interface Skill {
  /** Skill 文件夹名（= name，与 OpenCode Skill 标准一致） */
  id: string;
  /** Skill name (from SKILL.md frontmatter) */
  name: string;
  /** Skill description (from SKILL.md frontmatter) */
  description: string;
  /** List of files in the skill */
  files: SkillFile[];
  /** First published timestamp */
  publishedAt: string;
  /** Last updated timestamp */
  updatedAt: string;
}

// =============================================================================
// Browse Types
// =============================================================================

/**
 * File system browse entry
 */
export interface BrowseEntry {
  /** Entry name (file or directory name) */
  name: string;
  /** Relative path from workspace root */
  path: string;
  /** Entry type */
  type: 'file' | 'directory';
}

/**
 * Browse response
 */
export interface BrowseResponse {
  /** List of matching entries */
  entries: BrowseEntry[];
  /** Base path used for browsing */
  basePath: string;
}

// =============================================================================
// Utility Types
// =============================================================================

/**
 * Make all properties of T optional deeply
 */
export type DeepPartial<T> = {
  [P in keyof T]?: T[P] extends object ? DeepPartial<T[P]> : T[P];
};

/**
 * Make all properties of T required deeply
 */
export type DeepRequired<T> = {
  [P in keyof T]-?: T[P] extends object ? DeepRequired<T[P]> : T[P];
};

/**
 * Extract the type of array elements
 */
export type ArrayElement<T> = T extends readonly (infer U)[] ? U : never;

/** Branded ID types for type safety */
export type NodeId = Brand<string, 'NodeId'>;
export type SessionId = Brand<string, 'SessionId'>;
export type ContextId = Brand<string, 'ContextId'>;

// Re-export constant types
export type { ErrorCode, ExecutionMode, SandboxMode, NodeType, NodeStatus, EdgeType };

// MCP Plugin types
export type {
  McpPlugin,
  McpServerConfig,
  McpPluginServerConfig,
  McpRequiredVariable,
} from './mcpPlugin.js';
