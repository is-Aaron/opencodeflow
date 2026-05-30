/**
 * 会话管理 Controller
 */

import { sendSuccess, sendNotFoundError, sendValidationError } from '../../utils/response.js';
import {
  getSessionHistory,
  findSession,
  deleteSession,
  clearHistory,
  getHistoryStats,
} from '../../utils/sessionHistory.js';

import type { SessionsApiResponse, SessionStatsResponse } from '../../types/responses.js';
import type { Request, Response, NextFunction } from 'express';

/**
 * 获取会话历史列表
 */
export async function getSessions(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    // limit is already validated and coerced by validateGetSessionsQuery middleware
    const limit = (req.query.limit as unknown as number) || 20;
    const sessions = await getSessionHistory(limit);

    const response: SessionsApiResponse = {
      success: true,
      sessions,
      count: sessions.length,
    };

    sendSuccess(res, response);
  } catch (error) {
    next(error);
  }
}

/**
 * 获取会话历史统计信息
 */
export async function getSessionStats(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const stats = await getHistoryStats();

    const response: SessionStatsResponse = {
      success: true,
      stats,
    };

    sendSuccess(res, response);
  } catch (error) {
    next(error);
  }
}

/**
 * 获取指定会话的详细信息
 */
export async function getSessionDetail(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { sessionId } = req.params;

    if (!sessionId) {
      sendValidationError(res, 'Session ID is required', 'Provide session ID');
      return;
    }

    const session = await findSession(sessionId);

    if (!session) {
      sendNotFoundError(res, 'Session not found', 'Specified session record not found');
      return;
    }

    sendSuccess(res, { session });
  } catch (error) {
    next(error);
  }
}

/**
 * 删除指定会话
 */
export async function deleteSessionRecord(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { sessionId } = req.params;

    if (!sessionId) {
      sendValidationError(res, 'Session ID is required', 'Provide session ID');
      return;
    }

    const deleted = await deleteSession(sessionId);

    if (!deleted) {
      sendNotFoundError(res, 'Session not found', 'Specified session record not found');
      return;
    }

    sendSuccess(res, { message: 'Session record deleted' });
  } catch (error) {
    next(error);
  }
}

/**
 * 清空所有会话历史
 */
export async function clearAllSessions(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    await clearHistory();

    sendSuccess(res, { message: 'All session history cleared' });
  } catch (error) {
    next(error);
  }
}
