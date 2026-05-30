/**
 * 执行器镜像 - 数据库操作
 *
 * 表结构：db/migrations/001_schema.sql
 */

import type { ExecutorImage } from './types.js';
import type { Pool, ResultSetHeader, RowDataPacket } from 'mysql2/promise';

interface ExecutorImageRow extends RowDataPacket {
  id: string;
  name: string;
  image_ref: string;
  description: string | null;
  created_at: Date;
  updated_at: Date;
}

function rowToExecutorImage(row: ExecutorImageRow): ExecutorImage {
  return {
    id: row.id,
    name: row.name,
    imageRef: row.image_ref,
    description: row.description ?? null,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

export async function findAll(pool: Pool): Promise<ExecutorImage[]> {
  const [rows] = await pool.query<ExecutorImageRow[]>(
    `SELECT id, name, image_ref, description, created_at, updated_at
     FROM executor_images
     ORDER BY updated_at DESC`
  );
  return rows.map(rowToExecutorImage);
}

export async function findById(pool: Pool, id: string): Promise<ExecutorImage | null> {
  const [rows] = await pool.query<ExecutorImageRow[]>(
    'SELECT id, name, image_ref, description, created_at, updated_at FROM executor_images WHERE id = ?',
    [id]
  );
  const row = rows[0];
  return row ? rowToExecutorImage(row) : null;
}

export async function insert(pool: Pool, image: ExecutorImage): Promise<void> {
  const now = new Date().toISOString().slice(0, 23).replace('T', ' ');
  await pool.query(
    `INSERT INTO executor_images (id, name, image_ref, description, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [image.id, image.name, image.imageRef, image.description ?? null, now, now]
  );
}

export async function update(
  pool: Pool,
  id: string,
  updates: Partial<Pick<ExecutorImage, 'name' | 'imageRef' | 'description'>>
): Promise<boolean> {
  const fields: string[] = [];
  const values: unknown[] = [];

  if (updates.name !== undefined) {
    fields.push('name = ?');
    values.push(updates.name);
  }
  if (updates.imageRef !== undefined) {
    fields.push('image_ref = ?');
    values.push(updates.imageRef);
  }
  if (updates.description !== undefined) {
    fields.push('description = ?');
    values.push(updates.description);
  }

  if (fields.length === 0) return true;

  values.push(id);
  const [result] = await pool.execute<ResultSetHeader>(
    `UPDATE executor_images SET ${fields.join(', ')} WHERE id = ?`,
    values as (string | null)[]
  );
  return result.affectedRows > 0;
}

export async function remove(pool: Pool, id: string): Promise<boolean> {
  const [result] = await pool.execute<ResultSetHeader>('DELETE FROM executor_images WHERE id = ?', [
    id,
  ]);
  return result.affectedRows > 0;
}
