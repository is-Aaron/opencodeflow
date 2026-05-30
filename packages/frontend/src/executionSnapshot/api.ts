/**
 * 执行历史快照 — HTTP API（GET /api/executions/snapshots）
 */

import { getApiBaseUrl } from '../config/env';

import type {
  ExecutionSnapshotDetail,
  ExecutionSnapshotMeta,
  ExecutionSnapshotContext,
} from './types';

const API_BASE_URL = getApiBaseUrl();

export interface ListSnapshotsParams {
  workflowId?: string;
  limit?: number;
  offset?: number;
}

export interface ListSnapshotsResult {
  items: ExecutionSnapshotMeta[];
  total: number;
}

function normalizeStringArray(v: unknown): string[] {
  if (Array.isArray(v)) return v.filter((x): x is string => typeof x === 'string');
  return [];
}

function normalizeSnapshotContext(raw: unknown): ExecutionSnapshotContext {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  const c = raw as Record<string, unknown>;
  const nodeResults = c.nodeResults;
  const safeNodeResults =
    nodeResults && typeof nodeResults === 'object' && !Array.isArray(nodeResults)
      ? (nodeResults as ExecutionSnapshotContext['nodeResults'])
      : {};
  return {
    ...(c as ExecutionSnapshotContext),
    nodeResults: safeNodeResults,
  };
}

function normalizeSnapshotMeta(raw: Record<string, unknown>): ExecutionSnapshotMeta {
  return {
    id: String(raw.id ?? ''),
    workflowId:
      raw.workflowId === null || raw.workflowId === undefined ? null : String(raw.workflowId),
    workflowName: typeof raw.workflowName === 'string' ? raw.workflowName : '',
    source: typeof raw.source === 'string' ? raw.source : 'manual',
    success: Boolean(raw.success),
    totalDurationMs:
      typeof raw.totalDurationMs === 'number' && Number.isFinite(raw.totalDurationMs)
        ? raw.totalDurationMs
        : 0,
    executedNodes: normalizeStringArray(raw.executedNodes),
    failedNodes: normalizeStringArray(raw.failedNodes),
    skippedNodes: normalizeStringArray(raw.skippedNodes),
    startNodeId:
      raw.startNodeId === null || raw.startNodeId === undefined ? null : String(raw.startNodeId),
    startedAt: typeof raw.startedAt === 'string' ? raw.startedAt : '',
    finishedAt: typeof raw.finishedAt === 'string' ? raw.finishedAt : '',
  };
}

function normalizeSnapshotDetail(raw: Record<string, unknown>): ExecutionSnapshotDetail {
  return {
    ...normalizeSnapshotMeta(raw),
    context: normalizeSnapshotContext(raw.context),
  };
}

export async function listExecutionSnapshots(
  params: ListSnapshotsParams = {},
  signal?: AbortSignal
): Promise<ListSnapshotsResult> {
  const searchParams = new URLSearchParams();
  if (params.workflowId?.trim()) {
    searchParams.set('workflowId', params.workflowId.trim());
  }
  if (params.limit !== undefined) {
    searchParams.set('limit', String(Math.max(1, Math.min(100, params.limit))));
  }
  if (params.offset !== undefined) {
    searchParams.set('offset', String(Math.max(0, params.offset)));
  }
  const query = searchParams.toString();
  const url = `${API_BASE_URL}/executions/snapshots${query ? `?${query}` : ''}`;

  const response = await fetch(url, {
    method: 'GET',
    cache: 'no-store',
    signal,
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(
      (err as { error?: { message?: string } })?.error?.message ||
        'Failed to fetch execution snapshots'
    );
  }

  const result = (await response.json()) as {
    items?: unknown[];
    total?: unknown;
  };
  const itemsRaw = Array.isArray(result.items) ? result.items : [];
  const items = itemsRaw
    .filter((row): row is Record<string, unknown> => row !== null && typeof row === 'object')
    .map((row) => normalizeSnapshotMeta(row));

  return {
    items,
    total: typeof result.total === 'number' && Number.isFinite(result.total) ? result.total : 0,
  };
}

export async function getExecutionSnapshotById(
  id: string,
  signal?: AbortSignal
): Promise<ExecutionSnapshotDetail> {
  const response = await fetch(`${API_BASE_URL}/executions/snapshots/${encodeURIComponent(id)}`, {
    method: 'GET',
    cache: 'no-store',
    signal,
  });

  if (!response.ok) {
    if (response.status === 404) {
      throw new Error('Execution snapshot not found');
    }
    const err = await response.json().catch(() => ({}));
    throw new Error(
      (err as { error?: { message?: string } })?.error?.message ||
        'Failed to fetch execution snapshot'
    );
  }

  const raw = await response.json();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Invalid execution snapshot response');
  }
  const row = raw as Record<string, unknown>;
  if (!row.id) {
    throw new Error('Invalid execution snapshot response');
  }
  return normalizeSnapshotDetail(row);
}

/** `fetch` 传入 `AbortSignal` 中止时抛出的错误（部分环境为 DOMException，未必是 Error 子类） */
export function isAbortError(err: unknown): boolean {
  return (
    err != null &&
    typeof err === 'object' &&
    'name' in err &&
    (err as { name: string }).name === 'AbortError'
  );
}
