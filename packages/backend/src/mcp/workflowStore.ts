/**
 * 磁盘/内存工作流存储（供 Raccoon load_workflow 使用）
 *
 * 持久化到磁盘 /app/resources/raccoon-workflows/{clientId}.json。
 * load_workflow 调用时写入文件并触发事件，前端通过 SSE 接收推送。
 */

import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';

import { env } from '../config/env.js';
import logger from '../utils/logger.js';

import type { Workflow } from '@workspace/shared/workflow';

export interface LoadedWorkflowEvent {
  workflow: Workflow;
  loadedAt: string;
  /** 多用户路由：仅推送给该 clientId 注册的 SSE 连接 */
  clientId: string;
  /** 方案 D：'replace' 表示替换当前画布，需与 targetWorkflowId 匹配 */
  mode?: 'create' | 'replace';
  /** 方案 D：mode === 'replace' 时，目标工作流 ID */
  targetWorkflowId?: string;
}

export const workflowStoreEvents = new EventEmitter();
workflowStoreEvents.setMaxListeners(100);

const RACCOON_WORKFLOWS_DIR = path.join(env.workflowWorkspacesBase, 'raccoon-workflows');

export interface AddWorkflowOptions {
  clientId: string;
  /** 方案 D：'replace' 时整体替换画布 */
  mode?: 'create' | 'replace';
  targetWorkflowId?: string;
}

/**
 * 确保存储目录存在
 */
async function ensureDir(): Promise<void> {
  try {
    await fs.promises.access(RACCOON_WORKFLOWS_DIR);
  } catch {
    await fs.promises.mkdir(RACCOON_WORKFLOWS_DIR, { recursive: true });
  }
}

/**
 * 将工作流保存到磁盘并通知监听者
 * @param options.clientId SSE 路由仅推送给该 clientId 的连接
 */
export async function addWorkflow(
  workflow: Workflow,
  options: AddWorkflowOptions
): Promise<LoadedWorkflowEvent> {
  const event: LoadedWorkflowEvent = {
    workflow,
    loadedAt: new Date().toISOString(),
    clientId: options.clientId,
    mode: options.mode,
    targetWorkflowId: options.targetWorkflowId,
  };

  if (options.clientId) {
    try {
      await ensureDir();
      const filePath = path.join(RACCOON_WORKFLOWS_DIR, `${options.clientId}.json`);
      await fs.promises.writeFile(filePath, JSON.stringify(event, null, 2), 'utf-8');
    } catch (err) {
      logger.error('WorkflowStore', 'Failed to persist workflow event', err as Error);
    }
  }

  workflowStoreEvents.emit('workflow-loaded', event);
  return event;
}

/**
 * 获取持久化的工作流
 */
export async function getPersistedWorkflow(clientId: string): Promise<LoadedWorkflowEvent | null> {
  if (!clientId) return null;
  try {
    const filePath = path.join(RACCOON_WORKFLOWS_DIR, `${clientId}.json`);
    const content = await fs.promises.readFile(filePath, 'utf-8');
    return JSON.parse(content) as LoadedWorkflowEvent;
  } catch {
    return null;
  }
}

/**
 * 兼容旧版的 getWorkflows，返回空数组，因为不再支持无 clientId 的全局最近列表
 */
export function getWorkflows(): LoadedWorkflowEvent[] {
  return [];
}

/**
 * 清除已持久化的工作流（当用户在前端应用或清除后调用）
 */
export async function clearPersistedWorkflow(clientId: string): Promise<void> {
  if (!clientId) return;
  try {
    const filePath = path.join(RACCOON_WORKFLOWS_DIR, `${clientId}.json`);
    await fs.promises.unlink(filePath);
  } catch {
    // 忽略删除失败（文件可能不存在）
  }
}
