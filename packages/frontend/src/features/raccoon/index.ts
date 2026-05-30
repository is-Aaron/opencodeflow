/**
 * Raccoon 工作流生成模块
 *
 * Robot 与用户对话澄清需求后，通过 MCP load_workflow 工具将工作流推送到前端。
 * - Create 模式：Import / Merge / Dismiss
 * - Replace 模式：画布匹配时 Replace / Dismiss；不匹配时提示目标 URL，仅 Dismiss
 *
 * 模块组成：
 * - store: 待处理工作流状态
 * - useWorkflowEventsSSE: SSE 订阅 hook
 * - useRaccoonImportOffCanvas / RaccoonWorkflowActionHandler: 非画布页 Import 处理
 * - RaccoonWorkflowBanner: 推送横幅 UI
 */

export { useRaccoonWorkflowStore } from './store';
export type { RaccoonWorkflowAction } from './store';

export { useWorkflowEventsSSE } from './useWorkflowEventsSSE';
export {
  useRaccoonImportOffCanvas,
  RaccoonWorkflowActionHandler,
} from './useRaccoonImportOffCanvas';

export { RaccoonWorkflowBanner } from './components/RaccoonWorkflowBanner';
