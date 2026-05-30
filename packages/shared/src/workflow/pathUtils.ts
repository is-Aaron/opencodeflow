/**
 * 工作流路径工具
 *
 * 宿主机路径：containers/{containerId}/workspaces/{workspaceId}，container 与 workspace 均使用 ID。
 */

/** 默认容器 ID（未指定时） */
export const DEFAULT_CONTAINER_ID = 'default';
/** 默认工作空间 ID */
export const DEFAULT_WORKSPACE_ID = 'workdir';

/**
 * 将展示名称规范化为安全的路径分量
 * 用于宿主机目录名等场景，避免 / \ .. 等非法字符
 *
 * @param name - 用户输入的展示名称
 * @param fallback - name 为空或规范化后为空时的回退值（通常为 id）
 */
export function sanitizePathComponent(name: string, fallback: string): string {
  const trimmed = (name || '').trim();
  if (!trimmed) return fallback;
  const sanitized = trimmed
    .replace(/[/\\:*?"<>|]/g, '_')
    .replace(/\.\./g, '')
    .replace(/\s+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
  return sanitized || fallback;
}
