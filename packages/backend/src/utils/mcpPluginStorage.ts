/**
 * MCP 插件文件存储服务
 *
 * 将 MCP 插件以 JSON 文件形式存储在 {workflowWorkspacesBase}/mcp-plugins/ 目录下。
 * Docker 下为 /app/resources/mcp-plugins，与 Backend、Executor 共享同一挂载。
 *
 * 存储结构：
 *   mcp-plugins/{plugin-id}.json
 *
 * 每个 JSON 包含：id, name, description, serverConfig, tags?, isBuiltIn?
 * ID 由平台自动生成，确保唯一。
 */

import fs from 'fs';
import path from 'path';

import { generateId } from '@workspace/shared';

import { env } from '../config/env.js';

import logger from './logger.js';

import type { McpPlugin } from '@workspace/shared';

// 存储目录：{workflowWorkspacesBase}/mcp-plugins（Docker: /app/resources/mcp-plugins）
export const MCP_PLUGINS_DIR = path.join(env.workflowWorkspacesBase, 'mcp-plugins');

/** 生成平台唯一 ID，格式 mcp-{timestamp}-{nanoid} */
function generatePluginId(): string {
  return generateId('mcp');
}

/** 安全的插件 ID：仅允许字母、数字、连字符、下划线 */
const SAFE_PLUGIN_ID = /^[a-zA-Z0-9_-]{1,64}$/;

function validatePluginId(id: string): void {
  if (!SAFE_PLUGIN_ID.test(id)) {
    throw new Error(
      'Plugin ID may only contain letters, numbers, hyphens, underscores (1-64 chars)'
    );
  }
}

function pluginPath(id: string): string {
  const safe = id.replace(/[^a-zA-Z0-9_-]/g, '');
  return path.join(MCP_PLUGINS_DIR, `${safe}.json`);
}

async function ensureDir(dirPath: string): Promise<void> {
  try {
    await fs.promises.access(dirPath);
  } catch {
    await fs.promises.mkdir(dirPath, { recursive: true });
    logger.info('McpPluginStorage', `Created directory: ${dirPath}`);
  }
}

/**
 * 获取所有 MCP 插件列表（按 id 排序）
 */
export async function findAll(): Promise<McpPlugin[]> {
  await ensureDir(MCP_PLUGINS_DIR);

  const entries = await fs.promises.readdir(MCP_PLUGINS_DIR, { withFileTypes: true });
  const results: McpPlugin[] = [];

  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith('.json')) continue;

    try {
      const id = entry.name.replace(/\.json$/, '');
      const plugin = await findById(id);
      if (plugin) results.push(plugin);
    } catch (err) {
      logger.warn('McpPluginStorage', `Skipping invalid plugin file: ${entry.name}`, {
        error: String(err),
      });
    }
  }

  results.sort((a, b) => a.id.localeCompare(b.id));
  return results;
}

/**
 * 根据 ID 查找插件
 */
export async function findById(id: string): Promise<McpPlugin | null> {
  await ensureDir(MCP_PLUGINS_DIR);

  const filePath = pluginPath(id);
  try {
    const content = await fs.promises.readFile(filePath, 'utf-8');
    const data = JSON.parse(content) as McpPlugin;
    if (!data.id || !data.name || !data.serverConfig) return null;
    return {
      ...data,
      id: data.id,
      createdAt: data.createdAt,
      updatedAt: data.updatedAt,
    };
  } catch {
    return null;
  }
}

/**
 * 检查插件是否存在
 */
export async function exists(id: string): Promise<boolean> {
  const p = pluginPath(id);
  try {
    await fs.promises.access(p);
    return true;
  } catch {
    return false;
  }
}

/** 创建插件的输入（不含 id，由平台生成） */
export interface CreateMcpPluginInput {
  name: string;
  description?: string;
  serverConfig: McpPlugin['serverConfig'];
  requiredVariables?: McpPlugin['requiredVariables'];
  tags?: string[];
}

/**
 * 创建新的 MCP 插件（ID 由平台自动生成）
 */
export async function create(plugin: CreateMcpPluginInput): Promise<McpPlugin> {
  await ensureDir(MCP_PLUGINS_DIR);

  let id = generatePluginId();
  while (await exists(id)) {
    id = generatePluginId();
  }

  const now = new Date().toISOString();
  const toWrite: McpPlugin = {
    ...plugin,
    id,
    createdAt: now,
    updatedAt: now,
  };

  const filePath = pluginPath(id);
  await fs.promises.writeFile(filePath, JSON.stringify(toWrite, null, 2), 'utf-8');
  logger.info('McpPluginStorage', `Created MCP plugin: ${id}`);

  return toWrite;
}

/**
 * 更新 MCP 插件
 */
export async function update(id: string, updates: Partial<McpPlugin>): Promise<McpPlugin | null> {
  validatePluginId(id);

  const existing = await findById(id);
  if (!existing) return null;

  const filePath = pluginPath(id);
  const now = new Date().toISOString();
  const toWrite: McpPlugin = {
    ...existing,
    ...updates,
    id, // 禁止修改 id
    createdAt: existing.createdAt,
    updatedAt: now,
  };

  await fs.promises.writeFile(filePath, JSON.stringify(toWrite, null, 2), 'utf-8');
  logger.info('McpPluginStorage', `Updated MCP plugin: ${id}`);

  return toWrite;
}

/**
 * 删除 MCP 插件
 */
export async function remove(id: string): Promise<boolean> {
  validatePluginId(id);

  const existing = await findById(id);
  if (!existing) return false;

  const filePath = pluginPath(id);
  await fs.promises.unlink(filePath);
  logger.info('McpPluginStorage', `Removed MCP plugin: ${id}`);
  return true;
}
