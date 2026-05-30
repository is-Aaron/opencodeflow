/**
 * Shared Zod Schemas
 *
 * This module contains all shared validation schemas used across frontend and backend.
 * Using Zod allows runtime validation with TypeScript type inference.
 */

import { z } from 'zod';

import { API_CONFIG, OPENCODE_CLI_TIMEOUT } from '../constants/index.js';

import { FilePathSchema, ExecutionModeSchema, SandboxModeSchema } from './primitives.js';

// =============================================================================
// Common Schemas
// =============================================================================

/**
 * Non-empty string schema
 */
export const NonEmptyStringSchema = z.string().min(1, 'String cannot be empty');

/**
 * Optional string that defaults to undefined if empty
 */
export const OptionalStringSchema = z
  .string()
  .optional()
  .transform((val) => val || undefined);

/**
 * Positive integer schema
 */
export const PositiveIntSchema = z.number().int().positive();

/**
 * Non-negative integer schema
 */
export const NonNegativeIntSchema = z.number().int().nonnegative();

/**
 * URL schema
 */
export const UrlSchema = z.string().url();

export { FilePathSchema, ExecutionModeSchema, SandboxModeSchema } from './primitives.js';

// =============================================================================
// Execute Request Schema
// =============================================================================

/**
 * Execute request validation schema
 */
export const ExecuteRequestSchema = z.object({
  prompt: z
    .string()
    .min(1, 'Prompt is required')
    .max(100000, 'Prompt cannot exceed 100,000 characters'),

  cwd: FilePathSchema.optional(),

  timeout: z
    .number()
    .int()
    .min(OPENCODE_CLI_TIMEOUT.MIN_MS, 'Timeout must be at least 1 second')
    .max(OPENCODE_CLI_TIMEOUT.MAX_MS, 'Timeout cannot exceed 1 hour')
    .default(OPENCODE_CLI_TIMEOUT.DEFAULT_MS),

  model: z.string().min(1).max(100).optional(),

  stream: z.boolean().default(false),

  sessionId: z.string().min(1).max(256).optional(),

  mode: ExecutionModeSchema.optional(),

  workspace: FilePathSchema.optional(),

  headers: z.array(z.string().max(1000)).max(20).optional(),

  sandbox: SandboxModeSchema.optional(),

  executorImageId: z.string().min(1).max(256).optional(),

  workflowId: z.string().min(1).max(256).optional(),

  /** 执行容器 ID，用于绑定工作流的执行容器 */
  executionContainerId: z.string().min(1).max(64).optional(),

  /** MCP 插件 ID 列表，写入 .opencode/opencode.json 的 mcp 字段 */
  mcpPluginIds: z.array(z.string().min(1).max(64)).max(20).optional(),

  /** MCP 插件变量：pluginId -> { varName -> value }，用于 \${VAR} 占位符 */
  mcpPluginVars: z.record(z.string().min(1).max(64), z.record(z.string(), z.string())).optional(),

  metadata: z
    .object({
      clientId: z.string().min(1).max(256),
      activeWorkflow: z
        .object({
          id: z.string().min(1).max(256),
          name: z.string().max(256),
          workflow: z.unknown(),
        })
        .nullable()
        .optional(),
    })
    .optional(),
});

export type ExecuteRequestInput = z.input<typeof ExecuteRequestSchema>;
export type ExecuteRequestOutput = z.output<typeof ExecuteRequestSchema>;

// =============================================================================
// Cancel Execution Request Schema
// =============================================================================

/**
 * Cancel execution request schema
 */
export const CancelExecutionRequestSchema = z.object({
  contextId: z
    .string()
    .min(1, 'Context ID is required')
    .max(256, 'Context ID cannot exceed 256 characters'),
});

export type CancelExecutionRequestInput = z.input<typeof CancelExecutionRequestSchema>;
export type CancelExecutionRequestOutput = z.output<typeof CancelExecutionRequestSchema>;

// =============================================================================
// Get Sessions Request Schema
// =============================================================================

/**
 * Get sessions request schema
 */
export const GetSessionsRequestSchema = z.object({
  limit: z
    .number()
    .int()
    .min(1)
    .max(API_CONFIG.MAX_PAGE_LIMIT)
    .default(API_CONFIG.DEFAULT_PAGE_LIMIT),
});

export type GetSessionsRequestInput = z.input<typeof GetSessionsRequestSchema>;
export type GetSessionsRequestOutput = z.output<typeof GetSessionsRequestSchema>;

// =============================================================================
// Pagination Schema
// =============================================================================

/**
 * Pagination request schema
 */
export const PaginationSchema = z.object({
  page: z.number().int().min(1).default(1),

  limit: z
    .number()
    .int()
    .min(1)
    .max(API_CONFIG.MAX_PAGE_LIMIT)
    .default(API_CONFIG.DEFAULT_PAGE_LIMIT),

  sortBy: z.string().optional(),

  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});

export type PaginationInput = z.input<typeof PaginationSchema>;
export type PaginationOutput = z.output<typeof PaginationSchema>;

// =============================================================================
// Workflow Schemas (re-exported from workflow module)
// =============================================================================

export {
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
  WorkflowEdgeSchema,
  OpenCodeCliNodeSchema,
  ConditionNodeSchema,
  LoopNodeSchema,
  StartNodeSchema,
  WorkflowNodeSchema,
  WorkflowSchema,
  StoredWorkflowSchema,
  type WorkflowInput,
  type WorkflowOutput,
  type StoredWorkflowInput,
  type StoredWorkflowOutput,
} from '../workflow/index.js';

// =============================================================================
// Browse Request Schema
// =============================================================================

/**
 * Browse file system request schema
 */
export const BrowseRequestSchema = z.object({
  path: z.string().max(4096).default(''),
  type: z.enum(['dir', 'file', 'all']).default('all'),
  limit: z.number().int().min(1).max(200).default(50),
  basePath: z.string().max(4096).optional(),
});

export type BrowseRequestInput = z.input<typeof BrowseRequestSchema>;
export type BrowseRequestOutput = z.output<typeof BrowseRequestSchema>;

/**
 * Create directory request schema
 */
export const MkdirRequestSchema = z.object({
  path: z.string().min(1).max(4096),
  basePath: z.string().max(4096).optional(),
});

export type MkdirRequestInput = z.input<typeof MkdirRequestSchema>;
export type MkdirRequestOutput = z.output<typeof MkdirRequestSchema>;

/**
 * Copy workspace request schema (for merge/import workflows)
 */
export const CopyWorkspaceRequestSchema = z.object({
  sourceWorkflow: z.object({
    id: z.string().min(1).max(256),
  }),
  targetWorkspace: z.string().max(4096).optional(),
  newWorkflowId: z.string().min(1).max(256),
});

export type CopyWorkspaceRequestInput = z.input<typeof CopyWorkspaceRequestSchema>;
export type CopyWorkspaceRequestOutput = z.output<typeof CopyWorkspaceRequestSchema>;

// =============================================================================
// Utility Schemas
// =============================================================================

/**
 * ID parameter schema
 */
export const IdParamSchema = z.object({
  id: z.string().min(1).max(256),
});

/**
 * Session ID parameter schema
 */
export const SessionIdParamSchema = z.object({
  sessionId: z.string().min(1).max(256),
});
