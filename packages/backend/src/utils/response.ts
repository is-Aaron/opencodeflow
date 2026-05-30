/**
 * HTTP 响应工具函数
 *
 * 提供统一的 API 响应格式，确保所有端点返回一致的结构
 */

import type { Response } from 'express';

/**
 * 发送成功响应
 * @param res Express Response 对象
 * @param data 响应数据
 * @param statusCode HTTP 状态码（默认 200）
 */
export function sendSuccess(res: Response, data: object, statusCode = 200): void {
  res.status(statusCode).json({
    success: true,
    ...data,
  });
}

/**
 * 发送错误响应
 * @param res Express Response 对象
 * @param message 错误消息
 * @param statusCode HTTP 状态码（默认 500）
 * @param options 附加选项
 */
export function sendError(
  res: Response,
  message: string,
  statusCode = 500,
  options?: { details?: string }
): void {
  const body: Record<string, unknown> = {
    success: false,
    error: {
      message,
      ...(options?.details ? { details: options.details } : {}),
    },
  };
  res.status(statusCode).json(body);
}

/**
 * 发送 400 验证错误响应
 */
export function sendValidationError(res: Response, message: string, details?: string): void {
  sendError(res, message, 400, details ? { details } : undefined);
}

/**
 * 发送 401 认证错误响应
 */
export function sendUnauthorizedError(res: Response, message: string, details?: string): void {
  sendError(res, message, 401, details ? { details } : undefined);
}

/**
 * 发送 404 未找到错误响应
 */
export function sendNotFoundError(res: Response, message: string, details?: string): void {
  sendError(res, message, 404, details ? { details } : undefined);
}

/**
 * 发送 429 请求过多错误响应
 */
export function sendTooManyRequestsError(res: Response, message: string, details?: string): void {
  sendError(res, message, 429, details ? { details } : undefined);
}

/**
 * 发送 503 服务不可用错误响应
 */
export function sendServiceUnavailableError(
  res: Response,
  message: string,
  details?: string
): void {
  sendError(res, message, 503, details ? { details } : undefined);
}
