/**
 * 工作流相关 Zod Schemas
 *
 * 包含 WorkflowSchema、StoredWorkflowSchema、节点/边 Schema 等。
 */

import { z } from 'zod';

import { NODE_TYPES, NODE_STATUS, EDGE_TYPES, OPENCODE_CLI_TIMEOUT } from '../constants/index.js';
import { FilePathSchema, ExecutionModeSchema, SandboxModeSchema } from '../schemas/primitives.js';

// =============================================================================
// Workflow Building Block Schemas
// =============================================================================

export const NodeTypeSchema = z.enum([
  NODE_TYPES.OPENCODE_CLI,
  NODE_TYPES.CONDITION,
  NODE_TYPES.LOOP,
  NODE_TYPES.START,
]);

export const NodeStatusSchema = z.enum([
  NODE_STATUS.IDLE,
  NODE_STATUS.RUNNING,
  NODE_STATUS.SUCCESS,
  NODE_STATUS.ERROR,
  NODE_STATUS.SKIPPED,
]);

export const EdgeTypeSchema = z.enum([
  EDGE_TYPES.NORMAL,
  EDGE_TYPES.CONDITIONAL,
  EDGE_TYPES.LOOP_BODY,
  EDGE_TYPES.LOOP_EXIT,
]);

export const PositionSchema = z.object({
  x: z.number(),
  y: z.number(),
});

export const FileReferenceSchema = z.object({
  path: FilePathSchema,
  description: z.string().max(500).optional(),
  isMedia: z.boolean().optional(),
});

export const SkillReferenceSchema = z.object({
  path: FilePathSchema,
  description: z.string().max(500).optional(),
});

export const CustomFieldSchema = z.object({
  key: z.string().min(1).max(100),
  value: z.string().max(10000),
});

export const ConditionOperatorSchema = z.enum([
  '==',
  '!=',
  '>',
  '<',
  '>=',
  '<=',
  'contains',
  'not_contains',
  'exists',
  'not_exists',
]);

export const ConditionLogicSchema = z.enum(['AND', 'OR']);
export const ConditionModeSchema = z.enum(['simple', 'expression']);

const SimpleConditionBaseSchema = z.object({
  field: z.string().min(1).max(256),
  operator: ConditionOperatorSchema,
  value: z.union([z.string(), z.number(), z.boolean(), z.null()]).optional(),
  logic: ConditionLogicSchema.optional(),
});

export const SimpleConditionSchema = SimpleConditionBaseSchema.extend({
  next: SimpleConditionBaseSchema.optional(),
});

export const ConditionSchema = z.object({
  mode: ConditionModeSchema,
  simple: SimpleConditionSchema.optional(),
  expression: z.string().max(10000).optional(),
});

export const OpenCodeCliNodeConfigSchema = z.object({
  workingDirectory: FilePathSchema.optional(),
  executorImageId: z.string().min(1).max(256).nullable().optional(),
  executionContainerId: z.string().min(1).max(64).nullable().optional(),
  workspaceId: z.string().min(1).max(64).nullable().optional(),
  model: z.string().max(100).optional(),
  timeout: z
    .number()
    .int()
    .min(OPENCODE_CLI_TIMEOUT.MIN_MS)
    .max(OPENCODE_CLI_TIMEOUT.MAX_MS)
    .optional(),
  prompt: z.string().min(1).max(100000),
  fileReferences: z.array(FileReferenceSchema).max(100).optional(),
  skillReferences: z.array(SkillReferenceSchema).max(20).optional(),
  customFields: z.array(CustomFieldSchema).max(50).optional(),
  sessionId: z.string().max(256).optional(),
  inheritSessionId: z.boolean().optional(),
  mode: ExecutionModeSchema.optional(),
  sandbox: SandboxModeSchema.optional(),
  /** MCP 插件 ID 列表，执行时合并写入 .opencode/opencode.json */
  mcpPluginIds: z.array(z.string().min(1).max(64)).max(20).optional(),
  /** 节点级 MCP 插件变量：pluginId -> { varName -> value } */
  mcpPluginVars: z.record(z.string(), z.record(z.string(), z.string().max(10000))).optional(),
});

export const ConditionNodeConfigSchema = z.object({
  condition: ConditionSchema,
  description: z.string().max(500).optional(),
});

export const LoopNodeConfigSchema = z.object({
  loopType: z.enum(['fixed', 'condition']),
  maxIterations: z.number().int().min(1).max(10000).optional(),
  continueCondition: ConditionSchema.optional(),
  iteratorVar: z.string().max(100).optional(),
  maxSafetyIterations: z.number().int().min(1).max(10000).optional(),
});

export const StartNodeConfigSchema = z.object({}).strict();

export const WorkflowEdgeSchema = z.object({
  id: z.string().min(1).max(256),
  source: z.string().min(1).max(256),
  target: z.string().min(1).max(256),
  edgeType: EdgeTypeSchema.optional(),
  condition: ConditionSchema.optional(),
  label: z.string().max(100).optional(),
  priority: z.number().int().min(0).max(1000).optional(),
  type: z.string().max(50).optional(),
});

const WorkflowNodeBaseSchema = {
  id: z.string().min(1).max(256),
  name: z.string().min(1).max(256),
  position: PositionSchema,
};

export const OpenCodeCliNodeSchema = z.object({
  ...WorkflowNodeBaseSchema,
  type: z.literal(NODE_TYPES.OPENCODE_CLI),
  config: OpenCodeCliNodeConfigSchema,
});

export const ConditionNodeSchema = z.object({
  ...WorkflowNodeBaseSchema,
  type: z.literal(NODE_TYPES.CONDITION),
  config: ConditionNodeConfigSchema,
});

export const LoopNodeSchema = z.object({
  ...WorkflowNodeBaseSchema,
  type: z.literal(NODE_TYPES.LOOP),
  config: LoopNodeConfigSchema,
});

export const StartNodeSchema = z.object({
  ...WorkflowNodeBaseSchema,
  type: z.literal(NODE_TYPES.START),
  config: StartNodeConfigSchema,
});

export const WorkflowNodeSchema = z.discriminatedUnion('type', [
  OpenCodeCliNodeSchema,
  ConditionNodeSchema,
  LoopNodeSchema,
  StartNodeSchema,
]);

export const ExecutionWorkspaceSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().max(128).optional(),
});

export const ExecutionContainerSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().min(1).max(128),
  executorImageId: z.string().min(1).max(256).nullable().optional(),
  workspaces: z.array(ExecutionWorkspaceSchema).min(1).max(50),
});

export const WorkflowSchema = z.object({
  id: z.string().min(1).max(256),
  name: z.string().min(1).max(256),
  description: z.string().max(5000).optional(),
  executionContainers: z.array(ExecutionContainerSchema).max(50).optional(),
  nodes: z.array(WorkflowNodeSchema).max(1000),
  edges: z.array(WorkflowEdgeSchema).max(5000),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  version: z.string().max(50).optional(),
});

export type WorkflowInput = z.input<typeof WorkflowSchema>;
export type WorkflowOutput = z.output<typeof WorkflowSchema>;

export const StoredWorkflowSchema = z.object({
  id: z.string().min(1).max(256),
  workflow: WorkflowSchema,
  publishedAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type StoredWorkflowInput = z.input<typeof StoredWorkflowSchema>;
export type StoredWorkflowOutput = z.output<typeof StoredWorkflowSchema>;
