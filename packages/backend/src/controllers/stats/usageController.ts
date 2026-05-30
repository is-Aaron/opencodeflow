/**
 * 使用统计 Controller
 */

import { sendSuccess, sendUnauthorizedError } from '../../utils/response.js';

import type { UsageStatsResponse } from '../../types/responses.js';
import type { Request, Response, NextFunction } from 'express';

/** 使用 backend .env 中的 MINIMAX_API_KEY */
function getBackendApiKey(): string | null {
  return process.env.MINIMAX_API_KEY ?? null;
}

/**
 * 获取用户的 API 使用统计
 * TODO: 从 OpenCode API 或本地数据库获取使用统计
 */
export async function getUsageStats(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const apiKey = getBackendApiKey();

    if (!apiKey) {
      sendUnauthorizedError(res, 'MINIMAX_API_KEY not configured in backend .env');
      return;
    }

    // TODO: Implement real usage tracking via OpenCode API or local database.
    // Currently returns mock data — do not rely on these values.
    const stats: UsageStatsResponse['stats'] = {
      totalCalls: 0,
      callsToday: 0,
      callsThisMonth: 0,
      lastCall: new Date().toISOString(),
      rateLimit: {
        limit: 1000,
        remaining: 1000,
        resetAt: new Date(Date.now() + 3600000).toISOString(),
      },
    };

    sendSuccess(res, { stats, mock: true });
  } catch (error) {
    next(error);
  }
}
