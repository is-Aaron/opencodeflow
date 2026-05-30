/**
 * 文件系统浏览 Controller
 *
 * 提供工作目录下的文件和目录列表，支持按路径前缀过滤。
 * 路径为 executor 可见路径（workflowWorkspacesBase），无前端调用时可保留供其他用途。
 */

import fs from 'node:fs';
import nodePath from 'node:path';

import { env } from '../../config/env.js';
import { getImageWorkingDir } from '../../executorImages/dockerImage.js';
import { resolveExecutorImageRef } from '../../executorImages/resolveImageRef.js';
import logger from '../../utils/logger.js';
import { sendSuccess } from '../../utils/response.js';

import type { BrowseRequestOutput, MkdirRequestOutput } from '@workspace/shared';
import type { Request, Response, NextFunction } from 'express';

/**
 * 获取执行器镜像的 WorkingDir（用于展示默认 workspace 路径）
 * 返回镜像内的真实 WorkingDir，如 /workspace，而非 workflowWorkspacesBase 下的链接路径
 *
 * Query: executorImageId（可选），未传时使用系统默认镜像
 */
export async function getExecutorWorkingDir(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const executorImageId = (req.query?.executorImageId as string)?.trim() || undefined;
    const imageRef = (await resolveExecutorImageRef(executorImageId)) || env.executorImage;
    const workingDir = await getImageWorkingDir(imageRef);
    sendSuccess(res, { workingDir });
  } catch (err) {
    next(err);
  }
}

/**
 * 默认排除的目录/文件名
 * 这些条目不会出现在浏览结果中
 */
const EXCLUDED_NAMES = new Set([
  '.git',
  'node_modules',
  '.DS_Store',
  '.env',
  '.env.local',
  '.env.production',
  'Thumbs.db',
]);

/**
 * 浏览文件系统
 *
 * 根据用户输入的部分路径，返回匹配的文件和目录列表。
 * - 将输入路径拆分为 parentDir + searchPrefix
 * - 读取 parentDir 下的内容
 * - 按 searchPrefix 过滤名称
 * - 按 type 参数筛选文件/目录
 * - 排除敏感目录（.git, node_modules 等）
 *
 * 需求：所有对用户显示的路径必须是执行器镜像（executor）可见的路径。
 * 基础路径未指定时使用 workflowWorkspacesBase（与 executor 共享的根目录），
 * 禁止使用 process.cwd() 等 backend 专属路径。
 */
export async function browsePath(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const {
      path: inputPath,
      type: browseType,
      limit,
      basePath: requestedBasePath,
    } = req.query as unknown as BrowseRequestOutput;

    // 基础路径：优先使用请求指定，否则使用 workflowWorkspacesBase（executor 可见根目录）
    const basePath = nodePath.resolve(requestedBasePath || env.workflowWorkspacesBase);

    // 清理输入路径：仅移除空字符、规范化斜杠
    const cleanPath = inputPath
      .replace(/\0/g, '') // 移除空字符
      .replace(/\\/g, '/') // 统一为正斜杠
      .replace(/\/+/g, '/') // 合并连续斜杠
      .trim();

    // 拆分为 parentDir 和 searchPrefix
    // 例如（所有路径均为绝对路径）：
    //   "/app/pack"        → parentDir="/app",          searchPrefix="pack"
    //   "/app/packages/"   → parentDir="/app/packages",  searchPrefix=""
    //   "/"                → parentDir="/",              searchPrefix=""
    //   ""                 → parentDir="",               searchPrefix=""
    let parentDir: string;
    let searchPrefix: string;

    if (cleanPath.endsWith('/')) {
      // 明确请求某个目录的内容
      // 特殊处理：cleanPath === "/" 表示文件系统根目录，parentDir 应保持为 "/"
      parentDir = cleanPath === '/' ? '/' : cleanPath.slice(0, -1);
      searchPrefix = '';
    } else {
      const lastSlashIdx = cleanPath.lastIndexOf('/');
      if (lastSlashIdx === -1) {
        parentDir = '';
        searchPrefix = cleanPath;
      } else {
        parentDir = cleanPath.slice(0, lastSlashIdx);
        searchPrefix = cleanPath.slice(lastSlashIdx + 1);
      }
    }

    // 计算要读取的绝对路径
    const targetDir = parentDir ? nodePath.resolve(basePath, parentDir) : basePath;

    // 检查目录是否存在
    let dirStat: fs.Stats;
    try {
      dirStat = await fs.promises.stat(targetDir);
    } catch {
      // 目录不存在时：若路径在 workflowWorkspacesBase 内，自动创建以便用户浏览
      const resourcesRoot = nodePath.resolve(env.workflowWorkspacesBase);
      const targetResolved = nodePath.resolve(targetDir);
      const relative = nodePath.relative(resourcesRoot, targetResolved);
      if (!relative.startsWith('..') && !nodePath.isAbsolute(relative)) {
        try {
          await fs.promises.mkdir(targetDir, { recursive: true });
          dirStat = await fs.promises.stat(targetDir);
        } catch (mkdirErr) {
          logger.warn('Browse', `Failed to create directory: ${targetDir}`, { error: mkdirErr });
          sendSuccess(res, { entries: [], basePath });
          return;
        }
      } else {
        sendSuccess(res, { entries: [], basePath });
        return;
      }
    }

    if (!dirStat.isDirectory()) {
      sendSuccess(res, { entries: [], basePath });
      return;
    }

    // 读取目录内容
    let dirEntries: fs.Dirent[];
    try {
      dirEntries = await fs.promises.readdir(targetDir, { withFileTypes: true });
    } catch (error) {
      logger.warn('Browse', `Failed to read directory: ${targetDir}`, { error });
      sendSuccess(res, { entries: [], basePath });
      return;
    }

    // targetDir 的规范化绝对路径，所有 entry.path 均基于此构造
    const resolvedTarget = nodePath.resolve(targetDir);

    // 过滤和构造结果
    const searchPrefixLower = searchPrefix.toLowerCase();
    const entries: Array<{ name: string; path: string; type: 'file' | 'directory' }> = [];

    for (const entry of dirEntries) {
      // 跳过排除的名称
      if (EXCLUDED_NAMES.has(entry.name)) continue;

      // 跳过隐藏文件（以 . 开头），除非用户明确搜索
      if (entry.name.startsWith('.') && !searchPrefix.startsWith('.')) continue;

      const isDir = entry.isDirectory();
      const isFile = entry.isFile();

      // 按类型过滤
      if (browseType === 'dir' && !isDir) continue;
      if (browseType === 'file' && !isFile) continue;
      if (!isDir && !isFile) continue; // 跳过符号链接等

      // 按前缀过滤（不区分大小写）
      if (searchPrefixLower && !entry.name.toLowerCase().startsWith(searchPrefixLower)) continue;

      // 统一使用绝对路径，避免相对路径被安全中间件误处理
      entries.push({
        name: entry.name,
        path: nodePath.join(resolvedTarget, entry.name),
        type: isDir ? 'directory' : 'file',
      });
    }

    // 排序：目录在前，然后按名称字母序
    entries.sort((a, b) => {
      if (a.type !== b.type) {
        return a.type === 'directory' ? -1 : 1;
      }
      return a.name.localeCompare(b.name);
    });

    // 在列表开头插入 ".."（返回上一层）条目
    // 条件：没有搜索前缀（用户在浏览目录内容），且当前目录不是文件系统根
    const fsRoot = nodePath.parse(resolvedTarget).root;
    if (!searchPrefix && resolvedTarget !== fsRoot) {
      entries.unshift({
        name: '..',
        path: nodePath.dirname(resolvedTarget),
        type: 'directory',
      });
    }

    // 排序后再截断
    const truncated = entries.slice(0, limit);

    sendSuccess(res, { entries: truncated, basePath });
  } catch (error) {
    next(error);
  }
}

/**
 * 创建目录
 *
 * 在 basePath 下创建指定路径的目录，支持递归创建。
 * 路径必须解析在 basePath 之内，防止路径穿越。
 *
 * basePath 未指定时使用 workflowWorkspacesBase（executor 可见根目录），
 * 确保创建的路径对 executor 有效。
 */
export async function createDirectory(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { path: inputPath, basePath: requestedBasePath } = req.body as MkdirRequestOutput;

    const basePath = nodePath.resolve(requestedBasePath || env.workflowWorkspacesBase);

    const cleanPath = (inputPath as string)
      .replace(/\0/g, '')
      .replace(/\\/g, '/')
      .replace(/\/+/g, '/')
      .trim();

    if (!cleanPath) {
      res.status(400).json({ success: false, error: { message: 'Path is required' } });
      return;
    }

    const baseResolved = nodePath.resolve(basePath);
    const targetDir = nodePath.resolve(baseResolved, cleanPath);

    // 确保目标路径在 basePath 之下（防止 ../../../ 穿越）
    // 使用 path.relative 正确处理根目录及 Windows 跨盘符等情况
    const relative = nodePath.relative(baseResolved, targetDir);
    if (relative.startsWith('..') || nodePath.isAbsolute(relative)) {
      res
        .status(400)
        .json({ success: false, error: { message: 'Path must be within base directory' } });
      return;
    }

    // 检查目标路径是否已存在
    try {
      const stat = await fs.promises.stat(targetDir);
      if (stat.isDirectory()) {
        res.status(409).json({
          success: false,
          error: { message: 'Directory already exists' },
        });
        return;
      }
      res.status(409).json({
        success: false,
        error: { message: 'A file with this name already exists' },
      });
      return;
    } catch (err: unknown) {
      const code =
        err instanceof Error && 'code' in err ? (err as Error & { code?: string }).code : '';
      if (code === 'ENOTDIR') {
        res.status(400).json({
          success: false,
          error: {
            message: 'Cannot create directory: a parent path is a file, not a directory',
          },
        });
        return;
      }
      if (code !== 'ENOENT') throw err;
      // ENOENT: 路径不存在，可继续创建
    }

    await fs.promises.mkdir(targetDir, { recursive: true });
    sendSuccess(res, { path: targetDir });
  } catch (error) {
    next(error);
  }
}
