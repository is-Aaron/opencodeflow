/**
 * 验证中间件测试
 */

import { describe, it, expect, vi } from 'vitest';
import { z } from 'zod';

import { validateBody, validateQuery, validateParams } from '../middlewares/validation.js';

import type { Request, Response } from 'express';

// 创建模拟对象
function createMockRequest(
  overrides: {
    body?: unknown;
    query?: Record<string, string>;
    params?: Record<string, string>;
  } = {}
): Request {
  return {
    body: overrides.body ?? {},
    query: overrides.query ?? {},
    params: overrides.params ?? {},
  } as Request;
}

function createMockResponse(): Response {
  const res: Partial<Response> = {
    status: vi.fn().mockReturnThis(),
    json: vi.fn().mockReturnThis(),
  };
  return res as Response;
}

describe('Validation Middleware', () => {
  // =========================================================================
  // validateBody
  // =========================================================================
  describe('validateBody', () => {
    const schema = z.object({
      name: z.string().min(1),
      age: z.number().positive(),
    });

    it('should pass valid data through', () => {
      const req = createMockRequest({ body: { name: 'John', age: 25 } });
      const res = createMockResponse();
      const next = vi.fn();

      const middleware = validateBody(schema);
      middleware(req, res, next);

      expect(next).toHaveBeenCalledWith();
      expect(req.body).toEqual({ name: 'John', age: 25 });
    });

    it('should call next with error for invalid data', () => {
      const req = createMockRequest({ body: { name: '', age: -5 } });
      const res = createMockResponse();
      const next = vi.fn();

      const middleware = validateBody(schema);
      middleware(req, res, next);

      expect(next).toHaveBeenCalledWith(expect.any(Error));
    });

    it('should apply default values', () => {
      const schemaWithDefaults = z.object({
        name: z.string(),
        active: z.boolean().default(true),
      });

      const req = createMockRequest({ body: { name: 'John' } });
      const res = createMockResponse();
      const next = vi.fn();

      const middleware = validateBody(schemaWithDefaults);
      middleware(req, res, next);

      expect(next).toHaveBeenCalledWith();
      expect(req.body).toEqual({ name: 'John', active: true });
    });
  });

  // =========================================================================
  // validateQuery
  // =========================================================================
  describe('validateQuery', () => {
    const schema = z.object({
      limit: z.number().int().min(1).max(100).default(20),
    });

    it('should pass valid numeric string query param (coerced)', () => {
      const req = createMockRequest({ query: { limit: '50' } });
      const res = createMockResponse();
      const next = vi.fn();

      const middleware = validateQuery(schema);
      middleware(req, res, next);

      expect(next).toHaveBeenCalledWith();
      // The coerced value should be written back
      expect(req.query.limit).toBe(50);
    });

    it('should apply defaults when query param is absent', () => {
      const req = createMockRequest({ query: {} });
      const res = createMockResponse();
      const next = vi.fn();

      const middleware = validateQuery(schema);
      middleware(req, res, next);

      expect(next).toHaveBeenCalledWith();
      expect(req.query.limit).toBe(20);
    });

    it('should reject invalid query param', () => {
      const limitSchema = z.object({
        limit: z.number().int().min(1).max(100),
      });

      const req = createMockRequest({ query: { limit: 'abc' } });
      const res = createMockResponse();
      const next = vi.fn();

      const middleware = validateQuery(limitSchema);
      middleware(req, res, next);

      expect(next).toHaveBeenCalledWith(expect.any(Error));
    });
  });

  // =========================================================================
  // validateParams
  // =========================================================================
  describe('validateParams', () => {
    const schema = z.object({
      sessionId: z.string().min(1).max(256),
    });

    it('should pass valid params through', () => {
      const req = createMockRequest({ params: { sessionId: 'sess-123' } });
      const res = createMockResponse();
      const next = vi.fn();

      const middleware = validateParams(schema);
      middleware(req, res, next);

      expect(next).toHaveBeenCalledWith();
    });

    it('should reject empty required param', () => {
      const req = createMockRequest({ params: { sessionId: '' } });
      const res = createMockResponse();
      const next = vi.fn();

      const middleware = validateParams(schema);
      middleware(req, res, next);

      expect(next).toHaveBeenCalledWith(expect.any(Error));
    });

    it('should reject missing required param', () => {
      const req = createMockRequest({ params: {} });
      const res = createMockResponse();
      const next = vi.fn();

      const middleware = validateParams(schema);
      middleware(req, res, next);

      expect(next).toHaveBeenCalledWith(expect.any(Error));
    });
  });
});
