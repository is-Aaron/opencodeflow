/**
 * API 密钥验证 Controller
 *
 * 检查 backend .env 中的 MINIMAX_API_KEY 是否已配置
 */

import { sendSuccess, sendUnauthorizedError } from '../../utils/response.js';

import type { Request, Response, NextFunction } from 'express';

/**
 * 验证 backend API Key 是否已配置
 */
export async function verifyApiKey(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const apiKey = process.env.MINIMAX_API_KEY;

    if (!apiKey || apiKey.length < 20) {
      sendUnauthorizedError(
        res,
        'MINIMAX_API_KEY not configured or invalid',
        'Set MINIMAX_API_KEY in backend .env (min 20 chars)'
      );
      return;
    }

    sendSuccess(res, {
      valid: true,
      message: 'MINIMAX_API_KEY is configured',
      keyPreview: `${apiKey.substring(0, Math.min(10, apiKey.length))}...${apiKey.substring(Math.max(0, apiKey.length - 4))}`,
    });
  } catch (error) {
    next(error);
  }
}
