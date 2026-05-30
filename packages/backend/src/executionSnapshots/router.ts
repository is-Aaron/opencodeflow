/**
 * 执行快照路由
 *
 * 挂载于 /api/executions/snapshots
 * GET /     - 分页列表
 * GET /:id  - 详情
 */

import { Router } from 'express';

import { listHandler, getByIdHandler } from './controller.js';

const router: Router = Router();

router.get('/', listHandler);
router.get('/:id', getByIdHandler);

export default router;
