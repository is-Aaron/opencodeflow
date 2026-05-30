/**
 * 工作流 MySQL 存储
 *
 * 表结构：db/migrations/001_schema.sql
 *
 * - row_id: 表主键（自增）
 * - workflow_id: 业务 id（API、payload 中的 StoredWorkflow.id 对应此列）
 */

import { WorkflowSchema } from '@workspace/shared/workflow';

import logger from '../utils/logger.js';

import type { StoredWorkflow, Workflow } from '@workspace/shared/workflow';
import type { Pool, ResultSetHeader, RowDataPacket } from 'mysql2/promise';

/** ISO 8601 转 MySQL DATETIME(3) 格式：YYYY-MM-DD HH:MM:SS.mmm */
function isoToMysqlDatetime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 19).replace('T', ' ');
  return d.toISOString().slice(0, 23).replace('T', ' ');
}

interface WorkflowRow extends RowDataPacket {
  row_id: number;
  workflow_id: string;
  name: string;
  description: string | null;
  node_count: number;
  payload: string;
  published_at: Date;
  updated_at: Date;
}

function parsePayload(payload: unknown, context?: string): StoredWorkflow | null {
  let parsed: StoredWorkflow;
  try {
    parsed = (typeof payload === 'string' ? JSON.parse(payload) : payload) as StoredWorkflow;
  } catch (err) {
    logger.warn('WorkflowDb', `Failed to parse payload${context ? ` (${context})` : ''}`, {
      error: String(err),
    });
    return null;
  }
  if (!parsed?.id || !parsed?.workflow) {
    logger.warn(
      'WorkflowDb',
      `Invalid payload structure (missing id or workflow)${context ? ` (${context})` : ''}`
    );
    return null;
  }
  const workflowData = {
    ...parsed.workflow,
    createdAt: parsed.workflow.createdAt || new Date().toISOString(),
    updatedAt: parsed.workflow.updatedAt || new Date().toISOString(),
  };
  const result = WorkflowSchema.safeParse(workflowData);
  if (!result.success) {
    logger.warn(
      'WorkflowDb',
      `Invalid workflow structure in payload${context ? ` (${context})` : ''}`,
      { issues: result.error.issues.slice(0, 3) }
    );
    return null;
  }
  return {
    ...parsed,
    workflow: result.data as unknown as Workflow,
  };
}

function rowToStoredWorkflow(row: WorkflowRow): StoredWorkflow | null {
  return parsePayload(row.payload, row.workflow_id);
}

export async function findAll(pool: Pool): Promise<StoredWorkflow[]> {
  const [rows] = await pool.query<WorkflowRow[]>(
    'SELECT row_id, workflow_id, name, description, node_count, payload, published_at, updated_at FROM workflows ORDER BY updated_at DESC'
  );
  const results: StoredWorkflow[] = [];
  for (const row of rows) {
    const w = rowToStoredWorkflow(row);
    if (w) results.push(w);
  }
  return results;
}

export async function findById(pool: Pool, workflowId: string): Promise<StoredWorkflow | null> {
  const [rows] = await pool.query<WorkflowRow[]>(
    'SELECT row_id, workflow_id, name, description, node_count, payload, published_at, updated_at FROM workflows WHERE workflow_id = ?',
    [workflowId]
  );
  const row = rows[0];
  if (!row) return null;
  return rowToStoredWorkflow(row) ?? null;
}

export async function save(pool: Pool, w: StoredWorkflow): Promise<void> {
  const payload = JSON.stringify(w);
  const name = w.workflow.name;
  const description = w.workflow.description ?? null;
  const nodeCount = w.workflow.nodes?.length ?? 0;
  const publishedAt = isoToMysqlDatetime(w.publishedAt);
  const updatedAt = isoToMysqlDatetime(w.updatedAt);
  const workflowId = w.id;

  await pool.query(
    `INSERT INTO workflows (workflow_id, name, description, node_count, payload, published_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       name = VALUES(name),
       description = VALUES(description),
       node_count = VALUES(node_count),
       payload = VALUES(payload),
       updated_at = VALUES(updated_at)`,
    [workflowId, name, description, nodeCount, payload, publishedAt, updatedAt]
  );
}

export async function remove(pool: Pool, workflowId: string): Promise<boolean> {
  const [result] = await pool.execute<ResultSetHeader>(
    'DELETE FROM workflows WHERE workflow_id = ?',
    [workflowId]
  );
  return result.affectedRows > 0;
}
