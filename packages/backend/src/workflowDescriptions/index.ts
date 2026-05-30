/**
 * 工作流描述列表 API（独立模块）
 *
 * - GET /api/workflow-descriptions — 返回 id、name、description、publishedAt、updatedAt（表列，见 repository 注释）
 * - 仅查询数据库列，不解析 workflows.payload，便于列表/路由场景
 *
 * 完全卸载步骤：
 * 1. 删除本目录 packages/backend/src/workflowDescriptions/
 * 2. 在 routes/index.ts 中移除 workflowDescriptionsRouter 的 import 与 router.use 行
 */

export { default as workflowDescriptionsRouter } from './router.js';
