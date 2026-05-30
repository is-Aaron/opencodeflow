/**
 * Skill 控制器
 *
 * 提供 Skill 的 CRUD 操作接口。
 *
 * API:
 *   GET    /api/skills          - 列表
 *   GET    /api/skills/:id      - 详情
 *   GET    /api/skills/:id/file - 读取文件内容
 *   POST   /api/skills          - 上传（multipart/form-data）
 *   DELETE /api/skills/:id      - 删除
 */

import logger from '../../utils/logger.js';
import { sendSuccess, sendNotFoundError, sendValidationError } from '../../utils/response.js';
import * as skillStorage from '../../utils/skillStorage.js';

import type { Request, Response, NextFunction } from 'express';

/** multer 上传文件类型（避免引用全局 Express 命名空间触发 no-undef） */
interface MulterFile {
  fieldname: string;
  originalname: string;
  buffer: Buffer;
}

/**
 * GET /api/skills
 * 获取所有 Skill 列表
 */
export async function listSkills(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const skills = await skillStorage.findAll();

    // 返回摘要列表（不含文件内容）
    const list = skills.map((s) => ({
      id: s.id,
      name: s.name,
      description: s.description,
      fileCount: s.files.length,
      publishedAt: s.publishedAt,
      updatedAt: s.updatedAt,
    }));

    sendSuccess(res, {
      skills: list,
      count: list.length,
      basePath: skillStorage.SKILLS_DIR,
    });
  } catch (err) {
    logger.error('Skill', 'Failed to list skills', err as Error);
    next(err);
  }
}

/**
 * GET /api/skills/:id
 * 获取单个 Skill 详情（含文件列表，不含文件内容）
 */
export async function getSkill(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;

    if (!id) {
      sendValidationError(res, 'Skill ID is required');
      return;
    }

    const skill = await skillStorage.findById(id);

    if (!skill) {
      sendNotFoundError(res, `Skill ${id} not found`);
      return;
    }

    sendSuccess(res, { skill });
  } catch (err) {
    logger.error('Skill', 'Failed to get skill', err as Error);
    next(err);
  }
}

/**
 * GET /api/skills/:id/file?path=xxx
 * 读取 Skill 中特定文件的内容
 */
export async function getSkillFile(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;
    const rawPath = req.query.path;
    const filePath =
      typeof rawPath === 'string' ? rawPath : Array.isArray(rawPath) ? rawPath[0] : undefined;

    if (!id || !filePath || typeof filePath !== 'string') {
      sendValidationError(res, 'Skill ID and file path are required');
      return;
    }

    // 轻量检查 skill 是否存在（不解析 SKILL.md）
    const skillExists = await skillStorage.exists(id);
    if (!skillExists) {
      sendNotFoundError(res, `Skill ${id} not found`);
      return;
    }

    const content = await skillStorage.readFile(id, filePath);
    if (content === null) {
      sendNotFoundError(res, `File ${filePath} not found`);
      return;
    }

    sendSuccess(res, { path: filePath, content });
  } catch (err) {
    logger.error('Skill', 'Failed to read skill file', err as Error);
    next(err);
  }
}

/**
 * POST /api/skills
 * 上传新的 Skill（通过 multer multipart/form-data）
 *
 * Form fields:
 *   files: 文件数组（multer）
 *   paths: JSON 字符串数组，对应每个文件的相对路径
 */
export async function uploadSkill(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const files = req.files as MulterFile[] | undefined;
    const pathsStr = req.body?.paths as string | undefined;

    if (!files || files.length === 0) {
      sendValidationError(res, 'Please upload at least one file');
      return;
    }

    // 解析相对路径
    let paths: string[];
    try {
      paths = pathsStr ? JSON.parse(pathsStr) : files.map((f) => f.originalname);
    } catch {
      paths = files.map((f) => f.originalname);
    }

    if (paths.length !== files.length) {
      sendValidationError(res, 'File count does not match path count');
      return;
    }

    // 构建文件列表，并检测二进制文件
    const skillFiles: Array<{ path: string; content: string }> = [];
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      if (!f) continue;
      const filePath = (paths[i]?.trim() || f.originalname).replace(/\\/g, '/');

      // 检测二进制文件（包含 null 字节）
      if (f.buffer.includes(0)) {
        sendValidationError(
          res,
          `File "${filePath}" is not a text file`,
          'Only UTF-8 text files supported, not binary (e.g. images, archives)'
        );
        return;
      }

      skillFiles.push({
        path: filePath,
        content: f.buffer.toString('utf-8'),
      });
    }

    // 验证必须包含 SKILL.md
    const hasSkillMd = skillFiles.some(
      (f) => f.path === 'SKILL.md' || f.path.endsWith('/SKILL.md')
    );
    if (!hasSkillMd) {
      sendValidationError(res, 'Uploaded files must include SKILL.md');
      return;
    }

    let skill;
    try {
      skill = await skillStorage.create(skillFiles);
    } catch (err) {
      sendValidationError(
        res,
        'Invalid Skill data',
        err instanceof Error ? err.message : undefined
      );
      return;
    }

    logger.info('Skill', `Uploaded skill: ${skill.id}`, {
      name: skill.name,
      fileCount: skill.files.length,
    });

    sendSuccess(res, { skill }, 201);
  } catch (err) {
    logger.error('Skill', 'Failed to upload skill', err as Error);
    next(err);
  }
}

/**
 * DELETE /api/skills/:id
 * 删除 Skill
 */
export async function deleteSkill(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;

    if (!id) {
      sendValidationError(res, 'Skill ID is required');
      return;
    }

    const deleted = await skillStorage.remove(id);

    if (!deleted) {
      sendNotFoundError(res, `Skill ${id} not found`);
      return;
    }

    logger.info('Skill', `Deleted skill: ${id}`);

    sendSuccess(res, { message: `Skill ${id} deleted` });
  } catch (err) {
    logger.error('Skill', 'Failed to delete skill', err as Error);
    next(err);
  }
}
