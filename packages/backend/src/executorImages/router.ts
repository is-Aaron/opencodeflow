/**
 * 执行器镜像 API 路由
 *
 * 挂载于 /api/executor-images
 */

import { Router } from 'express';

import {
  listExecutorImages,
  getExecutorImage,
  createExecutorImage,
  updateExecutorImage,
  deleteExecutorImage,
  getExecutorImageStatus,
  pullExecutorImage,
  pullExecutorImageStream,
  probeExecutorImagePath,
} from './controller.js';

const router: Router = Router();

// 集合级路由
router.get('/', listExecutorImages);
router.post('/', createExecutorImage);

// 资源级子路径（须在 /:id 之前，否则 status、sync 会被当成 id）
router.get('/:id/status', getExecutorImageStatus);
router.get('/:id/sync/stream', pullExecutorImageStream);
router.post('/:id/sync', pullExecutorImage);
router.get('/:id/health', probeExecutorImagePath);

// 资源级路由
router.get('/:id', getExecutorImage);
router.put('/:id', updateExecutorImage);
router.delete('/:id', deleteExecutorImage);

export default router;
