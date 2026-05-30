/**
 * 执行容器与工作空间路径解析
 *
 * 宿主机路径：resources/workflows/{workflowId}/containers/{containerId}/workspaces/{workspaceId}
 * 容器挂载 workspaces → /workspaces，故工作空间在容器内为 /workspaces/{workspaceId}
 */

import path from 'path';

import { env } from '../config/env.js';

/** workflowId 允许的字符（防止 path traversal） */
const SAFE_WORKFLOW_ID = /^[a-zA-Z0-9_-]+$/;

function validateWorkflowId(id: string): void {
  if (!SAFE_WORKFLOW_ID.test(id) || id.includes('..')) {
    throw new Error(`Invalid workflowId for path: "${id}"`);
  }
}

/**
 * 获取工作流下某容器的根路径（宿主机）
 * workflows/{workflowId}/containers/{containerId}
 */
export function getContainerHostPath(workflowId: string, containerId: string): string {
  validateWorkflowId(workflowId);
  return path.join(env.workflowWorkspacesBase, 'workflows', workflowId, 'containers', containerId);
}

/**
 * 获取某工作空间的宿主机路径
 * workflows/{workflowId}/containers/{containerId}/workspaces/{workspaceId}
 */
export function getWorkspaceHostPath(
  workflowId: string,
  containerId: string,
  workspaceId: string
): string {
  validateWorkflowId(workflowId);
  return path.join(getContainerHostPath(workflowId, containerId), 'workspaces', workspaceId);
}

/**
 * 容器内工作空间的挂载路径
 * 容器挂载 workflows/{wfId}/containers/{containerId}/workspaces → /workspaces
 * 故工作空间在容器内为 /workspaces/{workspaceId}
 */
export function getWorkspaceContainerPath(workspaceId: string): string {
  return `/workspaces/${workspaceId}`;
}
