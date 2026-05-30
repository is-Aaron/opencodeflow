/**
 * 工作流 workspace 路径解析与目录创建
 *
 * 宿主机路径：containers/{containerId}/workspaces/{workspaceId}
 * 与 codeServerUrl / DockerNodeExecutor 路径逻辑一致。
 * 用于「Open in Code Server」时预创建目录（新工作流首次打开前目录可能不存在）
 */

import fs from 'fs';
import path from 'path';

import { DEFAULT_CONTAINER_ID, DEFAULT_WORKSPACE_ID } from '@workspace/shared/workflow';

import { env } from '../config/env.js';

import type { Workflow } from '@workspace/shared/workflow';

const RESOURCES_ROOT = env.workflowWorkspacesBase;

/** 工作空间元数据文件，用于 rename 时定位现有目录 */
const WORKSPACE_META_FILE = '.workspace-meta.json';

/** 禁止 path traversal，workflowId 不含 .. 或 / */
const SAFE_WORKFLOW_ID = /^[^/]+$/;

/**
 * 校验路径在 RESOURCES_ROOT 内，防止 path traversal
 */
function ensurePathUnderRoot(resolved: string): string {
  const normalized = path.resolve(resolved);
  const root = path.resolve(RESOURCES_ROOT);
  if (normalized !== root && !normalized.startsWith(root + path.sep)) {
    throw new Error('Workspace path must be under resources directory');
  }
  return normalized;
}

/**
 * 解析工作流 workspace 路径（与 frontend codeServerUrl 一致）
 * @returns 绝对路径，且保证在 RESOURCES_ROOT 内
 */
/** 合并连续斜杠，避免路径中出现 // */
function normalizeSlashes(p: string): string {
  return p.replace(/\/+/g, '/');
}

export function resolveWorkflowFolderPath(workflowId: string, workflowWorkspace?: string): string {
  const ws = normalizeSlashes((workflowWorkspace || '').trim());
  if (!ws) {
    if (!SAFE_WORKFLOW_ID.test(workflowId) || workflowId.includes('..')) {
      throw new Error(`Invalid workflowId: ${workflowId}`);
    }
    return path.join(RESOURCES_ROOT, 'workflows', workflowId);
  }
  let resolved: string;
  if (ws.startsWith('/')) {
    const p = ws.replace(/\/+$/, '') || RESOURCES_ROOT;
    resolved = path.resolve(p);
  } else if (ws.startsWith('resources/')) {
    const sub = ws.slice(9).replace(/\/+$/, '') || '.';
    resolved = path.join(RESOURCES_ROOT, sub);
  } else if (ws === 'resources') {
    resolved = RESOURCES_ROOT;
  } else {
    const subpath = ws.replace(/^\/+|\/+$/g, '');
    resolved = path.join(RESOURCES_ROOT, subpath);
  }
  return ensurePathUnderRoot(path.resolve(resolved));
}

/**
 * 规范化工作流中的路径（workingDirectory），合并连续斜杠
 * 用于持久化前避免存储含 // 的路径
 */
export function normalizeWorkflowPaths<T extends Workflow>(w: T): T {
  const normNodes = w.nodes?.map((n) => {
    if (n.type === 'opencodeCli' && n.config && typeof n.config.workingDirectory === 'string') {
      const wd = n.config.workingDirectory.trim().replace(/\/+/g, '/');
      return { ...n, config: { ...n.config, workingDirectory: wd || undefined } };
    }
    return n;
  });
  return { ...w, nodes: normNodes ?? w.nodes };
}

/**
 * 确保工作流 workspace 目录存在
 * 路径在 RESOURCES_ROOT 内时会创建不存在的目录；外部路径（绝对路径如 /workspace）由用户自行保证存在
 */
export function ensureWorkflowWorkspaceExists(
  workflowId: string,
  workflowWorkspace?: string
): { folder: string; created: boolean } {
  const folder = resolveWorkflowFolderPath(workflowId, workflowWorkspace);
  const existed = fs.existsSync(folder);
  if (!existed) {
    fs.mkdirSync(folder, { recursive: true });
  }
  return { folder, created: !existed };
}

function writeWorkspaceMeta(workspacePath: string, containerId: string, workspaceId: string): void {
  const metaPath = path.join(workspacePath, WORKSPACE_META_FILE);
  try {
    fs.writeFileSync(metaPath, JSON.stringify({ containerId, workspaceId }, null, 0), 'utf8');
  } catch {
    // 忽略写入失败
  }
}

function findExistingWorkspaceByMeta(
  workflowsRoot: string,
  containerId: string,
  workspaceId: string
): string | null {
  const containersDir = path.join(workflowsRoot, 'containers');
  if (!fs.existsSync(containersDir)) return null;
  const containerDirs = fs.readdirSync(containersDir, { withFileTypes: true });
  for (const cd of containerDirs) {
    if (!cd.isDirectory()) continue;
    const workspacesDir = path.join(containersDir, cd.name, 'workspaces');
    if (!fs.existsSync(workspacesDir)) continue;
    const wsDirs = fs.readdirSync(workspacesDir, { withFileTypes: true });
    for (const wd of wsDirs) {
      if (!wd.isDirectory()) continue;
      const metaPath = path.join(workspacesDir, wd.name, WORKSPACE_META_FILE);
      try {
        const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
        if (meta?.containerId === containerId && meta?.workspaceId === workspaceId) {
          return path.join(workspacesDir, wd.name);
        }
      } catch {
        // 无 meta 或解析失败，跳过
      }
    }
  }
  return null;
}

/** 禁止 containerId、workspaceId 含 path traversal */
const SAFE_ID = /^[^/]+$/;

/**
 * 确保执行容器目录结构存在
 * 宿主机路径：containers/{containerId}/workspaces/{workspaceId}
 *
 * @param executionContainerId - 必填，用于宿主机路径（containers/ 下目录名）
 * @param workspaceId - 必填，用于宿主机路径（workspaces/ 下目录名）
 */
export function ensureExecutionContainerDirs(
  workflowId: string,
  executionContainerId: string = DEFAULT_CONTAINER_ID,
  workspaceId: string = DEFAULT_WORKSPACE_ID
): { containerPath: string; workspacePath: string; created: boolean } {
  if (!SAFE_WORKFLOW_ID.test(workflowId) || workflowId.includes('..')) {
    throw new Error(`Invalid workflowId: ${workflowId}`);
  }
  if (!SAFE_ID.test(executionContainerId) || executionContainerId.includes('..')) {
    throw new Error(`Invalid executionContainerId: ${executionContainerId}`);
  }
  if (!SAFE_ID.test(workspaceId) || workspaceId.includes('..')) {
    throw new Error(`Invalid workspaceId: ${workspaceId}`);
  }

  const workflowsRoot = path.join(RESOURCES_ROOT, 'workflows', workflowId);
  const effectiveContainerId = executionContainerId.trim() || DEFAULT_CONTAINER_ID;
  const effectiveWorkspaceId = workspaceId.trim() || DEFAULT_WORKSPACE_ID;

  const containerPath = path.join(workflowsRoot, 'containers', effectiveContainerId);
  const targetWorkspacePath = path.join(containerPath, 'workspaces', effectiveWorkspaceId);

  let created = false;

  if (fs.existsSync(targetWorkspacePath)) {
    writeWorkspaceMeta(targetWorkspacePath, executionContainerId, workspaceId);
    return { containerPath, workspacePath: targetWorkspacePath, created };
  }

  const existingPath = findExistingWorkspaceByMeta(
    workflowsRoot,
    executionContainerId,
    workspaceId
  );
  if (existingPath && existingPath !== targetWorkspacePath) {
    fs.mkdirSync(path.dirname(targetWorkspacePath), { recursive: true });
    fs.renameSync(existingPath, targetWorkspacePath);
    writeWorkspaceMeta(targetWorkspacePath, executionContainerId, workspaceId);
    created = true;
  } else {
    fs.mkdirSync(targetWorkspacePath, { recursive: true });
    writeWorkspaceMeta(targetWorkspacePath, executionContainerId, workspaceId);
    created = true;
  }

  return { containerPath, workspacePath: targetWorkspacePath, created };
}
