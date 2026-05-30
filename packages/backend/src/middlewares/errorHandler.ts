import { AppError, isAppError, type ErrorCode } from '@workspace/shared';

import { env } from '../config/env.js';
import { ERROR_CODES } from '../constants/index.js';
import logger from '../utils/logger.js';

import type { RequestWithId } from '../types/index.js';
import type { Request, Response, NextFunction } from 'express';

const isDevelopment = env.isDevelopment;

// Re-export AppError for backward compatibility
export { AppError };

/**
 * 统一错误响应格式
 */
export interface ErrorResponse {
  success: false;
  error: {
    message: string;
    code: ErrorCode;
    details?: string;
    stack?: string;
  };
  requestId?: string;
}

export const errorHandler = (
  err: Error | AppError,
  req: Request,
  res: Response,
  _next: NextFunction
): void => {
  const requestId = (req as RequestWithId).requestId;

  // 提取错误信息
  let statusCode: number;
  let errorCode: ErrorCode;
  let isOperational: boolean;
  let errorDetails: Record<string, unknown> = {};

  if (isAppError(err)) {
    statusCode = err.statusCode;
    errorCode = err.code;
    isOperational = err.isOperational;
    errorDetails = err.details ?? {};
  } else {
    statusCode = 500;
    errorCode = ERROR_CODES.UNKNOWN_ERROR;
    isOperational = false;
  }

  // 使用 logger 记录错误
  logger.error('ErrorHandler', err.message, err, {
    statusCode,
    code: errorCode,
    requestId,
    path: req.path,
    method: req.method,
    ...errorDetails,
  });

  const errorResponse: ErrorResponse = {
    success: false,
    error: {
      message: isOperational ? err.message : 'Internal Server Error',
      code: errorCode,
    },
    requestId,
  };

  // 只在开发环境显示堆栈和详细错误信息
  if (isDevelopment) {
    errorResponse.error.stack = err.stack;
    errorResponse.error.details = err.message;
  }

  res.status(statusCode).json(errorResponse);
};

// Re-export error types from shared for backward compatibility
export {
  ValidationError,
  AuthenticationError,
  NotFoundError,
  RateLimitError,
  ExecutionError,
  TimeoutError,
  isAppError,
} from '@workspace/shared';

/**
 * 创建应用错误
 * @deprecated Use the error classes from @workspace/shared instead
 */
export const createError = (
  message: string,
  statusCode: number = 500,
  code: ErrorCode = ERROR_CODES.UNKNOWN_ERROR
): AppError => {
  return new AppError(message, code, statusCode);
};

/**
 * 创建验证错误
 * @deprecated Use ValidationError class instead
 */
export const createValidationError = (message: string): AppError => {
  return new AppError(message, ERROR_CODES.VALIDATION_ERROR, 400);
};

/**
 * 创建认证错误
 * @deprecated Use AuthenticationError class instead
 */
export const createAuthError = (message: string = 'Authentication required'): AppError => {
  return new AppError(message, ERROR_CODES.AUTH_REQUIRED, 401);
};

/**
 * 创建未找到错误
 * @deprecated Use NotFoundError class instead
 */
export const createNotFoundError = (resource: string = 'Resource'): AppError => {
  return new AppError(`${resource} not found`, ERROR_CODES.NOT_FOUND, 404);
};
