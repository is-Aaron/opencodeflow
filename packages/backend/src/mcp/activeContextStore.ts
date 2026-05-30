/**
 * 方案 D：按 clientId 存储 execute 请求附带的活跃工作流快照
 *
 * Raccoon 通过 get_active_workflow(clientId) 读取，
 * 用于「对话编辑当前画布」场景。
 */

import type { Workflow } from '@workspace/shared/workflow';

export interface ActiveWorkflowSnapshot {
  id: string;
  name: string;
  workflow: Workflow;
}

/** clientId → 活跃工作流快照，每次 execute 覆盖 */
const store = new Map<string, ActiveWorkflowSnapshot>();

export function setActiveWorkflow(clientId: string, snapshot: ActiveWorkflowSnapshot | null): void {
  if (snapshot) {
    store.set(clientId, snapshot);
  } else {
    store.delete(clientId);
  }
}

export function getActiveWorkflow(clientId: string): ActiveWorkflowSnapshot | null {
  return store.get(clientId) ?? null;
}
