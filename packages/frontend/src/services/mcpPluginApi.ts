/**
 * MCP 插件 API 服务
 */

import { getApiBaseUrl } from '../config/env';

import type { McpPlugin } from '@workspace/shared';

const API_BASE_URL = getApiBaseUrl();

export interface McpPluginSummary {
  id: string;
  name: string;
  description?: string;
  serverConfig?: Record<string, unknown>;
  createdAt?: string;
  updatedAt?: string;
}

/** 从 serverConfig 提取 ${VAR} 占位符名列表 */
export function extractPlaceholdersFromConfig(config: unknown): string[] {
  const re = /\$\{(\w+)\}/g;
  const seen = new Set<string>();
  function walk(obj: unknown): void {
    if (typeof obj === 'string') {
      let m: RegExpExecArray | null;
      while ((m = re.exec(obj)) !== null) {
        if (m[1]) seen.add(m[1]);
      }
    } else if (Array.isArray(obj)) {
      obj.forEach(walk);
    } else if (obj !== null && typeof obj === 'object') {
      Object.values(obj).forEach(walk);
    }
  }
  walk(config);
  return Array.from(seen).sort();
}

async function handleResponseError(response: Response): Promise<never> {
  let message = 'MCP plugin API request failed';
  try {
    const err = await response.json();
    message = err?.error?.message || err?.message || message;
  } catch {
    message = `HTTP ${response.status}: ${response.statusText}`;
  }
  throw new Error(message);
}

export async function getMcpPlugins(signal?: AbortSignal): Promise<{
  plugins: McpPluginSummary[];
  count: number;
}> {
  const response = await fetch(`${API_BASE_URL}/mcp-plugins`, { method: 'GET', signal });
  if (!response.ok) await handleResponseError(response);
  const result = await response.json();
  const plugins = (result.plugins || []) as McpPluginSummary[];
  return {
    plugins,
    count: result.count ?? plugins.length,
  };
}

export async function getMcpPlugin(id: string, signal?: AbortSignal): Promise<McpPlugin> {
  const response = await fetch(`${API_BASE_URL}/mcp-plugins/${encodeURIComponent(id)}`, {
    method: 'GET',
    signal,
  });
  if (!response.ok) await handleResponseError(response);
  const result = await response.json();
  return result.plugin;
}

export async function createMcpPlugin(
  plugin: Omit<McpPlugin, 'id' | 'createdAt' | 'updatedAt'>,
  signal?: AbortSignal
): Promise<McpPlugin> {
  const response = await fetch(`${API_BASE_URL}/mcp-plugins`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(plugin),
    signal,
  });
  if (!response.ok) await handleResponseError(response);
  const result = await response.json();
  return result.plugin;
}

export async function updateMcpPlugin(
  id: string,
  updates: Partial<McpPlugin>,
  signal?: AbortSignal
): Promise<McpPlugin> {
  const response = await fetch(`${API_BASE_URL}/mcp-plugins/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(updates),
    signal,
  });
  if (!response.ok) await handleResponseError(response);
  const result = await response.json();
  return result.plugin;
}

export async function deleteMcpPlugin(id: string, signal?: AbortSignal): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/mcp-plugins/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    signal,
  });
  if (!response.ok) await handleResponseError(response);
}
