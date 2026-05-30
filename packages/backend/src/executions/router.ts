/**
 * 执行状态路由
 *
 * 挂载于 /api/executions
 * - /running       - 正在执行的工作流
 * - /snapshots/*   - 执行快照（由 executionSnapshots 模块提供）
 */

import { Router } from 'express';

import { executionSnapshotsRouter } from '../executionSnapshots/index.js';

import { getRunningExecutionsHandler } from './controller.js';

const router: Router = Router();

router.get('/running', getRunningExecutionsHandler);
router.use('/snapshots', executionSnapshotsRouter);

export default router;
