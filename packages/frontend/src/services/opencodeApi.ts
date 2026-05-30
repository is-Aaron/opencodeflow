/**
 * Execute API 服务
 * 提供与后端 /api/opencode 执行接口交互的统一方法（底层使用 OpenCode CLI）
 *
 * 特性：
 * - 统一的响应格式解析
 * - AbortController 支持
 * - 取消执行支持
 * - 完整的新选项支持
 */

import { getApiBaseUrl } from '../config/env';

import type {
  ExecuteRequest,
  ExecuteResponse,
  SessionRecord,
  UsageStats,
  SessionStats,
} from '@workspace/shared';

const API_BASE_URL = getApiBaseUrl();

// ==================== 类型定义 ====================
// Types are imported from @workspace/shared where possible.
// Local types are defined only when they extend or differ from shared types.

/**
 * 执行选项（从 ExecuteRequest 派生，去掉 prompt 字段）
 */
export type ExecuteOptions = Omit<ExecuteRequest, 'prompt'>;

/**
 * 执行结果（扩展 ExecuteResponse，增加 error 字段用于前端错误处理）
 */
export interface ExecuteResult extends ExecuteResponse {
  error?: string;
}

// Re-export shared types for convenience
export type { SessionRecord, UsageStats, SessionStats };

/**
 * 流式进度回调
 */
export type StreamProgressCallback = (chunk: string) => void;

/**
 * 流式日志回调
 */
export type StreamLogCallback = (
  level: 'info' | 'warn' | 'error',
  message: string,
  data?: Record<string, unknown>
) => void;

// ==================== 工具函数 ====================

/**
 * 解析 API 响应
 *
 * 后端返回格式为 { success: true, ...payload }（扁平展开），
 * 此函数从响应信封中提取有效载荷字段，剥离 success 标记。
 */
function parseApiResponse<T>(result: Record<string, unknown>): T {
  const { success: _, ...payload } = result;
  return payload as T;
}

/**
 * 创建请求头（不携带 API Key，由 backend .env MINIMAX_API_KEY 提供）
 */
function createHeaders(): Record<string, string> {
  return { 'Content-Type': 'application/json' };
}

/**
 * API 错误类
 */
export class ApiError extends Error {
  public readonly statusCode: number;
  public readonly details?: string;

  constructor(message: string, statusCode: number, details?: string) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.details = details;
  }
}

/**
 * 处理 fetch 响应错误
 */
async function handleResponseError(response: Response): Promise<never> {
  let errorMessage = 'API request failed';
  let details: string | undefined;

  try {
    const error = await response.json();
    errorMessage = error.message || error.error || errorMessage;
    details = error.details;
  } catch {
    errorMessage = `HTTP ${response.status}: ${response.statusText}`;
  }

  throw new ApiError(errorMessage, response.status, details);
}

// ==================== 活跃的取消控制器 ====================

/**
 * 活跃的请求映射（用于取消）
 */
const activeRequests = new Map<string, AbortController>();

/**
 * 取消指定请求
 */
export function cancelRequest(requestId: string): boolean {
  const controller = activeRequests.get(requestId);
  if (controller) {
    controller.abort();
    activeRequests.delete(requestId);
    return true;
  }
  return false;
}

/**
 * 取消所有活跃请求
 */
export function cancelAllRequests(): void {
  activeRequests.forEach((controller) => controller.abort());
  activeRequests.clear();
}

// ==================== API 方法 ====================

/**
 * 执行 CLI 命令（非流式，底层 OpenCode）
 */
export const executeOpenCodeCommand = async (
  prompt: string,
  options: ExecuteOptions = {},
  signal?: AbortSignal
): Promise<ExecuteResult> => {
  const response = await fetch(`${API_BASE_URL}/opencode/execute`, {
    method: 'POST',
    headers: createHeaders(),
    body: JSON.stringify({
      prompt,
      ...options,
      stream: false,
    }),
    signal,
  });

  if (!response.ok) {
    await handleResponseError(response);
  }

  const result = await response.json();
  return parseApiResponse<ExecuteResult>(result);
};

/**
 * 执行 CLI 命令（流式输出，底层 OpenCode）
 *
 * @returns 包含取消函数和结果 Promise 的对象
 */
export const executeOpenCodeCommandStream = async (
  prompt: string,
  onProgress: StreamProgressCallback,
  options: ExecuteOptions = {},
  signal?: AbortSignal
): Promise<{ result: ExecuteResult; contextId?: string }> => {
  const response = await fetch(`${API_BASE_URL}/opencode/execute`, {
    method: 'POST',
    headers: createHeaders(),
    body: JSON.stringify({
      prompt,
      ...options,
      stream: true,
    }),
    signal,
  });

  if (!response.ok) {
    await handleResponseError(response);
  }

  // 获取执行上下文 ID（用于取消）
  const contextId = response.headers.get('X-Context-Id') || undefined;

  // 检查是否是流式响应
  const contentType = response.headers.get('content-type');
  if (contentType?.includes('application/json')) {
    // 非流式响应
    const result = await response.json();
    return { result: parseApiResponse<ExecuteResult>(result), contextId };
  }

  // 流式读取响应
  const reader = response.body?.getReader();
  const decoder = new TextDecoder();
  let fullOutput = '';
  let extractedSessionId = '';

  if (reader) {
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value, { stream: true });
        fullOutput += chunk;

        // 提取 session ID（优先 [Session ID: xxx] 行；逐 chunk 检查，最后用 fullOutput 兜底，避免跨 chunk 截断）
        if (!extractedSessionId) {
          const sessionMatch = fullOutput.match(/\[Session ID: ([^\]]+)\]/);
          if (sessionMatch?.[1]) {
            extractedSessionId = sessionMatch[1];
          }
        }

        // 回调进度
        onProgress(chunk);
      }
    } finally {
      reader.releaseLock();
    }
  }

  return {
    result: {
      success: true,
      stdout: fullOutput,
      stderr: '',
      exitCode: 0,
      sessionId: extractedSessionId || undefined,
      contextId,
    },
    contextId,
  };
};

/**
 * 取消正在执行的命令（服务端取消）
 */
export const cancelExecution = async (
  contextId: string,
  signal?: AbortSignal
): Promise<{ cancelled: boolean; contextId: string }> => {
  const response = await fetch(`${API_BASE_URL}/opencode/cancel`, {
    method: 'POST',
    headers: createHeaders(),
    body: JSON.stringify({ contextId }),
    signal,
  });

  if (!response.ok) {
    await handleResponseError(response);
  }

  const result = await response.json();
  return parseApiResponse<{ cancelled: boolean; contextId: string }>(result);
};

/**
 * 获取 API 使用统计
 */
export const getUsageStats = async (signal?: AbortSignal): Promise<UsageStats> => {
  const response = await fetch(`${API_BASE_URL}/opencode/usage`, {
    method: 'GET',
    headers: createHeaders(),
    signal,
  });

  if (!response.ok) {
    await handleResponseError(response);
  }

  const result = await response.json();
  const data = parseApiResponse<{ stats: UsageStats }>(result);
  return data.stats;
};

/**
 * 获取会话历史列表
 */
export const getSessionHistory = async (
  limit: number = 20,
  signal?: AbortSignal
): Promise<{ sessions: SessionRecord[]; count: number }> => {
  const response = await fetch(`${API_BASE_URL}/opencode/sessions?limit=${limit}`, {
    method: 'GET',
    signal,
  });

  if (!response.ok) {
    await handleResponseError(response);
  }

  const result = await response.json();
  return parseApiResponse<{ sessions: SessionRecord[]; count: number }>(result);
};

/**
 * 获取会话统计信息
 */
export const getSessionStats = async (signal?: AbortSignal): Promise<SessionStats> => {
  const response = await fetch(`${API_BASE_URL}/opencode/sessions/stats`, {
    method: 'GET',
    signal,
  });

  if (!response.ok) {
    await handleResponseError(response);
  }

  const result = await response.json();
  const data = parseApiResponse<{ stats: SessionStats }>(result);
  return data.stats;
};

/**
 * 获取会话详情
 */
export const getSessionDetail = async (
  sessionId: string,
  signal?: AbortSignal
): Promise<SessionRecord> => {
  const response = await fetch(`${API_BASE_URL}/opencode/sessions/${sessionId}`, {
    method: 'GET',
    signal,
  });

  if (!response.ok) {
    await handleResponseError(response);
  }

  const result = await response.json();
  const data = parseApiResponse<{ session: SessionRecord }>(result);
  return data.session;
};

/**
 * 删除指定会话
 */
export const deleteSession = async (
  sessionId: string,
  signal?: AbortSignal
): Promise<{ message: string }> => {
  const response = await fetch(`${API_BASE_URL}/opencode/sessions/${sessionId}`, {
    method: 'DELETE',
    signal,
  });

  if (!response.ok) {
    await handleResponseError(response);
  }

  const result = await response.json();
  return parseApiResponse<{ message: string }>(result);
};

/**
 * 清空所有会话历史
 */
export const clearAllSessions = async (signal?: AbortSignal): Promise<{ message: string }> => {
  const response = await fetch(`${API_BASE_URL}/opencode/sessions`, {
    method: 'DELETE',
    signal,
  });

  if (!response.ok) {
    await handleResponseError(response);
  }

  const result = await response.json();
  return parseApiResponse<{ message: string }>(result);
};

// ==================== 默认导出 ====================

export default {
  // 请求管理
  cancelRequest,
  cancelAllRequests,

  // API 方法
  executeOpenCodeCommand,
  executeOpenCodeCommandStream,
  cancelExecution,
  getUsageStats,
  getSessionHistory,
  getSessionStats,
  getSessionDetail,
  deleteSession,
  clearAllSessions,
};
