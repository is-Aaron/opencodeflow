/** 历史快照 UI 时间与耗时展示 */

export function formatDuration(ms: number): string {
  const n = Number(ms);
  if (!Number.isFinite(n) || n < 0) return '—';
  if (n < 1000) return `${Math.round(n)}ms`;
  const sec = (n / 1000).toFixed(1);
  return `${sec}s`;
}

export function formatDatetime(iso: string): string {
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}
