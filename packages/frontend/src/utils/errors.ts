/**
 * 前端错误处理工具
 * 与后端错误系统保持一致
 */

// =============================================================================
// 错误代码（从共享包导入）
// =============================================================================

import { ERROR_CODES as SHARED_ERROR_CODES } from '@workspace/shared';

import type { ErrorCode as SharedErrorCode } from '@workspace/shared';

/**
 * Extended error codes for frontend-specific scenarios
 * Base codes are re-exported from @workspace/shared
 */
export const ERROR_CODES = {
  ...SHARED_ERROR_CODES,
  // Frontend-specific network errors
  NETWORK_ERROR: 'NETWORK_ERROR',
  TIMEOUT_ERROR: 'TIMEOUT_ERROR',
} as const;

export type ErrorCode = SharedErrorCode | 'NETWORK_ERROR' | 'TIMEOUT_ERROR';

// =============================================================================
// 错误消息映射
// =============================================================================

export const ERROR_MESSAGES: Record<ErrorCode, string> = {
  [ERROR_CODES.UNKNOWN_ERROR]: 'Unknown error. Please try again later.',
  [ERROR_CODES.VALIDATION_ERROR]: 'Validation failed',
  [ERROR_CODES.NOT_FOUND]: 'Requested resource not found',

  [ERROR_CODES.AUTH_REQUIRED]: 'Please login',
  [ERROR_CODES.AUTHENTICATION_ERROR]: 'Authentication failed',

  [ERROR_CODES.RATE_LIMIT_EXCEEDED]: 'Too many requests. Please try again later.',
  [ERROR_CODES.INVALID_REQUEST]: 'Invalid request format',
  [ERROR_CODES.MISSING_REQUIRED_FIELD]: 'Missing required field',

  [ERROR_CODES.NETWORK_ERROR]: 'Network error. Check your connection',
  [ERROR_CODES.TIMEOUT_ERROR]: 'Request timeout. Please try again later.',

  [ERROR_CODES.EXECUTION_FAILED]: 'Execution failed',
  [ERROR_CODES.EXECUTION_TIMEOUT]: 'Execution timeout',
  [ERROR_CODES.EXECUTION_CANCELLED]: 'Execution cancelled',

  [ERROR_CODES.CLI_NOT_FOUND]: 'OpenCode CLI not installed',
  [ERROR_CODES.CLI_UNAVAILABLE]: 'OpenCode CLI unavailable',
  [ERROR_CODES.CLI_ERROR]: 'OpenCode CLI execution error',

  [ERROR_CODES.REQUEST_TIMEOUT]: 'Request timeout',

  [ERROR_CODES.WORKFLOW_NOT_FOUND]: 'Workflow not found',
  [ERROR_CODES.WORKFLOW_EXECUTION_FAILED]: 'Workflow execution failed',
  [ERROR_CODES.WORKFLOW_INVALID]: 'Invalid workflow configuration',

  [ERROR_CODES.SESSION_NOT_FOUND]: 'Session not found',
  [ERROR_CODES.SESSION_EXPIRED]: 'Session expired',
};

// =============================================================================
// 错误类
// =============================================================================

/**
 * 应用错误基类
 */
export class AppError extends Error {
  public readonly code: ErrorCode;
  public readonly statusCode: number;
  public readonly timestamp: Date;
  public readonly context: Record<string, unknown>;

  constructor(
    message: string,
    code: ErrorCode = ERROR_CODES.UNKNOWN_ERROR,
    statusCode: number = 500,
    context: Record<string, unknown> = {}
  ) {
    super(message);

    this.name = 'AppError';
    this.code = code;
    this.statusCode = statusCode;
    this.timestamp = new Date();
    this.context = context;
  }

  /**
   * 获取用户友好的错误消息
   */
  getUserMessage(): string {
    return ERROR_MESSAGES[this.code] || this.message;
  }

  /**
   * 转换为 JSON
   */
  toJSON(): Record<string, unknown> {
    return {
      name: this.name,
      message: this.message,
      code: this.code,
      statusCode: this.statusCode,
      timestamp: this.timestamp.toISOString(),
      context: this.context,
    };
  }
}

/**
 * API 错误（从后端响应创建）
 */
export class ApiError extends AppError {
  public readonly requestId?: string;

  constructor(
    message: string,
    code: ErrorCode,
    statusCode: number,
    requestId?: string,
    context?: Record<string, unknown>
  ) {
    super(message, code, statusCode, context);
    this.name = 'ApiError';
    this.requestId = requestId;
  }

  /**
   * 从 API 响应创建错误
   */
  static fromResponse(
    response: {
      success: false;
      error: {
        message: string;
        code: string;
        details?: string;
      };
      requestId?: string;
    },
    statusCode: number
  ): ApiError {
    return new ApiError(
      response.error.message,
      response.error.code as ErrorCode,
      statusCode,
      response.requestId,
      { details: response.error.details }
    );
  }
}

/**
 * 网络错误
 */
export class NetworkError extends AppError {
  constructor(message: string = 'Network connection failed', context?: Record<string, unknown>) {
    super(message, ERROR_CODES.NETWORK_ERROR, 0, context);
    this.name = 'NetworkError';
  }
}

/**
 * 超时错误
 */
export class TimeoutError extends AppError {
  public readonly timeoutMs: number;

  constructor(
    message: string = 'Request timeout',
    timeoutMs: number,
    context?: Record<string, unknown>
  ) {
    super(message, ERROR_CODES.TIMEOUT_ERROR, 408, { ...context, timeoutMs });
    this.name = 'TimeoutError';
    this.timeoutMs = timeoutMs;
  }
}

// =============================================================================
// 错误追踪
// =============================================================================

interface ErrorTrackerConfig {
  enabled: boolean;
  onError?: (error: Error, context?: Record<string, unknown>) => void;
}

class ErrorTracker {
  private config: ErrorTrackerConfig = {
    enabled: true,
  };

  /**
   * 配置错误追踪器
   */
  configure(config: Partial<ErrorTrackerConfig>): void {
    this.config = { ...this.config, ...config };
  }

  /**
   * 捕获错误
   */
  capture(error: Error | AppError, context?: Record<string, unknown>): void {
    if (!this.config.enabled) return;

    // 记录到控制台（开发环境）
    if (process.env.NODE_ENV !== 'production') {
      console.error('[ErrorTracker]', error, context);
    }

    // 调用自定义处理器
    if (this.config.onError) {
      this.config.onError(error, context);
    }

    // 这里可以集成 Sentry 等服务
    // if (window.Sentry) {
    //   window.Sentry.captureException(error, { extra: context });
    // }
  }

  /**
   * 捕获消息
   */
  captureMessage(message: string, level: 'info' | 'warning' | 'error' = 'info'): void {
    if (!this.config.enabled) return;

    if (process.env.NODE_ENV !== 'production') {
      if (level === 'error') {
        console.error('[ErrorTracker]', message);
      } else if (level === 'warning') {
        console.warn('[ErrorTracker]', message);
      } else {
        console.info('[ErrorTracker]', message);
      }
    }
  }
}

// 导出单例
export const errorTracker = new ErrorTracker();

// =============================================================================
// 工具函数
// =============================================================================

/**
 * 判断是否为 AppError
 */
export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError;
}

/**
 * 判断是否为 ApiError
 */
export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

/**
 * 获取错误消息
 */
export function getErrorMessage(error: unknown): string {
  if (error instanceof AppError) {
    return error.getUserMessage();
  }
  if (error instanceof Error) {
    return error.message;
  }
  if (typeof error === 'string') {
    return error;
  }
  return ERROR_MESSAGES[ERROR_CODES.UNKNOWN_ERROR];
}

/**
 * 获取错误代码
 */
export function getErrorCode(error: unknown): ErrorCode {
  if (error instanceof AppError) {
    return error.code;
  }
  return ERROR_CODES.UNKNOWN_ERROR;
}

/**
 * 包装错误
 */
export function wrapError(error: unknown): AppError {
  if (error instanceof AppError) {
    return error;
  }

  if (error instanceof Error) {
    return new AppError(error.message);
  }

  return new AppError(String(error));
}

/**
 * 判断是否为网络错误
 */
export function isNetworkError(error: unknown): boolean {
  if (error instanceof NetworkError) return true;
  if (error instanceof TypeError && error.message === 'Failed to fetch') return true;
  return false;
}

/**
 * 判断是否为认证错误
 */
export function isAuthError(error: unknown): boolean {
  if (error instanceof AppError) {
    return ([ERROR_CODES.AUTH_REQUIRED, ERROR_CODES.AUTHENTICATION_ERROR] as string[]).includes(
      error.code
    );
  }
  return false;
}

/**
 * 判断错误是否可重试
 */
export function isRetryableError(error: unknown): boolean {
  if (error instanceof AppError) {
    return (
      [
        ERROR_CODES.NETWORK_ERROR,
        ERROR_CODES.TIMEOUT_ERROR,
        ERROR_CODES.RATE_LIMIT_EXCEEDED,
        ERROR_CODES.CLI_UNAVAILABLE,
      ] as string[]
    ).includes(error.code);
  }
  return isNetworkError(error);
}
