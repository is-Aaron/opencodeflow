/**
 * 工作流描述列表 — 仅查询表列，不读取或解析 payload JSON
 *
 * 与 GET /api/workflows 的差异：主列表会校验并解析 payload，损坏的 JSON 行会被跳过；
 * 本查询返回表中所有行（仅依赖冗余列），极端情况下可能多于主列表的条目。
 */

import type { WorkflowDescriptionItem } from './types.js';
import type { Pool, RowDataPacket } from 'mysql2/promise';

interface WorkflowDescriptionRow extends RowDataPacket {
  workflow_id: string;
  name: string;
  description: string | null;
  published_at: Date;
  updated_at: Date;
}

export async function listAll(pool: Pool): Promise<WorkflowDescriptionItem[]> {
  const [rows] = await pool.query<WorkflowDescriptionRow[]>(
    `SELECT workflow_id, name, description, published_at, updated_at
     FROM workflows
     ORDER BY updated_at DESC`
  );
  return rows.map((row) => ({
    id: row.workflow_id,
    name: row.name,
    description: row.description,
    publishedAt: row.published_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  }));
}
