/**
 * Security Middleware Tests
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';

import { securityHeadersMiddleware } from '../middlewares/security.js';

import type { Request, Response, NextFunction } from 'express';

// Mock request factory

function createMockRequest(overrides: Record<string, any> = {}): Partial<Request> {
  return {
    method: 'GET',
    headers: {},
    ip: '127.0.0.1',
    socket: { remoteAddress: '127.0.0.1' } as unknown as Request['socket'],
    get: vi.fn((header: string) => {
      const headers = overrides.headers || {};
      return headers[header.toLowerCase() as keyof typeof headers];
    }) as unknown as Request['get'],
    ...overrides,
  } as Partial<Request>;
}

// Mock response factory
function createMockResponse(): Partial<Response> {
  const headers: Record<string, string> = {};
  return {
    setHeader: vi.fn(function (this: Response, key: string, value: string) {
      headers[key] = value;
      return this;
    }) as unknown as Response['setHeader'],
    getHeader: vi.fn((key: string) => headers[key]),
    status: vi.fn().mockReturnThis(),
    json: vi.fn().mockReturnThis(),
  };
}

describe('Security Middleware', () => {
  let mockReq: Partial<Request>;
  let mockRes: Partial<Response>;
  let nextFn: NextFunction;

  beforeEach(() => {
    mockReq = createMockRequest();
    mockRes = createMockResponse();
    nextFn = vi.fn();
    vi.clearAllMocks();
  });

  describe('securityHeadersMiddleware', () => {
    it('should set X-Content-Type-Options header', () => {
      securityHeadersMiddleware(mockReq as Request, mockRes as Response, nextFn);

      expect(mockRes.setHeader).toHaveBeenCalledWith('X-Content-Type-Options', 'nosniff');
    });

    it('should set X-Frame-Options header', () => {
      securityHeadersMiddleware(mockReq as Request, mockRes as Response, nextFn);

      expect(mockRes.setHeader).toHaveBeenCalledWith('X-Frame-Options', 'DENY');
    });

    it('should set X-XSS-Protection header', () => {
      securityHeadersMiddleware(mockReq as Request, mockRes as Response, nextFn);

      expect(mockRes.setHeader).toHaveBeenCalledWith('X-XSS-Protection', '1; mode=block');
    });

    it('should set Referrer-Policy header', () => {
      securityHeadersMiddleware(mockReq as Request, mockRes as Response, nextFn);

      expect(mockRes.setHeader).toHaveBeenCalledWith(
        'Referrer-Policy',
        'strict-origin-when-cross-origin'
      );
    });

    it('should set Permissions-Policy header', () => {
      securityHeadersMiddleware(mockReq as Request, mockRes as Response, nextFn);

      expect(mockRes.setHeader).toHaveBeenCalledWith(
        'Permissions-Policy',
        expect.stringContaining('camera=()')
      );
    });

    it('should set Cross-Origin-Opener-Policy header', () => {
      securityHeadersMiddleware(mockReq as Request, mockRes as Response, nextFn);

      expect(mockRes.setHeader).toHaveBeenCalledWith('Cross-Origin-Opener-Policy', 'same-origin');
    });

    it('should set Cross-Origin-Resource-Policy header', () => {
      securityHeadersMiddleware(mockReq as Request, mockRes as Response, nextFn);

      expect(mockRes.setHeader).toHaveBeenCalledWith('Cross-Origin-Resource-Policy', 'same-origin');
    });

    it('should call next()', () => {
      securityHeadersMiddleware(mockReq as Request, mockRes as Response, nextFn);

      expect(nextFn).toHaveBeenCalled();
    });
  });
});
