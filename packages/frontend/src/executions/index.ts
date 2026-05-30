/**
 * 执行状态模块 (Executions)
 *
 * - **`api.ts`**：`GET /executions/running` 封装；实际轮询在 **`../contexts/RunningExecutionsContext.tsx`** 的 `RunningExecutionsProvider`
 * - **`RunningExecutions.tsx`**：可选组合 `executionSnapshot` 历史段（`showHistory`）；「正在运行」列表读上述 Context
 * - **历史快照**：独立模块 `executionSnapshot/`（查询 + 详情 + 只读画布），此处 re-export 以保持兼容
 */

export {
  RunningExecutionsProvider,
  useRunningExecutionsData,
} from '../contexts/RunningExecutionsContext';
export type { RunningExecutionsContextValue } from '../contexts/RunningExecutionsContext';
export { RunningExecutions } from './RunningExecutions';
export { getRunningExecutions } from './api';
export type { RunningExecution, ExecutionSource } from './types';

export {
  ExecutionDetailView,
  ExecutionSnapshotCanvasView,
  formatDuration,
  formatDatetime,
  listExecutionSnapshots,
  getExecutionSnapshotById,
  isAbortError,
  type SnapshotCanvasLayoutState,
  type ListSnapshotsParams,
  type ListSnapshotsResult,
  type ExecutionSnapshotMeta,
  type ExecutionSnapshotDetail,
  type ExecutionSnapshotContext,
  type NodeExecutionResultSnapshot,
  parseNodeResultFromSnapshot,
  deriveNodeStatusForSnapshot,
  applySnapshotExecutionToNodes,
} from '../executionSnapshot';
