/**
 * 请求参数验证中间件
 * 使用 zod 进行运行时验证
 */

import {
  ExecuteRequestSchema,
  CancelExecutionRequestSchema,
  GetSessionsRequestSchema,
  SessionIdParamSchema,
  BrowseRequestSchema,
  MkdirRequestSchema,
  CopyWorkspaceRequestSchema,
} from '@workspace/shared';

import { validateBody, validateQuery, validateParams } from './validation.js';

/**
 * 验证执行命令请求参数
 */
export const validateExecuteRequest = validateBody(ExecuteRequestSchema);

/**
 * 验证取消执行请求参数
 */
export const validateCancelRequest = validateBody(CancelExecutionRequestSchema);

/**
 * 验证获取会话列表的查询参数
 */
export const validateGetSessionsQuery = validateQuery(GetSessionsRequestSchema);

/**
 * 验证会话 ID 路由参数
 */
export const validateSessionIdParam = validateParams(SessionIdParamSchema);

/**
 * 验证文件系统浏览请求的查询参数
 */
export const validateBrowseQuery = validateQuery(BrowseRequestSchema);

/**
 * 验证创建目录请求体
 */
export const validateMkdirBody = validateBody(MkdirRequestSchema);

/**
 * 验证复制 workspace 请求体
 */
export const validateCopyWorkspaceBody = validateBody(CopyWorkspaceRequestSchema);
