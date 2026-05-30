/**
 * 请求验证中间件
 * 使用 zod 进行运行时请求验证
 */

import { createValidationError } from './errorHandler.js';

import type { Request, Response, NextFunction } from 'express';
import type { z } from 'zod';

/**
 * Format Zod issues into a human-readable error string.
 */
function formatZodErrors(issues: z.core.$ZodIssue[]): string {
  return issues
    .map((issue) => {
      const path = issue.path.join('.');
      return path ? `${path}: ${issue.message}` : issue.message;
    })
    .join('; ');
}

/**
 * 验证请求体的中间件工厂
 */
export function validateBody<T extends z.ZodTypeAny>(schema: T) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body);

    if (!result.success) {
      const error = createValidationError(
        `Validation failed: ${formatZodErrors(result.error.issues)}`
      );
      next(error);
      return;
    }

    // 将验证后的数据替换到 req.body
    req.body = result.data;
    next();
  };
}

/**
 * 验证查询参数的中间件工厂
 * 将验证后的数据写回 req.query
 */
export function validateQuery<T extends z.ZodTypeAny>(schema: T) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    // Coerce numeric strings in query params before validation
    const coerced: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(req.query)) {
      if (typeof value === 'string' && /^\d+$/.test(value)) {
        coerced[key] = Number(value);
      } else {
        coerced[key] = value;
      }
    }

    const result = schema.safeParse(coerced);

    if (!result.success) {
      const error = createValidationError(
        `Query validation failed: ${formatZodErrors(result.error.issues)}`
      );
      next(error);
      return;
    }

    // 将验证后的数据合并回 req.query（保留其他查询参数）
    Object.assign(req.query, result.data);
    next();
  };
}

/**
 * 验证路由参数的中间件工厂
 */
export function validateParams<T extends z.ZodTypeAny>(schema: T) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.params);

    if (!result.success) {
      const error = createValidationError(
        `Params validation failed: ${formatZodErrors(result.error.issues)}`
      );
      next(error);
      return;
    }

    next();
  };
}
