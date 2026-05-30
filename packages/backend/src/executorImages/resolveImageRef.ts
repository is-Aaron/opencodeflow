/**
 * 解析执行器镜像引用
 *
 * executorImageId 有值时从 executor_images 表查询 imageRef；
 * 未设置时返回 undefined（使用系统默认 env.executorImage）
 */

import { env } from '../config/env.js';
import { getPool } from '../db/index.js';

import * as executorImageDb from './db.js';

/**
 * 根据执行器镜像 ID 解析对应的 Docker 镜像引用
 * @param executorImageId 可选，executor_images 表中的 id
 * @returns imageRef 或 undefined（使用系统默认）
 */
export async function resolveExecutorImageRef(
  executorImageId?: string | null
): Promise<string | undefined> {
  const id = executorImageId?.trim();
  if (!id) return undefined;

  // Built-in ID for Raccoon (requirement clarification assistant)
  if (id === 'system:robot') {
    return env.robotImage;
  }

  const pool = getPool();
  if (!pool) {
    throw new Error(
      'Database is required to use a custom executor image. Configure MySQL or use the default image.'
    );
  }

  const image = await executorImageDb.findById(pool, id);
  if (!image) {
    throw new Error(`Executor image "${id}" not found. It may have been deleted.`);
  }
  return image.imageRef;
}
