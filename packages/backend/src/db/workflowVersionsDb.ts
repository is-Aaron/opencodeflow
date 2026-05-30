/**
 * 工作流版本历史 MySQL 存储
 *
 * 表结构：db/migrations/001_schema.sql
 * 工作流版本：全量快照，最多 9999 版本/工作流。
 */

import { generateId } from '@workspace/shared';
import { WorkflowSchema } from '@workspace/shared/workflow';

import logger from '../utils/logger.js';

import type { Workflow } from '@workspace/shared/workflow';
import type { Pool, ResultSetHeader, RowDataPacket } from 'mysql2/promise';

const MAX_VERSIONS_PER_WORKFLOW = 9999;

interface WorkflowVersionRow extends RowDataPacket {
  id: string;
  workflow_id: string;
  version_number: number;
  /** mysql2 对 JSON 列可能返回 string 或已解析的 object */
  snapshot: string | Record<string, unknown>;
  comment: string;
  created_at: Date;
}

export interface WorkflowVersion {
  id: string;
  workflowId: string;
  versionNumber: number;
  snapshot: Workflow;
  comment: string;
  createdAt: string;
}

function rowToVersion(row: WorkflowVersionRow): WorkflowVersion | null {
  let snapshot: Workflow;
  try {
    // mysql2 对 JSON 列可能返回对象（已解析）或字符串，需兼容两种
    const raw = row.snapshot;
    const parsed = (typeof raw === 'string' ? JSON.parse(raw) : raw) as Record<string, unknown>;
    const data = {
      ...parsed,
      createdAt: (parsed.createdAt as string) || new Date().toISOString(),
      updatedAt: (parsed.updatedAt as string) || new Date().toISOString(),
    };
    const result = WorkflowSchema.safeParse(data);
    if (!result.success) {
      logger.warn('WorkflowVersionsDb', 'Invalid snapshot in version', {
        versionId: row.id,
        issues: result.error.issues.slice(0, 2),
      });
      return null;
    }
    snapshot = result.data as Workflow;
  } catch (err) {
    logger.warn('WorkflowVersionsDb', 'Failed to parse snapshot', {
      versionId: row.id,
      error: String(err),
    });
    return null;
  }
  return {
    id: row.id,
    workflowId: row.workflow_id,
    versionNumber: row.version_number,
    snapshot,
    comment: row.comment,
    createdAt: row.created_at.toISOString(),
  };
}

/** 生成版本 ID，格式 v-{timestamp}-{nanoid} */
export function generateVersionId(): string {
  return generateId('v');
}

/**
 * 获取某工作流的下一个版本号
 */
export async function getNextVersionNumber(pool: Pool, workflowId: string): Promise<number> {
  const [rows] = await pool.query<RowDataPacket[]>(
    'SELECT COALESCE(MAX(version_number), 0) + 1 AS next FROM workflow_versions WHERE workflow_id = ?',
    [workflowId]
  );
  return (rows[0]?.next ?? 1) as number;
}

/**
 * 创建版本，超出 9999 时删除最旧版本
 */
export async function createVersion(
  pool: Pool,
  workflowId: string,
  snapshot: Workflow,
  comment: string
): Promise<WorkflowVersion> {
  const id = generateVersionId();
  const versionNumber = await getNextVersionNumber(pool, workflowId);
  const snapshotJson = JSON.stringify(snapshot);

  await pool.query(
    `INSERT INTO workflow_versions (id, workflow_id, version_number, snapshot, comment)
     VALUES (?, ?, ?, ?, ?)`,
    [id, workflowId, versionNumber, snapshotJson, comment]
  );

  // 超出 9999 时删除最旧版本（在应用层执行避免 MySQL 同表子查询限制）
  const [countRows] = await pool.query<RowDataPacket[]>(
    'SELECT COUNT(*) AS cnt FROM workflow_versions WHERE workflow_id = ?',
    [workflowId]
  );
  const count = (countRows[0]?.cnt as number) ?? 0;
  if (count > MAX_VERSIONS_PER_WORKFLOW) {
    const [oldRows] = await pool.query<RowDataPacket[]>(
      `SELECT id FROM workflow_versions
       WHERE workflow_id = ?
       ORDER BY version_number ASC
       LIMIT ?`,
      [workflowId, count - MAX_VERSIONS_PER_WORKFLOW]
    );
    const idsToDelete = (oldRows ?? []).map((r) => r.id).filter(Boolean);
    if (idsToDelete.length > 0) {
      const placeholders = idsToDelete.map(() => '?').join(',');
      await pool.query(`DELETE FROM workflow_versions WHERE id IN (${placeholders})`, idsToDelete);
    }
  }

  const [rows] = await pool.query<WorkflowVersionRow[]>(
    'SELECT id, workflow_id, version_number, snapshot, comment, created_at FROM workflow_versions WHERE id = ?',
    [id]
  );
  const v = rowToVersion(rows[0]!);
  if (!v) throw new Error('Failed to read created version');
  return v;
}

/**
 * 列出某工作流的版本列表（按版本号降序）
 */
export async function listByWorkflowId(
  pool: Pool,
  workflowId: string,
  limit = 100
): Promise<WorkflowVersion[]> {
  const [rows] = await pool.query<WorkflowVersionRow[]>(
    `SELECT id, workflow_id, version_number, snapshot, comment, created_at
     FROM workflow_versions
     WHERE workflow_id = ?
     ORDER BY version_number DESC
     LIMIT ?`,
    [workflowId, limit]
  );
  const results: WorkflowVersion[] = [];
  for (const row of rows) {
    const v = rowToVersion(row);
    if (v) results.push(v);
  }
  return results;
}

/**
 * 获取单个版本（含完整 snapshot）
 */
export async function findById(
  pool: Pool,
  versionId: string,
  workflowId?: string
): Promise<WorkflowVersion | null> {
  let query =
    'SELECT id, workflow_id, version_number, snapshot, comment, created_at FROM workflow_versions WHERE id = ?';
  const params: unknown[] = [versionId];
  if (workflowId) {
    query += ' AND workflow_id = ?';
    params.push(workflowId);
  }
  const [rows] = await pool.query<WorkflowVersionRow[]>(query, params);
  const row = rows[0];
  if (!row) return null;
  return rowToVersion(row);
}

/**
 * 删除某工作流的单个版本（需校验 workflow_id 归属）
 * @returns 删除行数，0 表示版本不存在或不属于该工作流
 */
export async function deleteById(
  pool: Pool,
  versionId: string,
  workflowId: string
): Promise<number> {
  const [result] = await pool.execute<ResultSetHeader>(
    'DELETE FROM workflow_versions WHERE id = ? AND workflow_id = ?',
    [versionId, workflowId]
  );
  return result.affectedRows;
}

/**
 * 删除某工作流的所有版本（工作流删除时调用）
 */
export async function deleteByWorkflowId(pool: Pool, workflowId: string): Promise<number> {
  const [result] = await pool.execute<ResultSetHeader>(
    'DELETE FROM workflow_versions WHERE workflow_id = ?',
    [workflowId]
  );
  return result.affectedRows;
}
