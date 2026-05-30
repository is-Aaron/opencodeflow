/**
 * Skill API 路由
 *
 *   /api/skills/*     - Skill 管理
 */

import { Router } from 'express';
import multer from 'multer';

import {
  listSkills,
  getSkill,
  getSkillFile,
  uploadSkill,
  deleteSkill,
} from '../controllers/skills/skillController.js';
import { sendValidationError } from '../utils/response.js';

import type { Request, Response, NextFunction } from 'express';

const router: Router = Router();

// Multer 配置：内存存储，单文件最大 1MB
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 1024 * 1024 },
});

/**
 * Multer 错误处理中间件：将 Multer 错误转换为 400 响应
 */
function handleMulterError(err: Error, _req: Request, res: Response, next: NextFunction): void {
  if (err instanceof multer.MulterError) {
    const messages: Record<string, string> = {
      LIMIT_FILE_SIZE: 'File size exceeds limit (max 1MB)',
      LIMIT_FILE_COUNT: 'File count exceeds limit (max 50)',
      LIMIT_UNEXPECTED_FILE: 'Unexpected file field',
    };
    sendValidationError(res, messages[err.code] || `Upload error: ${err.message}`);
    return;
  }
  next(err);
}

router.get('/', listSkills);
router.get('/:id/file', getSkillFile); // 需在 /:id 之前，否则 file 会被当作 id
router.get('/:id', getSkill);
router.post('/', upload.array('files', 50), handleMulterError, uploadSkill);
router.delete('/:id', deleteSkill);

export default router;
