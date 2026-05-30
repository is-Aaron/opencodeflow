/**
 * 执行历史快照 — 领域类型（与后端 execution_snapshots / payload 对齐）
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

/** 快照中的 context 结构（Map 序列化后为 Record） */
export interface ExecutionSnapshotContext {
  nodeResults?: Record<string, NodeExecutionResultSnapshot>;
  loopStates?: Record<string, unknown>;
  sessions?: Record<string, string>;
  variables?: Record<string, unknown>;
}

/** 执行快照详情（含完整 context） */
export interface ExecutionSnapshotDetail extends ExecutionSnapshotMeta {
  context: ExecutionSnapshotContext;
}

/** 节点执行结果快照 */
export interface NodeExecutionResultSnapshot {
  success: boolean;
  stdout?: string;
  stderr?: string;
  exitCode?: number;
  duration?: number;
  modifiedFiles?: string[];
  sessionId?: string;
  logs?: Array<{ level?: string; message?: string }>;
}
