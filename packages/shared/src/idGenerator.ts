/**
 * 统一 ID 生成器
 *
 * 格式：{prefix}-{timestamp}-{nanoid}
 * 示例：workflow-1731345678901-V1StGXR8_Z5jdHi6B
 *
 * 使用 NanoID 替代 Math.random()，提高唯一性与碰撞抵抗能力。
 */

import { nanoid } from 'nanoid';

/**
 * 生成唯一 ID
 * @param prefix 前缀，如 workflow、opencodeCli、container、exec 等
 * @returns 格式为 {prefix}-{timestamp}-{nanoid} 的字符串
 */
export function generateId(prefix: string): string {
  return `${prefix}-${Date.now()}-${nanoid()}`;
}

/** 导出 nanoid 供需要自定义格式的场景使用 */
export { nanoid };
