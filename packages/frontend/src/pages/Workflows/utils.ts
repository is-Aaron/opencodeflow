/**
 * 工作流管理页面工具函数
 */

export function formatRelativeTime(dateStr: string): string {
  const d = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  const diffHour = Math.floor(diffMs / 3600000);
  const diffDay = Math.floor(diffMs / 86400000);

  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  if (diffHour < 24) return `${diffHour}h ago`;
  if (diffDay < 7) return `${diffDay}d ago`;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function formatDateTime(dateStr: string, timeZone?: string): string {
  const opts: Intl.DateTimeFormatOptions = {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  };
  if (timeZone) opts.timeZone = timeZone;
  return new Date(dateStr).toLocaleString('en-US', opts);
}

const NODE_TYPE_LABELS: Record<string, string> = {
  opencodeCli: 'OpenCode CLI',
  condition: 'Condition',
  loop: 'Loop',
  start: 'Start',
};

export function getNodeTypeLabel(type: string): string {
  return NODE_TYPE_LABELS[type] ?? type;
}
