/**
 * 执行器镜像 - HTTP 控制器
 *
 * 提供镜像的 CRUD 接口，独立于工作流编排
 */

import { generateId } from '@workspace/shared';

import { getPool } from '../db/index.js';
import logger from '../utils/logger.js';
import {
  sendSuccess,
  sendNotFoundError,
  sendValidationError,
  sendError,
} from '../utils/response.js';
import { clearExecutorContainerCacheForImage } from '../workflow/index.js';

import * as db from './db.js';
import * as dockerImage from './dockerImage.js';

import type { ExecutorImage, ExecutorImageCreate } from './types.js';
import type { Request, Response, NextFunction } from 'express';

/**
 * Docker 镜像引用格式（OCI/Docker 兼容）
 * - repository 或 repository:tag
 * - [registry[:port]/]repository[:tag]
 * - repository@sha256:hex 或 repository@sha512:hex（digest）
 */
const IMAGE_REF_REGEX =
  /^([a-zA-Z0-9][a-zA-Z0-9.-]*(?::[0-9]+)?\/)?[a-zA-Z0-9][a-zA-Z0-9._-]*(?:\/[a-zA-Z0-9][a-zA-Z0-9._-]*)*(?::[a-zA-Z0-9._-]+)?(?:@(?:sha256|sha512):[a-f0-9]{64,})?$/;

function isValidImageRef(ref: string): boolean {
  if (!ref || typeof ref !== 'string') return false;
  const trimmed = ref.trim();
  return trimmed.length >= 2 && trimmed.length <= 500 && IMAGE_REF_REGEX.test(trimmed);
}

export async function listExecutorImages(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const pool = getPool();
    if (!pool) {
      sendValidationError(res, 'Database not configured');
      return;
    }

    const includeStatus = req.query?.includeStatus === '1' || req.query?.includeStatus === 'true';
    const images = await db.findAll(pool);

    if (includeStatus && images.length > 0) {
      const imagesWithStatus = await Promise.all(
        images.map(async (img) => {
          const { status, error } = await dockerImage.checkImageStatus(img.imageRef);
          return { ...img, imageStatus: status, imageStatusError: error };
        })
      );
      sendSuccess(res, { images: imagesWithStatus, count: imagesWithStatus.length });
    } else {
      sendSuccess(res, { images, count: images.length });
    }
  } catch (err) {
    logger.error('ExecutorImages', 'Failed to list executor images', err as Error);
    next(err);
  }
}

export async function getExecutorImage(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const pool = getPool();
    if (!pool) {
      sendValidationError(res, 'Database not configured');
      return;
    }

    const { id } = req.params;
    if (!id) {
      sendValidationError(res, 'Image ID is required');
      return;
    }

    const image = await db.findById(pool, id);
    if (!image) {
      sendNotFoundError(res, `Executor image ${id} not found`);
      return;
    }

    sendSuccess(res, { image });
  } catch (err) {
    logger.error('ExecutorImages', 'Failed to get executor image', err as Error);
    next(err);
  }
}

export async function createExecutorImage(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const pool = getPool();
    if (!pool) {
      sendValidationError(res, 'Database not configured');
      return;
    }

    const { name, imageRef, description } = req.body || {};

    if (!name || typeof name !== 'string') {
      sendValidationError(res, 'Please provide name');
      return;
    }

    const nameTrimmed = name.trim();
    if (nameTrimmed.length < 1 || nameTrimmed.length > 256) {
      sendValidationError(res, 'Name must be 1-256 characters');
      return;
    }

    if (!imageRef || typeof imageRef !== 'string') {
      sendValidationError(res, 'Please provide imageRef (Docker image reference)');
      return;
    }

    const imageRefTrimmed = imageRef.trim();
    if (!isValidImageRef(imageRefTrimmed)) {
      sendValidationError(
        res,
        'Invalid imageRef. Use format: repository:tag, registry/repository:tag, or repository@sha256:xxx'
      );
      return;
    }

    const desc =
      description != null && typeof description === 'string' ? description.trim() || null : null;
    if (desc != null && desc.length > 2000) {
      sendValidationError(res, 'Description must not exceed 2000 characters');
      return;
    }

    const id = generateId('exec-img');
    const image: ExecutorImage & { description?: string | null } = {
      id,
      name: nameTrimmed,
      imageRef: imageRefTrimmed,
      description: desc,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    await db.insert(pool, image);
    sendSuccess(res, { image }, 201);
  } catch (err) {
    logger.error('ExecutorImages', 'Failed to create executor image', err as Error);
    next(err);
  }
}

export async function updateExecutorImage(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const pool = getPool();
    if (!pool) {
      sendValidationError(res, 'Database not configured');
      return;
    }

    const { id } = req.params;
    if (!id) {
      sendValidationError(res, 'Image ID is required');
      return;
    }

    const existing = await db.findById(pool, id);
    if (!existing) {
      sendNotFoundError(res, `Executor image ${id} not found`);
      return;
    }

    const { name, imageRef, description } = req.body || {};
    const updates: Partial<ExecutorImageCreate> & { description?: string | null } = {};

    if (name !== undefined) {
      if (typeof name !== 'string') {
        sendValidationError(res, 'name must be a string');
        return;
      }
      const nameTrimmed = name.trim();
      if (nameTrimmed.length < 1 || nameTrimmed.length > 256) {
        sendValidationError(res, 'Name must be 1-256 characters');
        return;
      }
      updates.name = nameTrimmed;
    }

    if (imageRef !== undefined) {
      if (typeof imageRef !== 'string') {
        sendValidationError(res, 'imageRef must be a string');
        return;
      }
      const imageRefTrimmed = imageRef.trim();
      if (!isValidImageRef(imageRefTrimmed)) {
        sendValidationError(
          res,
          'Invalid imageRef. Use format: repository:tag, registry/repository:tag, or repository@sha256:xxx'
        );
        return;
      }
      updates.imageRef = imageRefTrimmed;
    }

    if (description !== undefined) {
      updates.description =
        description != null && typeof description === 'string' ? description.trim() || null : null;
      if (updates.description != null && updates.description.length > 2000) {
        sendValidationError(res, 'Description must not exceed 2000 characters');
        return;
      }
    }

    if (Object.keys(updates).length === 0) {
      sendSuccess(res, { image: existing });
      return;
    }

    await db.update(pool, id, updates);
    const updated = await db.findById(pool, id);
    sendSuccess(res, { image: updated });
  } catch (err) {
    logger.error('ExecutorImages', 'Failed to update executor image', err as Error);
    next(err);
  }
}

export async function deleteExecutorImage(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const pool = getPool();
    if (!pool) {
      sendValidationError(res, 'Database not configured');
      return;
    }

    const { id } = req.params;
    if (!id) {
      sendValidationError(res, 'Image ID is required');
      return;
    }

    const existing = await db.findById(pool, id);
    if (!existing) {
      sendNotFoundError(res, `Executor image ${id} not found`);
      return;
    }

    const deleted = await db.remove(pool, id);
    if (!deleted) {
      sendNotFoundError(res, `Executor image ${id} not found`);
      return;
    }

    clearExecutorContainerCacheForImage(existing.imageRef);
    sendSuccess(res, { deleted: true });
  } catch (err) {
    logger.error('ExecutorImages', 'Failed to delete executor image', err as Error);
    next(err);
  }
}

export async function getExecutorImageStatus(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const pool = getPool();
    if (!pool) {
      sendValidationError(res, 'Database not configured');
      return;
    }

    const { id } = req.params;
    if (!id) {
      sendValidationError(res, 'Image ID is required');
      return;
    }

    const image = await db.findById(pool, id);
    if (!image) {
      sendNotFoundError(res, `Executor image ${id} not found`);
      return;
    }

    const { status, error } = await dockerImage.checkImageStatus(image.imageRef);
    sendSuccess(res, { imageId: id, imageRef: image.imageRef, status, error });
  } catch (err) {
    logger.error('ExecutorImages', 'Failed to get executor image status', err as Error);
    next(err);
  }
}

export async function pullExecutorImage(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const pool = getPool();
    if (!pool) {
      sendValidationError(res, 'Database not configured');
      return;
    }

    const { id } = req.params;
    if (!id) {
      sendValidationError(res, 'Image ID is required');
      return;
    }

    const image = await db.findById(pool, id);
    if (!image) {
      sendNotFoundError(res, `Executor image ${id} not found`);
      return;
    }

    const { status, error } = await dockerImage.pullImage(image.imageRef);
    if (status === 'present') {
      sendSuccess(res, { imageId: id, imageRef: image.imageRef, status: 'present' });
    } else {
      sendError(res, error ?? 'Failed to pull image', 422);
    }
  } catch (err) {
    logger.error('ExecutorImages', 'Failed to pull executor image', err as Error);
    next(err);
  }
}

/**
 * 拉取镜像并流式返回进度（SSE）
 * GET /:id/sync/stream
 */
export async function pullExecutorImageStream(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const pool = getPool();
    if (!pool) {
      sendValidationError(res, 'Database not configured');
      return;
    }

    const { id } = req.params;
    if (!id) {
      sendValidationError(res, 'Image ID is required');
      return;
    }

    const image = await db.findById(pool, id);
    if (!image) {
      sendNotFoundError(res, `Executor image ${id} not found`);
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const sendEvent = (event: string, data: object) => {
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      res.flush?.();
    };

    const { status, error } = await dockerImage.pullImageWithProgress(image.imageRef, (evt) =>
      sendEvent('progress', evt)
    );

    sendEvent('done', { status, error, imageId: id, imageRef: image.imageRef });
    res.end();
  } catch (err) {
    logger.error('ExecutorImages', 'Failed to pull executor image (stream)', err as Error);
    if (!res.headersSent) {
      next(err);
    } else {
      res.write(`event: error\ndata: ${JSON.stringify({ message: (err as Error).message })}\n\n`);
      res.end();
    }
  }
}

/**
 * 探测镜像工作空间
 * GET /:id/health
 */
export async function probeExecutorImagePath(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const pool = getPool();
    if (!pool) {
      sendValidationError(res, 'Database not configured');
      return;
    }

    const { id } = req.params;
    if (!id) {
      sendValidationError(res, 'Image ID is required');
      return;
    }

    const image = await db.findById(pool, id);
    if (!image) {
      sendNotFoundError(res, `Executor image ${id} not found`);
      return;
    }

    const result = await dockerImage.probeImageWorkspace(image.imageRef);
    sendSuccess(res, result);
  } catch (err) {
    logger.error('ExecutorImages', 'Failed to probe executor image path', err as Error);
    next(err);
  }
}
