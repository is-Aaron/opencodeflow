/**
 * MySQL 连接池
 *
 * 通过 config/env 配置数据库连接。
 * 未配置 MySQL 时 getPool() 返回 null，调用方需处理。
 */

import mysql from 'mysql2/promise';

import { env } from '../config/env.js';
import logger from '../utils/logger.js';

let pool: mysql.Pool | null = null;

/**
 * 获取 MySQL 连接池
 * 首次调用时根据环境变量创建，未配置则返回 null
 */
export function getPool(): mysql.Pool | null {
  if (pool) return pool;

  const { host, port, user, password, database } = env.db;
  if (!host || !password) {
    return null;
  }

  pool = mysql.createPool({
    host,
    port,
    user,
    password,
    database,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    charset: 'utf8mb4',
  });

  logger.info('Database', 'MySQL connection pool created', {
    host: env.db.host,
    database: env.db.database,
  });

  return pool;
}

/**
 * 关闭连接池（用于优雅关闭）
 */
export async function closePool(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
    logger.info('Database', 'MySQL connection pool closed');
  }
}
