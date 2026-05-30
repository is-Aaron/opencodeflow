/**
 * 工作流 API 路由 (RESTful)
 *
 * - CRUD：列表、详情、发布、更新、恢复、删除
 * - 执行：execute/stream（流式，编辑器）、/:id/jobs（异步，API 调用）
 * - 子资源：workspaces、executors、containers、jobs、executions、versions
 */

import { Router } from 'express';

import {
  ensureWorkspaceHandler,
  warmExecutorHandler,
  runWorkflowStreamHandler,
  updateExecutionStatusHandler,
  reinitializeWorkspaceHandler,
  recreateContainerHandler,
  prepareMergeWorkspaceHandler,
} from '../controllers/workflow/workflowController.js';
import {
  listWorkflows,
  getWorkflow,
  publishWorkflow,
  updateWorkflow,
  restoreWorkflow,
  deleteWorkflow,
  runWorkflowByIdAsyncHandler,
  getJobStatusHandler,
} from '../controllers/workflow/workflowCrudController.js';
import {
  createVersion,
  listVersions,
  deleteVersion,
} from '../controllers/workflowVersionController.js';

import type { Request, Response, NextFunction } from 'express';

const router: Router = Router();

// 版本 controller 适配器（从路径参数注入 workflowId）
const listVersionsAdapter = (req: Request, res: Response, next: NextFunction): void => {
  (req.query as Record<string, string>).workflowId = req.params.id ?? '';
  listVersions(req, res, next);
};
const createVersionAdapter = (req: Request, res: Response, next: NextFunction): void => {
  if (!req.body) req.body = {};
  req.body.workflowId = req.params.id ?? '';
  createVersion(req, res, next);
};
const deleteVersionAdapter = (req: Request, res: Response, next: NextFunction): void => {
  req.params.workflowId = req.params.id ?? '';
  deleteVersion(req, res, next);
};

// 执行（流式，供编辑器使用；同步执行已移除，仅支持异步 POST /:id/jobs）
router.post('/execute/stream', runWorkflowStreamHandler);
router.patch('/executions/:executionId', updateExecutionStatusHandler);

// 子资源（workspaces、executors、containers）
router.post('/workspaces/ensure', ensureWorkspaceHandler);
router.post('/workspaces/merge/prepare', prepareMergeWorkspaceHandler);
router.post('/executors/warm', warmExecutorHandler);
router.post('/workspaces/reinitialize', reinitializeWorkspaceHandler);
router.post('/containers/recreate', recreateContainerHandler);

// Jobs（异步任务）
router.get('/jobs/:jobId', getJobStatusHandler);

// CRUD
router.get('/', listWorkflows);
router.post('/', publishWorkflow);
router.get('/:id', getWorkflow);
router.put('/:id', updateWorkflow);
router.delete('/:id', deleteWorkflow);

// 版本与执行
router.post('/:id/versions/restore', restoreWorkflow);
router.post('/:id/jobs', runWorkflowByIdAsyncHandler);

// 版本历史（嵌套资源）
router.get('/:id/versions', listVersionsAdapter);
router.post('/:id/versions', createVersionAdapter);
router.delete('/:id/versions/:versionId', deleteVersionAdapter);

export default router;
