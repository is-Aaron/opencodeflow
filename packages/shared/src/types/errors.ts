/**
 * 共享错误类型定义
 */

import type { ErrorCode } from '../constants/index.js';

// =============================================================================
// 错误基类
// =============================================================================

/**
 * 应用错误基类
 * 所有自定义错误都应继承此类
 */
export class AppError extends Error {
  public readonly code: ErrorCode;
  public readonly statusCode: number;
  public readonly details?: Record<string, unknown>;
  public readonly isOperational: boolean;

  constructor(
    message: string,
    code: ErrorCode,
    statusCode: number = 500,
    details?: Record<string, unknown>,
    isOperational: boolean = true
  ) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
    this.isOperational = isOperational;

    // 维护正确的堆栈跟踪（V8/Node.js 扩展，标准 JS 中可能不存在）
    const captureStackTrace = (
      Error as unknown as {
        captureStackTrace?: (
          targetObject: object,
          constructorOpt?: new (...args: unknown[]) => object
        ) => void;
      }
    ).captureStackTrace;
    if (typeof captureStackTrace === 'function') {
      captureStackTrace(this, this.constructor as new (...args: unknown[]) => object);
    }
  }

  /**
   * 转换为可序列化的对象
   */
  toJSON(): Record<string, unknown> {
    return {
      name: this.name,
      message: this.message,
      code: this.code,
      statusCode: this.statusCode,
      details: this.details,
      stack: this.stack,
    };
  }
}

// =============================================================================
// 领域错误
// =============================================================================

/**
 * 验证错误
 */
export class ValidationError extends AppError {
  public readonly validationErrors: string[];

  constructor(message: string, validationErrors: string[] = [], details?: Record<string, unknown>) {
    super(message, 'VALIDATION_ERROR', 400, details);
    this.name = 'ValidationError';
    this.validationErrors = validationErrors;
  }
}

/**
 * 认证错误
 */
export class AuthenticationError extends AppError {
  constructor(
    message: string = 'Authentication failed',
    code: ErrorCode = 'AUTHENTICATION_ERROR',
    details?: Record<string, unknown>
  ) {
    super(message, code, 401, details);
    this.name = 'AuthenticationError';
  }
}

/**
 * 授权错误
 */
export class AuthorizationError extends AppError {
  constructor(message: string = 'Access denied', details?: Record<string, unknown>) {
    super(message, 'AUTH_REQUIRED', 403, details);
    this.name = 'AuthorizationError';
  }
}

/**
 * 资源不存在错误
 */
export class NotFoundError extends AppError {
  public readonly resourceType: string;
  public readonly resourceId?: string;

  constructor(resourceType: string, resourceId?: string, details?: Record<string, unknown>) {
    super(
      `${resourceType}${resourceId ? ` (${resourceId})` : ''} not found`,
      'NOT_FOUND',
      404,
      details
    );
    this.name = 'NotFoundError';
    this.resourceType = resourceType;
    this.resourceId = resourceId;
  }
}

/**
 * 执行错误
 */
export class ExecutionError extends AppError {
  public readonly exitCode?: number;
  public readonly stderr?: string;

  constructor(
    message: string,
    code: ErrorCode = 'EXECUTION_FAILED',
    exitCode?: number,
    stderr?: string,
    details?: Record<string, unknown>
  ) {
    super(message, code, 500, details);
    this.name = 'ExecutionError';
    this.exitCode = exitCode;
    this.stderr = stderr;
  }
}

/**
 * 超时错误
 */
export class TimeoutError extends AppError {
  public readonly timeoutMs: number;

  constructor(message: string, timeoutMs: number, details?: Record<string, unknown>) {
    super(message, 'EXECUTION_TIMEOUT', 504, details);
    this.name = 'TimeoutError';
    this.timeoutMs = timeoutMs;
  }
}

/**
 * 速率限制错误
 */
export class RateLimitError extends AppError {
  public readonly retryAfter?: number;

  constructor(
    message: string = 'Too many requests',
    retryAfter?: number,
    details?: Record<string, unknown>
  ) {
    super(message, 'RATE_LIMIT_EXCEEDED', 429, { ...details, retryAfter });
    this.name = 'RateLimitError';
    this.retryAfter = retryAfter;
  }
}

/**
 * CLI 错误
 */
export class CliError extends AppError {
  constructor(message: string, code: ErrorCode = 'CLI_ERROR', details?: Record<string, unknown>) {
    super(message, code, 503, details);
    this.name = 'CliError';
  }
}

/**
 * 工作流错误
 */
export class WorkflowError extends AppError {
  public readonly workflowId?: string;
  public readonly nodeId?: string;

  constructor(
    message: string,
    code: ErrorCode = 'WORKFLOW_EXECUTION_FAILED',
    workflowId?: string,
    nodeId?: string,
    details?: Record<string, unknown>
  ) {
    super(message, code, 500, { ...details, workflowId, nodeId });
    this.name = 'WorkflowError';
    this.workflowId = workflowId;
    this.nodeId = nodeId;
  }
}

/**
 * 会话错误
 */
export class SessionError extends AppError {
  public readonly sessionId?: string;

  constructor(
    message: string,
    code: ErrorCode = 'SESSION_NOT_FOUND',
    sessionId?: string,
    details?: Record<string, unknown>
  ) {
    super(message, code, 404, { ...details, sessionId });
    this.name = 'SessionError';
    this.sessionId = sessionId;
  }
}

// =============================================================================
// 类型守卫
// =============================================================================

/**
 * 判断是否是 AppError 实例
 */
export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError;
}

/**
 * 判断是否是操作型错误（可预期的错误）
 */
export function isOperationalError(error: unknown): boolean {
  return isAppError(error) && error.isOperational;
}

/**
 * 从未知错误创建 AppError
 */
export function toAppError(error: unknown): AppError {
  if (isAppError(error)) {
    return error;
  }

  if (error instanceof Error) {
    return new AppError(error.message, 'UNKNOWN_ERROR', 500, { originalError: error.name });
  }

  return new AppError(String(error), 'UNKNOWN_ERROR', 500);
}
