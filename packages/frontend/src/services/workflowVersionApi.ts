/**
 * 工作流版本历史 API 服务
 *
 * 用于工作流版本列表、删除。恢复通过 workflowApi.restoreWorkflow。
 */

import { getApiBaseUrl } from '../config/env';

import type { Workflow } from '../types/workflow';

const API_BASE_URL = getApiBaseUrl();

export interface WorkflowVersion {
  id: string;
  workflowId: string;
  versionNumber: number;
  snapshot: Workflow;
  comment: string;
  createdAt: string;
}

async function handleError(response: Response): Promise<never> {
  let msg = 'Request failed';
  try {
    const err = await response.json();
    msg = err?.error?.message ?? err?.message ?? msg;
  } catch {
    msg = `HTTP ${response.status}: ${response.statusText}`;
  }
  throw new Error(msg);
}

/**
 * 列出某工作流的版本
 */
export async function listWorkflowVersions(
  workflowId: string,
  signal?: AbortSignal
): Promise<WorkflowVersion[]> {
  const res = await fetch(`${API_BASE_URL}/workflows/${encodeURIComponent(workflowId)}/versions`, {
    signal,
  });
  if (!res.ok) await handleError(res);
  const data = await res.json();
  return data.versions ?? [];
}

/**
 * 删除某工作流的单个版本
 */
export async function deleteWorkflowVersion(
  workflowId: string,
  versionId: string,
  signal?: AbortSignal
): Promise<void> {
  const res = await fetch(
    `${API_BASE_URL}/workflows/${encodeURIComponent(workflowId)}/versions/${encodeURIComponent(versionId)}`,
    { method: 'DELETE', signal }
  );
  if (!res.ok) await handleError(res);
}
