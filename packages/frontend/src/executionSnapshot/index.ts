/**
 * 执行历史快照（独立模块）
 *
 * 职责边界：
 * - 查询 /api/executions/snapshots（列表、详情）
 * - 详情 UI：摘要、节点结果列表、只读画布 + 与运行时一致的节点详情面板
 * - 快照 context 与画布节点合并（snapshotNodeResult）
 *
 * 样式：全局 `styles/executionHistoryShared.css`（Execution History 页、弹窗与编辑器共用，由 App / 编辑器入口引入）
 *
 * 依赖：共享工作流类型、workflowSerializers、编辑器节点组件、NodeResultPanel（展示层复用）
 */

export { ExecutionDetailView } from './ExecutionDetailView';
export {
  ExecutionSnapshotCanvasView,
  type SnapshotCanvasLayoutState,
} from './ExecutionSnapshotCanvasView';
export { formatDuration, formatDatetime } from './format';
export {
  listExecutionSnapshots,
  getExecutionSnapshotById,
  isAbortError,
  type ListSnapshotsParams,
  type ListSnapshotsResult,
} from './api';
export {
  parseNodeResultFromSnapshot,
  deriveNodeStatusForSnapshot,
  applySnapshotExecutionToNodes,
} from './snapshotNodeResult';
export type {
  ExecutionSnapshotMeta,
  ExecutionSnapshotDetail,
  ExecutionSnapshotContext,
  NodeExecutionResultSnapshot,
} from './types';
