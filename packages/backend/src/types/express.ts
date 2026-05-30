/**
 * Express 类型扩展
 * 为 Request 对象添加自定义属性的类型定义
 */

import type { Request } from 'express';

/**
 * 带请求 ID 的 Request 接口
 */
export interface RequestWithId extends Request {
  /** 请求 ID (由 requestIdMiddleware 注入) */
  requestId: string;
}
