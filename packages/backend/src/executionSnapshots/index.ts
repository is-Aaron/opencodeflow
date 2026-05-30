/**
 * 执行快照模块
 *
 * 独立模块，提供工作流执行结果的持久化快照。
 * 方案 B：元数据 + Payload 分离存储。
 *
 * @see README.md 模块说明
 */

export { default as executionSnapshotsRouter } from './router.js';
export { saveExecutionSnapshot } from './service.js';
export type {
  ExecutionSnapshotMeta,
  ExecutionSnapshotDetail,
  SaveSnapshotParams,
} from './types.js';
