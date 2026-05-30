/**
 * OpenCode CLI stderr 处理工具
 *
 * OpenCode 首次运行会将 session 从 JSON 迁移到 SQLite，迁移信息输出到 stderr，
 * 对用户无实际意义，需要过滤以避免干扰。
 */

const SQLITE_MIGRATION_MARKERS = [
  'Performing one time database migration',
  'sqlite-migration:done',
  'Database migration complete',
];

/** 判断 stderr 是否仅包含 SQLite 迁移输出（良性，非实际错误） */
export function isOnlySqliteMigrationStderr(stderr: string): boolean {
  const s = stderr.trim();
  if (!s) return false;
  return SQLITE_MIGRATION_MARKERS.every((m) => s.includes(m));
}

/** 从 stderr 中移除 SQLite 迁移相关输出 */
export function filterSqliteMigrationFromStderr(stderr: string): string {
  if (!stderr?.trim()) return stderr || '';
  const lines = stderr.split('\n');
  const filtered = lines.filter((line) => !SQLITE_MIGRATION_MARKERS.some((m) => line.includes(m)));
  return filtered.join('\n').trim();
}
