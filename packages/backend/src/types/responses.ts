/**
 * 响应类型定义
 *
 * Re-exports shared response types from @workspace/shared for backward compatibility.
 */

export type {
  ApiResponse,
  ExecuteResponse,
  CancelResponse,
  SessionRecord,
  SessionsResponse,
  SessionStats,
  UsageStats,
} from '@workspace/shared';

// Additional backend-specific response types
/**
 * Sessions response with success flag (backend-specific wrapper)
 */
export interface SessionsApiResponse {
  success: boolean;
  sessions: import('@workspace/shared').SessionRecord[];
  count: number;
}

/**
 * Session statistics response (backend-specific wrapper)
 */
export interface SessionStatsResponse {
  success: boolean;
  stats: import('@workspace/shared').SessionStats;
}

/**
 * Usage statistics response (backend-specific wrapper)
 */
export interface UsageStatsResponse {
  success: boolean;
  stats: import('@workspace/shared').UsageStats;
}
