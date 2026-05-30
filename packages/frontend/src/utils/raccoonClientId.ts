/**
 * Raccoon 多用户路由：clientId 生成与持久化
 *
 * 每个浏览器 tab 生成唯一 clientId，存入 sessionStorage 复用。
 * 新前端一律传 clientId，用于 SSE 注册及 load_workflow 定向推送。
 * 格式：client-{timestamp}-{nanoid}
 */

import { generateId } from '@workspace/shared';

const RACCOON_CLIENT_ID_KEY = 'raccoon-client-id';

/** sessionStorage 不可用时的内存回退（同 tab 内复用） */
let fallbackId: string | null = null;

/**
 * 获取或生成当前 tab 的 clientId
 * - 若 sessionStorage 可用且已有则复用
 * - 否则生成 UUID，优先写入 sessionStorage
 * - sessionStorage 不可用时使用内存回退，保证浏览器环境必有值、同 tab 内稳定
 */
export function getRaccoonClientId(): string {
  if (typeof window === 'undefined') return '';
  try {
    const stored = sessionStorage.getItem(RACCOON_CLIENT_ID_KEY);
    if (stored) return stored;
    if (fallbackId) return fallbackId;
    const id = generateId('client');
    try {
      sessionStorage.setItem(RACCOON_CLIENT_ID_KEY, id);
      return id;
    } catch {
      fallbackId = id;
      return id;
    }
  } catch {
    if (!fallbackId) fallbackId = generateId('client');
    return fallbackId;
  }
}
