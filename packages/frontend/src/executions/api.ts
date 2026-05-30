/**
 * 执行状态 API
 *
 * 获取正在执行的工作流列表（手动触发）
 */

import { getApiBaseUrl } from '../config/env';

import type { RunningExecution } from './types';

const API_BASE_URL = getApiBaseUrl();

export async function getRunningExecutions(
  signal?: AbortSignal
): Promise<{ executions: RunningExecution[]; count: number }> {
  const response = await fetch(`${API_BASE_URL}/executions/running`, {
    method: 'GET',
    cache: 'no-store',
    signal,
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(
      (err as { error?: { message?: string } })?.error?.message || 'Failed to fetch executions'
    );
  }

  const result = await response.json();
  return {
    executions: result.executions ?? [],
    count: result.count ?? 0,
  };
}
