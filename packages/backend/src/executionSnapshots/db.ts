/**
 * 执行快照 MySQL 存储
 *
 * 表结构：db/migrations/002_execution_snapshots.sql
 * 方案 B：元数据 + Payload 分离
 */

import type { ExecutionSnapshotDetail, ExecutionSnapshotMeta, SaveSnapshotInput } from './types.js';
import type { Pool, RowDataPacket } from 'mysql2/promise';

/** ISO 8601 转 MySQL DATETIME(3) 格式 */
function isoToMysqlDatetime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 19).replace('T', ' ');
  return d.toISOString().slice(0, 23).replace('T', ' ');
}

interface SnapshotMetaRow extends RowDataPacket {
  id: string;
  workflow_id: string | null;
  workflow_name: string;
  source: string;
  success: number;
  total_duration_ms: number;
  executed_nodes: string;
  failed_nodes: string;
  skipped_nodes: string;
  start_node_id: string | null;
  started_at: Date;
  finished_at: Date;
}

interface SnapshotPayloadRow extends RowDataPacket {
  id: string;
  context: string;
}

function parseJsonArray(json: string | unknown): string[] {
  if (Array.isArray(json)) return json;
  if (typeof json === 'string') {
    try {
      const parsed = JSON.parse(json);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

function rowToMeta(row: SnapshotMetaRow): ExecutionSnapshotMeta {
  return {
    id: row.id,
    workflowId: row.workflow_id,
    workflowName: row.workflow_name,
    source: row.source,
    success: row.success === 1,
    totalDurationMs: row.total_duration_ms,
    executedNodes: parseJsonArray(row.executed_nodes),
    failedNodes: parseJsonArray(row.failed_nodes),
    skippedNodes: parseJsonArray(row.skipped_nodes),
    startNodeId: row.start_node_id,
    startedAt:
      row.started_at instanceof Date ? row.started_at.toISOString() : String(row.started_at),
    finishedAt:
      row.finished_at instanceof Date ? row.finished_at.toISOString() : String(row.finished_at),
  };
}

/**
 * 保存执行快照（元数据 + payload），同一事务保证一致性
 */
export async function insert(pool: Pool, input: SaveSnapshotInput): Promise<void> {
  const startedAtMysql = isoToMysqlDatetime(input.startedAt);
  const finishedAtMysql = isoToMysqlDatetime(input.finishedAt);
  const contextJson = JSON.stringify(input.context);

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query(
      `INSERT INTO execution_snapshots (
        id, workflow_id, workflow_name, source, success, total_duration_ms,
        executed_nodes, failed_nodes, skipped_nodes, start_node_id,
        started_at, finished_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        input.id,
        input.workflowId,
        input.workflowName,
        input.source,
        input.success ? 1 : 0,
        input.totalDurationMs,
        JSON.stringify(input.executedNodes),
        JSON.stringify(input.failedNodes),
        JSON.stringify(input.skippedNodes),
        input.startNodeId,
        startedAtMysql,
        finishedAtMysql,
      ]
    );
    await conn.query(`INSERT INTO execution_snapshot_payloads (id, context) VALUES (?, ?)`, [
      input.id,
      contextJson,
    ]);
    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

/**
 * 分页列表（仅元数据）
 */
export async function list(
  pool: Pool,
  options: { workflowId?: string; limit?: number; offset?: number } = {}
): Promise<{ items: ExecutionSnapshotMeta[]; total: number }> {
  const limit = Math.min(Math.max(1, options.limit ?? 20), 100);
  const offset = Math.max(0, options.offset ?? 0);

  const conditions: string[] = [];
  const params: unknown[] = [];

  if (options.workflowId?.trim()) {
    conditions.push('workflow_id = ?');
    params.push(options.workflowId.trim());
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const [countRows] = await pool.query<RowDataPacket[]>(
    `SELECT COUNT(*) AS total FROM execution_snapshots ${whereClause}`,
    params
  );
  const total = (countRows[0]?.total as number) ?? 0;

  const [metaRows] = await pool.query<SnapshotMetaRow[]>(
    `SELECT id, workflow_id, workflow_name, source, success, total_duration_ms,
            executed_nodes, failed_nodes, skipped_nodes, start_node_id,
            started_at, finished_at
     FROM execution_snapshots
     ${whereClause}
     ORDER BY finished_at DESC
     LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  return { items: metaRows.map(rowToMeta), total };
}

/**
 * 根据 ID 获取详情（含 context）
 */
export async function findById(pool: Pool, id: string): Promise<ExecutionSnapshotDetail | null> {
  const [metaRows] = await pool.query<SnapshotMetaRow[]>(
    `SELECT id, workflow_id, workflow_name, source, success, total_duration_ms,
            executed_nodes, failed_nodes, skipped_nodes, start_node_id,
            started_at, finished_at
     FROM execution_snapshots WHERE id = ?`,
    [id]
  );
  const metaRow = metaRows[0];
  if (!metaRow) return null;

  const [payloadRows] = await pool.query<SnapshotPayloadRow[]>(
    'SELECT id, context FROM execution_snapshot_payloads WHERE id = ?',
    [id]
  );
  const payloadRow = payloadRows[0];
  if (!payloadRow) return null;

  let context: Record<string, unknown>;
  try {
    context =
      typeof payloadRow.context === 'string'
        ? (JSON.parse(payloadRow.context) as Record<string, unknown>)
        : (payloadRow.context as Record<string, unknown>);
  } catch {
    context = {};
  }

  return {
    ...rowToMeta(metaRow),
    context,
  };
}
