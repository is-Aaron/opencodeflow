/**
 * 执行状态（运行中）— 类型定义
 *
 * 历史快照类型见 `executionSnapshot/types.ts`
 */

export type ExecutionSource = 'manual';

export interface RunningExecution {
  id: string;
  source: ExecutionSource;
  workflowName: string;
  startedAt: string;
  currentNodeName?: string;
}
