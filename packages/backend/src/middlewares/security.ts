/**
 * 安全中间件
 * 提供请求 ID、敏感信息过滤等安全功能
 */

import { generateId } from '@workspace/shared';

import { env } from '../config/env.js';
import { HEADERS } from '../constants/index.js';

import type { RequestWithId } from '../types/index.js';
import type { Request, Response, NextFunction } from 'express';

/**
 * 生成安全的请求 ID，格式 {prefix}-{timestamp}-{nanoid}
 */
export function generateSecureId(prefix: string = 'req'): string {
  return generateId(prefix || 'req');
}

/**
 * 请求 ID 中间件
 * 为每个请求分配唯一 ID，便于追踪和调试
 *
 * 注意：后续中间件和处理器可使用 RequestWithId 类型访问 requestId
 */
export function requestIdMiddleware(req: Request, res: Response, next: NextFunction): void {
  const requestId =
    (req.headers[HEADERS.REQUEST_ID.toLowerCase()] as string) || generateSecureId('req');

  // 设置请求 ID 到请求对象
  (req as RequestWithId).requestId = requestId;

  // 设置响应头
  res.setHeader(HEADERS.REQUEST_ID, requestId);

  next();
}

const isDevelopment = env.isDevelopment;

/**
 * 安全响应头增强
 * 补充 helmet 未覆盖的头部
 */
export function securityHeadersMiddleware(_req: Request, res: Response, next: NextFunction): void {
  // 防止 MIME 类型嗅探
  res.setHeader('X-Content-Type-Options', 'nosniff');

  // 防止点击劫持
  res.setHeader('X-Frame-Options', 'DENY');

  // XSS 过滤（现代浏览器已内置）
  res.setHeader('X-XSS-Protection', '1; mode=block');

  // 不缓存敏感响应
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');

  // Referrer Policy - prevent leaking URLs to third parties
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

  // Permissions Policy - disable unnecessary browser features
  res.setHeader(
    'Permissions-Policy',
    'camera=(), microphone=(), geolocation=(), interest-cohort=()'
  );

  // Cross-Origin policies for enhanced isolation
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');

  // HSTS - only in production (strict transport security)
  if (!isDevelopment) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
  }

  next();
}
