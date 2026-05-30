/**
 * Code Server（OpenVSCode Server）工作流 Workspace URL 生成
 *
 * 宿主机路径：containers/{containerId}/workspaces/{workspaceId}
 * code-server 与 backend 挂载同一宿主机目录到同一路径 /app/resources。
 */

import { getCodeServerBaseUrl } from '../config/env';

/** 与 backend workflowWorkspacesBase 一致 */
const RESOURCES_ROOT = '/app/resources';

/**
 * 生成在 Code Server 中打开工作流文件夹的 URL
 *
 * @param workflowId - 工作流 ID
 * @param containerId - 容器 ID（用于路径 containers/{id}）
 * @param workspaceId - 工作空间 ID（用于路径 workspaces/{id}）
 */
export function getCodeServerWorkflowUrl(
  workflowId: string,
  containerId: string,
  workspaceId: string
): string {
  const base = getCodeServerBaseUrl().replace(/\/+$/, '');
  const effectiveContainerId = containerId.trim() || 'default';
  const effectiveWorkspaceId = workspaceId.trim() || 'workdir';
  const folder = `${RESOURCES_ROOT}/workflows/${workflowId}/containers/${effectiveContainerId}/workspaces/${effectiveWorkspaceId}`;
  const params = new URLSearchParams();
  params.set('folder', folder);
  return `${base}/?${params.toString()}`;
}
