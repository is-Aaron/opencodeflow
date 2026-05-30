/**
 * 工作流 API 服务
 *
 * 提供与后端工作流 API 交互的方法。
 */

import { getApiBaseUrl } from '../config/env';

import type { Workflow, StoredWorkflow } from '@workspace/shared/workflow';

const API_BASE_URL = getApiBaseUrl();

export interface WorkflowSummary {
  id: string;
  name: string;
  description?: string;
  nodeCount: number;
  publishedAt: string;
  updatedAt: string;
}

class WorkflowApiError extends Error {
  public readonly statusCode: number;

  constructor(message: string, statusCode: number) {
    super(message);
    this.name = 'WorkflowApiError';
    this.statusCode = statusCode;
  }
}

async function handleResponseError(response: Response): Promise<never> {
  let errorMessage = 'Workflow API request failed';

  try {
    const error = await response.json();
    errorMessage = error?.error?.message || error?.message || errorMessage;
  } catch {
    errorMessage = `HTTP ${response.status}: ${response.statusText}`;
  }

  throw new WorkflowApiError(errorMessage, response.status);
}

export async function getWorkflows(
  signal?: AbortSignal
): Promise<{ workflows: WorkflowSummary[]; count: number }> {
  const response = await fetch(`${API_BASE_URL}/workflows`, {
    method: 'GET',
    cache: 'no-store',
    signal,
  });

  if (!response.ok) {
    await handleResponseError(response);
  }

  const result = await response.json();
  return {
    workflows: result.workflows || [],
    count: result.count || 0,
  };
}

export async function getWorkflow(id: string, signal?: AbortSignal): Promise<StoredWorkflow> {
  const response = await fetch(`${API_BASE_URL}/workflows/${encodeURIComponent(id)}`, {
    method: 'GET',
    cache: 'no-store',
    signal,
  });

  if (!response.ok) {
    await handleResponseError(response);
  }

  const result = await response.json();
  return result.workflow;
}

export type WorkspaceMode = 'copy' | 'fresh';

export async function publishWorkflow(
  workflow: Workflow,
  options?: { workspaceMode?: WorkspaceMode; targetWorkspace?: string; signal?: AbortSignal }
): Promise<StoredWorkflow> {
  const workspaceMode = options?.workspaceMode ?? 'copy';
  const targetWorkspace = options?.targetWorkspace?.trim() || undefined;
  const signal = options?.signal;
  const body: Record<string, unknown> = { workflow, workspaceMode };
  if (workspaceMode === 'copy' && targetWorkspace) body.targetWorkspace = targetWorkspace;
  const response = await fetch(`${API_BASE_URL}/workflows`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    cache: 'no-store',
    signal,
  });

  if (!response.ok) {
    await handleResponseError(response);
  }

  const result = await response.json();
  return result.workflow;
}

export async function updateWorkflow(
  id: string,
  workflow: Workflow,
  versionComment: string,
  signal?: AbortSignal
): Promise<StoredWorkflow> {
  const response = await fetch(`${API_BASE_URL}/workflows/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ workflow, versionComment }),
    cache: 'no-store',
    signal,
  });

  if (!response.ok) {
    await handleResponseError(response);
  }

  const result = await response.json();
  return result.workflow;
}

export async function restoreWorkflow(
  id: string,
  options: { versionId: string; commentForCurrent: string; commentForRestored: string },
  signal?: AbortSignal
): Promise<StoredWorkflow> {
  const response = await fetch(
    `${API_BASE_URL}/workflows/${encodeURIComponent(id)}/versions/restore`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(options),
      cache: 'no-store',
      signal,
    }
  );

  if (!response.ok) {
    await handleResponseError(response);
  }

  const result = await response.json();
  return result.workflow;
}

export async function deleteWorkflow(id: string, signal?: AbortSignal): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/workflows/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    cache: 'no-store',
    signal,
  });

  if (!response.ok) {
    await handleResponseError(response);
  }
}
