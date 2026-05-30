/**
 * 工作流执行会话存储
 *
 * 存储正在运行的执行实例，支持 Pause/Cancel 信号。
 * 按 executionId 索引，供 pause/cancel API 查找并触发。
 */

import type { ExecutionContext } from '@workspace/shared/workflow';

export type ExecutionStatus = 'running' | 'paused' | 'cancelled';

/** 序列化后的执行上下文（Map → 普通对象） */
export interface SerializedExecutionContext {
  nodeResults: Record<string, unknown>;
  loopStates: Record<string, unknown>;
  sessions: Record<string, string>;
  variables: Record<string, unknown>;
}

export interface ExecutionSession {
  executionId: string;
  status: ExecutionStatus;
  /** 触发暂停 */
  pause: () => void;
  /** 触发取消 */
  cancel: () => void;
  /** 获取是否已暂停（用于 executor 检查） */
  getPaused: () => boolean;
  /** 获取是否已取消（用于 executor 检查） */
  getCancelled: () => boolean;
}

const sessions = new Map<string, ExecutionSession>();

function createSession(executionId: string): ExecutionSession {
  const state = { paused: false, cancelled: false };

  const session: ExecutionSession = {
    executionId,
    status: 'running',
    pause: () => {
      state.paused = true;
      session.status = 'paused';
    },
    cancel: () => {
      state.cancelled = true;
      session.status = 'cancelled';
    },
    getPaused: () => state.paused,
    getCancelled: () => state.cancelled,
  };

  return session;
}

/**
 * 注册新的执行会话
 */
export function registerExecutionSession(executionId: string): ExecutionSession {
  const existing = sessions.get(executionId);
  if (existing) {
    return existing;
  }
  const session = createSession(executionId);
  sessions.set(executionId, session);
  return session;
}

/**
 * 获取执行会话
 */
export function getExecutionSession(executionId: string): ExecutionSession | undefined {
  return sessions.get(executionId);
}

/**
 * 注销执行会话
 */
export function unregisterExecutionSession(executionId: string): void {
  sessions.delete(executionId);
}

/**
 * 序列化 ExecutionContext 为普通对象
 */
export function serializeContext(ctx: ExecutionContext): SerializedExecutionContext {
  return {
    nodeResults: Object.fromEntries(ctx.nodeResults),
    loopStates: Object.fromEntries(ctx.loopStates),
    sessions: Object.fromEntries(ctx.sessions),
    variables: Object.fromEntries(ctx.variables),
  };
}

/**
 * 反序列化普通对象为 ExecutionContext
 */
export function deserializeContext(serialized: SerializedExecutionContext): ExecutionContext {
  return {
    variables: new Map(Object.entries(serialized.variables ?? {})),
    nodeResults: new Map(Object.entries(serialized.nodeResults ?? {})),
    loopStates: new Map(Object.entries(serialized.loopStates ?? {})),
    sessions: new Map(Object.entries(serialized.sessions ?? {})),
  } as ExecutionContext;
}
