/**
 * Session History Manager
 * 管理 OpenCode CLI 会话历史记录
 */

import fs from 'fs';
import path from 'path';

import type { SessionRecord } from '@workspace/shared';

// Re-export for backward compatibility
export type { SessionRecord };

// 使用 __dirname 相对路径（CommonJS 兼容）
// 从编译后的 dist/utils/ 到 data/ 的路径是 ../../data/
// 编译后: /workspace/packages/backend/dist/utils/sessionHistory.js
// 目标:   /workspace/packages/backend/data/session-history.json
const HISTORY_FILE = path.resolve(__dirname, '../../data/session-history.json');

/**
 * 确保数据目录和文件存在
 */
async function ensureHistoryFile(): Promise<void> {
  const dir = path.dirname(HISTORY_FILE);

  try {
    await fs.promises.access(dir);
  } catch {
    await fs.promises.mkdir(dir, { recursive: true });
  }

  try {
    await fs.promises.access(HISTORY_FILE);
  } catch {
    await fs.promises.writeFile(HISTORY_FILE, JSON.stringify([]), 'utf-8');
  }
}

/**
 * 读取会话历史
 */
async function readHistory(): Promise<SessionRecord[]> {
  await ensureHistoryFile();
  try {
    const content = await fs.promises.readFile(HISTORY_FILE, 'utf-8');
    return JSON.parse(content);
  } catch (error) {
    console.error('[Session History] Failed to read history:', error);
    return [];
  }
}

/**
 * 写入会话历史（带简单锁机制）
 */
let writeQueue: Promise<void> = Promise.resolve();

async function writeHistory(records: SessionRecord[]): Promise<void> {
  // 排队写入，避免并发写入冲突
  writeQueue = writeQueue.then(async () => {
    await ensureHistoryFile();
    try {
      // 写入临时文件
      const tmpFile = `${HISTORY_FILE}.tmp`;
      await fs.promises.writeFile(tmpFile, JSON.stringify(records, null, 2), 'utf-8');

      // 原子性替换
      await fs.promises.rename(tmpFile, HISTORY_FILE);
    } catch (error) {
      console.error('[Session History] Failed to write history:', error);
    }
  });

  return writeQueue;
}

/**
 * 添加或更新会话记录
 * @param sessionId - 会话 ID
 * @param prompt - 提示词
 * @param model - 使用的模型
 */
export async function recordSession(
  sessionId: string,
  prompt: string,
  model?: string
): Promise<void> {
  const records = await readHistory();
  const now = new Date().toISOString();

  // 查找是否已存在
  const existingIndex = records.findIndex((r) => r.sessionId === sessionId);

  if (existingIndex !== -1) {
    // 更新现有记录
    const existingRecord = records[existingIndex];
    if (existingRecord) {
      existingRecord.lastUsedAt = now;
      existingRecord.usageCount += 1;
      if (model) {
        existingRecord.model = model;
      }
    }
  } else {
    // 添加新记录
    records.push({
      sessionId,
      prompt: prompt.substring(0, 100), // 只保存前 100 个字符
      createdAt: now,
      lastUsedAt: now,
      model,
      usageCount: 1,
    });
  }

  // 按最后使用时间降序排序
  records.sort((a, b) => new Date(b.lastUsedAt).getTime() - new Date(a.lastUsedAt).getTime());

  // 只保留最近 100 条记录
  const trimmedRecords = records.slice(0, 100);

  await writeHistory(trimmedRecords);
}

/**
 * 获取会话历史列表
 * @param limit - 返回的最大记录数，默认 20
 * @returns 会话记录列表
 */
export async function getSessionHistory(limit: number = 20): Promise<SessionRecord[]> {
  const records = await readHistory();
  return records.slice(0, limit);
}

/**
 * 根据 Session ID 查找记录
 * @param sessionId - 会话 ID
 * @returns 会话记录或 undefined
 */
export async function findSession(sessionId: string): Promise<SessionRecord | undefined> {
  const records = await readHistory();
  return records.find((r) => r.sessionId === sessionId);
}

/**
 * 删除指定的会话记录
 * @param sessionId - 要删除的会话 ID
 * @returns 是否删除成功
 */
export async function deleteSession(sessionId: string): Promise<boolean> {
  const records = await readHistory();
  const filtered = records.filter((r) => r.sessionId !== sessionId);

  if (filtered.length === records.length) {
    return false; // 没有找到要删除的记录
  }

  await writeHistory(filtered);
  return true;
}

/**
 * 清空所有会话历史
 */
export async function clearHistory(): Promise<void> {
  await writeHistory([]);
}

/**
 * 获取历史统计信息
 */
export async function getHistoryStats(): Promise<{
  total: number;
  recentCount: number; // 最近 7 天的会话数
  mostUsedModel?: string;
}> {
  const records = await readHistory();
  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

  const recentRecords = records.filter((r) => new Date(r.createdAt) >= sevenDaysAgo);

  // 统计最常用的模型
  const modelCounts: Record<string, number> = {};
  records.forEach((r) => {
    if (r.model) {
      modelCounts[r.model] = (modelCounts[r.model] || 0) + 1;
    }
  });

  const mostUsedModel = Object.entries(modelCounts).sort((a, b) => b[1] - a[1])[0]?.[0];

  return {
    total: records.length,
    recentCount: recentRecords.length,
    mostUsedModel,
  };
}
