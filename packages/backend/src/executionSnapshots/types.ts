/**
 * 执行快照模块类型定义
 *
 * 方案 B：元数据 + Payload 分离
 */

/** 执行快照元数据（列表用） */
export interface ExecutionSnapshotMeta {
  id: string;
  workflowId: string | null;
  workflowName: string;
  source: string;
  success: boolean;
  totalDurationMs: number;
  executedNodes: string[];
  failedNodes: string[];
  skippedNodes: string[];
  startNodeId: string | null;
  startedAt: string;
  finishedAt: string;
}

/** 执行快照详情（含完整 context） */
export interface ExecutionSnapshotDetail extends ExecutionSnapshotMeta {
  context: Record<string, unknown>;
}

/** DB 层写入参数（内部使用） */
export interface SaveSnapshotInput {
  id: string;
  workflowId: string | null;
  workflowName: string;
  source: string;
  success: boolean;
  totalDurationMs: number;
  executedNodes: string[];
  failedNodes: string[];
  skippedNodes: string[];
  startNodeId: string | null;
  startedAt: string;
  finishedAt: string;
  context: Record<string, unknown>;
}

/** 调用方保存参数（需与 ExecutionResult 配合） */
export interface SaveSnapshotParams {
  executionId: string;
  workflowId: string | null;
  workflowName: string;
  source?: string;
  startNodeId?: string | null;
  startedAt: string;
  result: import('@workspace/shared/workflow').ExecutionResult;
  /** 流式事件中已序列化的 context，传入时优先使用（避免重复序列化） */
  contextPreSerialized?: Record<string, unknown>;
}
