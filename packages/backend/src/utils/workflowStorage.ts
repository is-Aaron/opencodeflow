/**
 * 工作流 MySQL 存储
 *
 * 依赖 DB_HOST、DB_PASSWORD 等环境变量，未配置时 getPool() 返回 null，
 * 各方法会抛出错误。
 */

import { generateId } from '@workspace/shared';
import { regenerateWorkflowIds, WorkflowSchema } from '@workspace/shared/workflow';

import { getPool } from '../db/index.js';
import * as workflowDb from '../db/workflowDb.js';
import * as workflowVersionsDb from '../db/workflowVersionsDb.js';

import { normalizeWorkflowPaths } from './workflowWorkspace.js';

import type { StoredWorkflow, Workflow } from '@workspace/shared/workflow';

function requirePool() {
  const pool = getPool();
  if (!pool) {
    throw new Error('MySQL not configured. Set DB_HOST and DB_PASSWORD env vars.');
  }
  return pool;
}

const lockMap = new Map<string, Promise<void>>();

export async function withLock<T>(id: string, fn: () => Promise<T>): Promise<T> {
  const prev = lockMap.get(id) ?? Promise.resolve();

  let release: (() => void) | undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  lockMap.set(id, gate);

  try {
    await prev;
    return await fn();
  } finally {
    release?.();
    if (lockMap.get(id) === gate) {
      lockMap.delete(id);
    }
  }
}

export function generateWorkflowId(): string {
  return generateId('workflow');
}

export async function findAll(): Promise<StoredWorkflow[]> {
  return workflowDb.findAll(requirePool());
}

export async function findById(id: string): Promise<StoredWorkflow | null> {
  return workflowDb.findById(requirePool(), id);
}

export async function save(w: StoredWorkflow): Promise<void> {
  await workflowDb.save(requirePool(), w);
}

export async function remove(id: string): Promise<boolean> {
  const pool = requirePool();
  await workflowVersionsDb.deleteByWorkflowId(pool, id);
  return workflowDb.remove(pool, id);
}

export async function restoreWorkflow(
  workflowId: string,
  options: { versionId: string; commentForCurrent: string; commentForRestored: string }
): Promise<{ data: StoredWorkflow } | { error: 'not_found'; message?: string }> {
  return withLock(workflowId, async () => {
    const existing = await findById(workflowId);
    if (!existing) {
      return { error: 'not_found' as const, message: `Workflow ${workflowId} not found` };
    }

    const pool = requirePool();
    const targetVersion = await workflowVersionsDb.findById(pool, options.versionId, workflowId);
    if (!targetVersion) {
      return { error: 'not_found' as const, message: `Version ${options.versionId} not found` };
    }

    await workflowVersionsDb.createVersion(
      pool,
      workflowId,
      existing.workflow,
      options.commentForCurrent
    );

    const restoredWorkflow: Workflow = {
      ...targetVersion.snapshot,
      id: workflowId,
      updatedAt: new Date().toISOString(),
    };
    const updated: StoredWorkflow = {
      ...existing,
      workflow: normalizeWorkflowPaths(restoredWorkflow),
      updatedAt: new Date().toISOString(),
    };
    await workflowDb.save(pool, updated);

    await workflowVersionsDb.createVersion(
      pool,
      workflowId,
      restoredWorkflow,
      options.commentForRestored
    );

    return { data: updated };
  });
}

export function createStoredWorkflow(
  workflow: Workflow,
  options?: { copyWorkspace?: boolean }
): StoredWorkflow {
  const now = new Date().toISOString();

  const result = WorkflowSchema.safeParse(workflow);
  if (!result.success) {
    const issues = result.error.issues
      .slice(0, 3)
      .map((i) => `${String(i.path.join('.'))}: ${i.message}`)
      .join('; ');
    throw new Error(`Invalid workflow data: ${issues}`);
  }

  const wfId = generateWorkflowId();
  const replacePaths = options?.copyWorkspace === true;
  const regenerated = regenerateWorkflowIds(result.data as Workflow, wfId, {
    replacePaths,
  });

  return {
    id: wfId,
    workflow: normalizeWorkflowPaths(regenerated),
    publishedAt: now,
    updatedAt: now,
  };
}

export function updateStoredWorkflow(existing: StoredWorkflow, workflow: Workflow): StoredWorkflow {
  const result = WorkflowSchema.safeParse(workflow);
  if (!result.success) {
    const issues = result.error.issues
      .slice(0, 3)
      .map((i) => `${String(i.path.join('.'))}: ${i.message}`)
      .join('; ');
    throw new Error(`Invalid workflow data: ${issues}`);
  }

  return {
    ...existing,
    workflow: normalizeWorkflowPaths(result.data as Workflow),
    updatedAt: new Date().toISOString(),
  };
}

export async function createWorkflowVersion(
  workflowId: string,
  workflow: Workflow,
  comment: string
): Promise<void> {
  const pool = requirePool();
  await workflowVersionsDb.createVersion(pool, workflowId, workflow, comment);
}
