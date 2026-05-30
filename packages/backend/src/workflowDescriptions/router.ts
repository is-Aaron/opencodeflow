/**
 * 工作流描述列表 — 路由
 *
 * 挂载路径：/api/workflow-descriptions
 */

import { Router } from 'express';

import { listWorkflowDescriptions } from './controller.js';

const router: Router = Router();

router.get('/', listWorkflowDescriptions);

export default router;
