/**
 * 执行器镜像 - API 服务
 */

import { getApiBaseUrl } from '../config/env';

import type {
  ExecutorImage,
  ExecutorImageCreate,
  ExecutorImageUpdate,
  ExecutorImageWithStatus,
  ImageStatus,
} from './types';

const API_BASE_URL = getApiBaseUrl();

async function handleResponseError(response: Response): Promise<never> {
  let errorMessage = 'Request failed';
  try {
    const error = await response.json();
    errorMessage = error?.error?.message || error?.message || errorMessage;
  } catch {
    errorMessage = `HTTP ${response.status}: ${response.statusText}`;
  }
  throw new Error(errorMessage);
}

export async function getExecutorImages(
  params?: { includeStatus?: boolean },
  signal?: AbortSignal
): Promise<{ images: ExecutorImageWithStatus[]; count: number }> {
  const path = `${API_BASE_URL}/executor-images`;
  const url = params?.includeStatus ? `${path}?includeStatus=1` : path;
  const response = await fetch(url, {
    method: 'GET',
    cache: 'no-store',
    signal,
  });

  if (!response.ok) await handleResponseError(response);

  const result = await response.json();
  return {
    images: result.images || [],
    count: result.count || 0,
  };
}

export async function getExecutorImage(
  id: string,
  signal?: AbortSignal
): Promise<{ image: ExecutorImage | null }> {
  const response = await fetch(`${API_BASE_URL}/executor-images/${encodeURIComponent(id)}`, {
    cache: 'no-store',
    signal,
  });

  if (!response.ok) await handleResponseError(response);

  const result = await response.json();
  return { image: result.image };
}

export async function getExecutorImageStatus(
  id: string,
  signal?: AbortSignal
): Promise<{ imageId: string; imageRef: string; status: ImageStatus; error?: string }> {
  const response = await fetch(`${API_BASE_URL}/executor-images/${encodeURIComponent(id)}/status`, {
    cache: 'no-store',
    signal,
  });

  if (!response.ok) await handleResponseError(response);

  const result = await response.json();
  return {
    imageId: result.imageId,
    imageRef: result.imageRef,
    status: result.status ?? 'unknown',
    error: result.error,
  };
}

export async function pullExecutorImage(
  id: string,
  signal?: AbortSignal
): Promise<{ imageId: string; imageRef: string; status: 'present' }> {
  const response = await fetch(`${API_BASE_URL}/executor-images/${encodeURIComponent(id)}/sync`, {
    method: 'POST',
    cache: 'no-store',
    signal,
  });

  if (!response.ok) await handleResponseError(response);

  const result = await response.json();
  return result;
}

export interface PullProgressEvent {
  status?: string;
  progress?: string;
  progressDetail?: { current?: number; total?: number };
  id?: string;
}

export type PullStreamCallbacks = {
  onProgress: (event: PullProgressEvent) => void;
  onDone: (result: { status: string; error?: string }) => void;
  onError: (err: Error) => void;
};

/**
 * 通过 SSE 拉取镜像并实时接收进度
 */
export function pullExecutorImageStream(id: string, callbacks: PullStreamCallbacks): () => void {
  const base = API_BASE_URL.startsWith('http')
    ? API_BASE_URL
    : `${window.location.origin}${API_BASE_URL}`;
  const url = `${base}/executor-images/${encodeURIComponent(id)}/sync/stream`;
  const es = new EventSource(url);

  es.addEventListener('progress', ((e: MessageEvent) => {
    try {
      const data = JSON.parse(e.data) as PullProgressEvent;
      callbacks.onProgress(data);
    } catch {
      // ignore parse errors
    }
  }) as EventListener);

  es.addEventListener('done', ((e: MessageEvent) => {
    try {
      const data = JSON.parse(e.data) as { status: string; error?: string };
      callbacks.onDone(data);
    } finally {
      es.close();
    }
  }) as EventListener);

  es.addEventListener('error', ((e: Event) => {
    if (es.readyState === EventSource.CLOSED) return;
    const msgEvent = e as MessageEvent;
    const msg = msgEvent.data
      ? (() => {
          try {
            const d = JSON.parse(msgEvent.data) as { message?: string };
            return d.message ?? 'Pull failed';
          } catch {
            return 'Pull failed';
          }
        })()
      : 'Stream connection failed';
    callbacks.onError(new Error(msg));
    es.close();
  }) as EventListener);

  return () => es.close();
}

export async function createExecutorImage(
  params: ExecutorImageCreate,
  signal?: AbortSignal
): Promise<{ image: ExecutorImage }> {
  const response = await fetch(`${API_BASE_URL}/executor-images`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
    cache: 'no-store',
    signal,
  });

  if (!response.ok) await handleResponseError(response);

  const result = await response.json();
  return { image: result.image };
}

export async function updateExecutorImage(
  id: string,
  params: ExecutorImageUpdate,
  signal?: AbortSignal
): Promise<{ image: ExecutorImage }> {
  const response = await fetch(`${API_BASE_URL}/executor-images/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
    cache: 'no-store',
    signal,
  });

  if (!response.ok) await handleResponseError(response);

  const result = await response.json();
  return { image: result.image };
}

export async function deleteExecutorImage(id: string, signal?: AbortSignal): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/executor-images/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    cache: 'no-store',
    signal,
  });

  if (!response.ok) await handleResponseError(response);
}
