/**
 * 工作流 workspace 相关 API 服务
 *
 * 提供 copyWorkspace 等与后端交互的方法。
 * 路径均由用户直接输入，为执行时真实路径，不做转换。
 */

import { getApiBaseUrl } from '../config/env';

const API_BASE_URL = getApiBaseUrl();

// =============================================================================
// Error Handling
// =============================================================================

class BrowseApiError extends Error {
  public readonly statusCode: number;

  constructor(message: string, statusCode: number) {
    super(message);
    this.name = 'BrowseApiError';
    this.statusCode = statusCode;
  }
}

async function handleResponseError(response: Response): Promise<never> {
  let errorMessage = 'API request failed';

  try {
    const error = await response.json();
    errorMessage = error?.error?.message || error?.message || errorMessage;
  } catch {
    errorMessage = `HTTP ${response.status}: ${response.statusText}`;
  }

  throw new BrowseApiError(errorMessage, response.status);
}

// =============================================================================
// API Methods
// =============================================================================

/**
 * 复制源工作流 workspace 到目标路径
 * 用于合并时复制 workspace
 *
 * @param sourceWorkflow - 源工作流 { id }
 * @param newWorkflowId - 新工作流 ID（targetWorkspace 为空时用于生成默认路径）
 * @param targetWorkspace - 可选，用户指定的目标路径；为空则使用 resources/workflows/{newWorkflowId}
 * @returns 最终 workspace 值（存入新工作流）
 */
export async function copyWorkspace(
  sourceWorkflow: { id: string },
  newWorkflowId: string,
  targetWorkspace?: string,
  signal?: AbortSignal
): Promise<{ workspaceValue: string }> {
  const body: Record<string, unknown> = {
    sourceWorkflow: { id: sourceWorkflow.id },
    newWorkflowId,
  };
  if (targetWorkspace?.trim()) body.targetWorkspace = targetWorkspace.trim();

  const response = await fetch(`${API_BASE_URL}/opencode/workspaces/copy`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  });

  if (!response.ok) {
    await handleResponseError(response);
  }

  const result = await response.json();
  return { workspaceValue: result.workspaceValue };
}
