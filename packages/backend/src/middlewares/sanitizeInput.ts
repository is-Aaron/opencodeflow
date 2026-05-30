/**
 * 输入清理中间件
 * 自动清理请求体中的危险内容
 *
 * 功能：
 * - XSS 防护
 * - 路径遍历防护
 * - 注入攻击检测
 * - 安全审计日志
 */

import { auditLogger } from '../utils/auditLogger.js';
import logger from '../utils/logger.js';
import { sanitizeString, sanitizePath, containsPotentialInjection } from '../utils/sanitizer.js';

import type { RequestWithId } from '../types/index.js';
import type { Request, Response, NextFunction } from 'express';

/**
 * 配置选项
 */
interface SanitizeOptions {
  /** 需要清理的字段 */
  fields?: string[];
  /** 需要作为路径清理的字段 */
  pathFields?: string[];
  /** 是否检查注入攻击 */
  checkInjection?: boolean;
  /** 是否记录可疑输入 */
  logSuspicious?: boolean;
}

/**
 * 默认配置
 */
const defaultOptions: Required<SanitizeOptions> = {
  fields: ['prompt', 'message', 'content', 'description', 'name'],
  pathFields: ['cwd', 'path', 'directory'],
  checkInjection: true,
  logSuspicious: true,
};

/**
 * 创建输入清理中间件
 */
export function createSanitizeMiddleware(options: SanitizeOptions = {}) {
  const config = { ...defaultOptions, ...options };

  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.body || typeof req.body !== 'object') {
      next();
      return;
    }

    const sanitizedBody = { ...req.body };
    let hasSuspiciousContent = false;

    // 清理字符串字段
    for (const field of config.fields) {
      if (typeof sanitizedBody[field] === 'string') {
        const original = sanitizedBody[field] as string;

        // 检查注入攻击
        if (config.checkInjection && containsPotentialInjection(original)) {
          hasSuspiciousContent = true;
          if (config.logSuspicious) {
            const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
            const requestId = (req as RequestWithId).requestId;

            logger.warn('Security', 'Potential injection detected in request body', {
              field,
              contentPreview: original.substring(0, 100),
            });

            // Log to audit trail
            auditLogger.logSuspiciousInput(field, clientIp, req.path, requestId);
          }
        }

        sanitizedBody[field] = sanitizeString(original);
      }
    }

    // 清理路径字段
    for (const field of config.pathFields) {
      if (typeof sanitizedBody[field] === 'string') {
        sanitizedBody[field] = sanitizePath(sanitizedBody[field] as string);
      }
    }

    // 更新请求体
    req.body = sanitizedBody;

    // 标记可疑请求
    if (hasSuspiciousContent) {
      (req as Request & { suspicious?: boolean }).suspicious = true;
    }

    next();
  };
}

/**
 * 默认的输入清理中间件
 * 使用默认配置
 */
export const sanitizeInput = createSanitizeMiddleware();
