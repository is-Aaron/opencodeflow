/**
 * 执行状态模块 (Executions)
 *
 * 独立模块，追踪正在执行的工作流（手动触发）。
 * 供 workflow 模块在执行前后注册/注销。
 *
 * 模块边界：
 * - 本模块**被** workflow 依赖（调用 register/unregister）
 * - 本模块**不依赖** workflow
 */

export * from './types.js';
export {
  registerExecution,
  unregisterExecution,
  updateExecution,
  getExecution,
  getRunningExecutions,
  cleanupStaleExecutions,
} from './registry.js';
export type { RegisterExecutionOptions } from './registry.js';
export { startExecutionCleanup, stopExecutionCleanup } from './cleanup.js';
export type { CleanupOptions } from './cleanup.js';
export { getRunningExecutionsHandler } from './controller.js';
export { default as executionsRouter } from './router.js';
