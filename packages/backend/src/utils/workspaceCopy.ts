/**
 * Workspace 复制工具
 *
 * 用于合并、发布时将源 workspace 内容复制到目标路径。
 * 排除 node_modules、.git 等大目录以节省空间和耗时。
 */

import fs from 'fs';
import path from 'path';

import { env } from '../config/env.js';

/** 默认排除的目录名（不复制） */
const DEFAULT_EXCLUDE_DIRS = new Set([
  'node_modules',
  '.git',
  '.svn',
  'dist',
  'build',
  '.next',
  '__pycache__',
  '.venv',
  'venv',
]);

/**
 * 根据 workflow 解析源 workspace 的绝对路径
 * 使用 resources/workflows/{id}（包含 containers/ 子目录，与 executor 实际工作目录对应）
 */
export function resolveSourceWorkspacePath(workflow: { id: string }): string {
  const base = env.workflowWorkspacesBase;
  return path.join(base, 'workflows', workflow.id);
}

/**
 * 获取目标 workspace 的绝对路径（用于工作流）
 */
export function getTargetWorkspacePath(newId: string): string {
  const base = env.workflowWorkspacesBase;
  return path.join(base, 'workflows', newId);
}

/**
 * 解析用户指定的目标 workspace 路径
 * @param targetWorkspace 用户输入的路径（可为空）
 * @param defaultAbsPath 用户未指定时使用的默认绝对路径
 * @param defaultWorkflowValue 用户未指定时返回给客户端的默认路径值（如 resources/workflows/{id}）
 */
export function resolveTargetWorkspace(
  targetWorkspace: string | undefined | null,
  defaultAbsPath: string,
  defaultWorkflowValue: string
): { absPath: string; workflowValue: string } {
  const trimmed = (targetWorkspace || '').trim();
  if (!trimmed) {
    return { absPath: defaultAbsPath, workflowValue: defaultWorkflowValue };
  }
  return {
    absPath: path.resolve(trimmed),
    workflowValue: trimmed.replace(/\\/g, '/').replace(/\/+/g, '/'),
  };
}

/**
 * 递归复制目录，排除指定目录名
 */
function copyDirRecursive(src: string, dest: string, excludeDirs: Set<string>): void {
  const entries = fs.readdirSync(src, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);

    if (entry.isDirectory()) {
      if (excludeDirs.has(entry.name)) continue;
      try {
        fs.mkdirSync(destPath, { recursive: true });
      } catch {
        // 忽略可能仅容器可见的路径报错
      }
      copyDirRecursive(srcPath, destPath, excludeDirs);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

/**
 * 将源 workspace 目录内容复制到目标路径
 *
 * @param sourceAbsPath 源目录绝对路径
 * @param targetAbsPath 目标目录绝对路径
 * @param excludeDirs 可选，要排除的目录名集合，默认使用 DEFAULT_EXCLUDE_DIRS
 * @throws 当源目录不存在或复制失败时
 */
export function copyWorkspaceContents(
  sourceAbsPath: string,
  targetAbsPath: string,
  excludeDirs: Set<string> = DEFAULT_EXCLUDE_DIRS
): void {
  if (!fs.existsSync(sourceAbsPath)) {
    throw new Error(`Source workspace not found: ${sourceAbsPath}`);
  }
  const stat = fs.statSync(sourceAbsPath);
  if (!stat.isDirectory()) {
    throw new Error(`Source workspace is not a directory: ${sourceAbsPath}`);
  }

  try {
    fs.mkdirSync(targetAbsPath, { recursive: true });
  } catch (_) {
    // 若路径只在容器内有效，这里会抛错，忽略即可交由容器处理
  }
  copyDirRecursive(sourceAbsPath, targetAbsPath, excludeDirs);
}
