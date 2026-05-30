/**
 * 执行记录类型
 * 用于实时追踪正在执行的工作流（手动触发）
 */

export type ExecutionSource = 'manual';

export interface RunningExecution {
  id: string;
  source: ExecutionSource;
  workflowName: string;
  startedAt: string; // ISO 8601
  /** 当前执行的节点名称，流式执行时可更新 */
  currentNodeName?: string;
}
