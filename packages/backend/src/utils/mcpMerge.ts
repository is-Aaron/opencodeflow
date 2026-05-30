/**
 * MCP 配置合并工具
 *
 * 插件配置统一使用 OpenCode MCP 格式，不做格式转换。
 * 根据 node.config.mcpPluginIds 从 mcp-plugins 加载插件，合并后写入工作空间 .opencode/opencode.json。
 * 支持 ${VAR} 占位符，由 mcpPluginVars 替换。
 */

import fs from 'fs';
import path from 'path';

import { env } from '../config/env.js';

import logger from './logger.js';
import * as mcpStorage from './mcpPluginStorage.js';

import type { McpPlugin } from '@workspace/shared';

const PLACEHOLDER_RE = /\$\{(\w+)\}/g;

/** 从 serverConfig 提取 ${VAR} 占位符名列表 */
function extractPlaceholdersFromConfig(config: unknown): string[] {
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
  return Array.from(seen);
}

/**
 * 递归替换对象中所有字符串的 ${VAR} 占位符
 */
function substitutePlaceholders(obj: unknown, vars: Record<string, string>): unknown {
  if (typeof obj === 'string') {
    return obj.replace(PLACEHOLDER_RE, (_, name) => vars[name] ?? '');
  }
  if (Array.isArray(obj)) {
    return obj.map((item) => substitutePlaceholders(item, vars));
  }
  if (obj !== null && typeof obj === 'object') {
    const result: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj)) {
      result[k] = substitutePlaceholders(v, vars);
    }
    return result;
  }
  return obj;
}

/**
 * 校验插件必填变量是否已全部提供（从 serverConfig 解析 ${VAR}），缺失则抛出错误
 */
export function validateRequiredMcpVars(
  plugin: McpPlugin,
  pluginId: string,
  vars: Record<string, string> | undefined
): void {
  const required = extractPlaceholdersFromConfig(plugin.serverConfig);
  if (!required.length) return;

  const provided = vars ?? {};
  const missing: string[] = [];
  for (const name of required) {
    const val = provided[name];
    if (val === undefined || String(val).trim() === '') {
      missing.push(name);
    }
  }
  if (missing.length > 0) {
    throw new Error(
      `MCP plugin "${plugin.name}" (${pluginId}) requires: ${missing.join(', ')}. Configure in node settings.`
    );
  }
}

/**
 * 将插件的 serverConfig 规范为 (serverName -> config) 条目集合
 *
 * OpenCode 格式：
 * - { mcp: { "name": { type, command/url, ... } } } 多服务
 * - { type, command/url, ... } 单服务，以 pluginId 为 name
 */
function normalizeServerConfigEntries(
  serverConfig: Record<string, unknown>,
  pluginId: string
): Array<[string, Record<string, unknown>]> {
  const nested = serverConfig.mcp as Record<string, unknown> | undefined;
  if (
    nested !== null &&
    typeof nested === 'object' &&
    !Array.isArray(nested) &&
    Object.keys(nested).length > 0
  ) {
    return Object.entries(nested)
      .filter((entry): entry is [string, Record<string, unknown>] => {
        const [, cfg] = entry;
        return cfg !== null && typeof cfg === 'object' && !Array.isArray(cfg);
      })
      .map(([name, cfg]) => [name, cfg]);
  }
  return [[pluginId, serverConfig]];
}

/**
 * 合并插件配置，生成 mcp.json 内容
 *
 * @param pluginIds - 插件 ID 列表
 * @param mcpPluginVars - 节点配置的变量：pluginId -> { varName -> value }
 * @param extraServers - 额外要添加的服务器（如 opencodeflow-backend）
 */
export async function mergeMcpConfig(
  pluginIds: string[],
  mcpPluginVars?: Record<string, Record<string, string>>,
  extraServers?: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const mcpServers: Record<string, unknown> = {};

  if (extraServers) {
    for (const [name, config] of Object.entries(extraServers)) {
      mcpServers[name] = config;
    }
  }

  for (const id of pluginIds) {
    const plugin = await mcpStorage.findById(id);
    if (!plugin) {
      logger.warn('McpMerge', `MCP plugin "${id}" not found, skipping`);
      continue;
    }

    const vars = mcpPluginVars?.[id] ?? {};
    validateRequiredMcpVars(plugin, id, vars);

    const serverConfig = substitutePlaceholders(plugin.serverConfig, vars) as Record<
      string,
      unknown
    >;
    const entries = normalizeServerConfigEntries(serverConfig, id);
    for (const [serverName, config] of entries) {
      mcpServers[serverName] = config;
    }
  }

  return { mcpServers };
}

/**
 * 将合并后的 mcp 配置写入指定路径
 *
 * @param outputDir - 写入目录。若为工作空间 .opencode 目录（workflows/.../containers/{containerId}/workspaces/{workspaceId}/.opencode），
 *                    直接写入 outputDir/mcp.json；否则写入 outputDir/.opencode/mcp.json（兼容旧逻辑）
 * @param mcpConfig - 合并后的 mcp 配置对象
 * @param direct - 为 true 时直接写入 outputDir/mcp.json（outputDir 已为 .opencode 目录时使用）
 */
export async function writeMcpJson(
  outputDir: string,
  mcpConfig: Record<string, unknown>,
  direct?: boolean
): Promise<void> {
  const mcpPath = direct
    ? path.join(outputDir, 'mcp.json')
    : path.join(outputDir, '.opencode', 'mcp.json');

  const dirToCreate = path.dirname(mcpPath);
  try {
    await fs.promises.mkdir(dirToCreate, { recursive: true });
  } catch (err) {
    logger.warn('McpMerge', `Failed to create dir ${dirToCreate}`, {
      error: (err as Error).message,
    });
    throw err;
  }

  const content = JSON.stringify(mcpConfig, null, 2);
  await fs.promises.writeFile(mcpPath, content, 'utf-8');
  logger.debug('McpMerge', `Wrote mcp.json to ${mcpPath}`);
}

/**
 * 为 opencodeCli 节点准备 mcp.json 或 opencode.json（OpenCode）
 *
 * 当 forOpenCode 为 true 时，写入 outputPath/.opencode/opencode.json；执行到什么节点就挂载该节点的 mcp。
 *
 * @param outputPath - 工作空间根路径（workspaces/{workspaceId} 的宿主机路径）
 * @param mcpPluginIds - 节点配置的插件 ID 列表
 * @param mcpPluginVars - 节点配置的变量：pluginId -> { varName -> value }
 * @param extraServers - 可选，额外服务器（如 opencodeflow-backend）
 * @param directOutput - 为 true 时直接写入 outputPath/mcp.json（用于工作空间 .opencode 目录）
 * @param forOpenCode - 为 true 时写入 outputPath/.opencode/opencode.json（OpenCode 格式），否则写 mcp.json
 */
export async function prepareMcpForNode(
  outputPath: string,
  mcpPluginIds?: string[],
  mcpPluginVars?: Record<string, Record<string, string>>,
  extraServers?: Record<string, unknown>,
  directOutput?: boolean,
  forOpenCode?: boolean
): Promise<void> {
  const ids = mcpPluginIds?.filter((id) => id?.trim()) ?? [];
  logger.debug('McpMerge', 'prepareMcpForNode', {
    mcpPluginIdsRaw: mcpPluginIds,
    idsAfterFilter: ids,
    extraServersCount: extraServers ? Object.keys(extraServers).length : 0,
  });
  const config = await mergeMcpConfig(ids, mcpPluginVars, extraServers);
  const serverCount = Object.keys((config.mcpServers as Record<string, unknown>) ?? {}).length;
  logger.debug('McpMerge', 'mergeMcpConfig result', { serverCount });
  if (forOpenCode && serverCount === 0 && ids.length > 0) {
    logger.info(
      'McpMerge',
      'MCP 写入为空：节点配置了 mcpPluginIds 但插件未找到或格式不符，请检查 mcp-plugins 目录及 serverConfig',
      { mcpPluginIds: ids }
    );
  } else if (forOpenCode && serverCount === 0) {
    logger.info(
      'McpMerge',
      'MCP 写入为空：节点未配置 mcpPluginIds，请在配置面板选择 MCP 并保存后执行'
    );
  }
  if (forOpenCode) {
    await writeOpenCodeJson(outputPath, config);
  } else {
    await writeMcpJson(outputPath, config, directOutput);
  }
}

/**
 * 将 OpenCode 格式配置透传写入 .opencode/opencode.json
 *
 * 写入 workspaceRoot/.opencode/opencode.json。
 * 执行到什么节点就动态挂载什么 mcp：每次调用覆盖为该节点配置的 mcp，不合并前序节点。
 * 仅支持 OpenCode MCP 格式（type: local|remote），不做格式转换。
 */
async function writeOpenCodeJson(
  workspaceRoot: string,
  mcpConfig: Record<string, unknown>
): Promise<void> {
  const mcpServers = (mcpConfig.mcpServers as Record<string, unknown>) ?? {};
  const opencodeMcp: Record<string, unknown> = {};

  for (const [name, cfg] of Object.entries(mcpServers)) {
    const c = cfg as Record<string, unknown>;
    // OpenCode 支持 remote | local；streamableHttp/sse/http 视为 remote（均有 url）
    const isRemoteLike =
      (c?.type === 'remote' ||
        c?.type === 'streamableHttp' ||
        c?.type === 'sse' ||
        c?.type === 'http') &&
      typeof c.url === 'string';
    if (isRemoteLike) {
      const entry: Record<string, unknown> = {
        type: 'remote',
        url: c.url,
        enabled: c.enabled ?? true,
      };
      if (c.headers && typeof c.headers === 'object' && !Array.isArray(c.headers)) {
        entry.headers = c.headers;
      }
      opencodeMcp[name] = entry;
    } else if (c?.type === 'local' && c?.command) {
      const cmd = c.command;
      const args = Array.isArray(c.args) ? c.args : [];
      const commandArray = (
        Array.isArray(cmd) ? [...(cmd as unknown[])] : [String(cmd), ...args]
      ).map(String);
      const entry: Record<string, unknown> = {
        type: 'local',
        command: commandArray,
        enabled: c.enabled ?? true,
      };
      const envVars = c.environment && typeof c.environment === 'object' ? c.environment : null;
      if (envVars && !Array.isArray(envVars)) {
        entry.environment = Object.fromEntries(
          Object.entries(envVars as Record<string, unknown>).map(([k, v]) => [k, String(v ?? '')])
        );
      }
      opencodeMcp[name] = entry;
    } else {
      logger.warn(
        'McpMerge',
        `MCP server "${name}" skipped: must be OpenCode format (type: local|remote)`,
        {
          keys: Object.keys(c),
        }
      );
    }
  }

  const opencodePath = path.join(workspaceRoot, '.opencode', 'opencode.json');
  const baseConfig = await loadOpenCodeBaseConfig();
  const baseMcp =
    baseConfig.mcp &&
    typeof baseConfig.mcp === 'object' &&
    baseConfig.mcp !== null &&
    !Array.isArray(baseConfig.mcp)
      ? (baseConfig.mcp as Record<string, unknown>)
      : {};

  const baseSkills = baseConfig.skills as Record<string, unknown> | undefined;
  const existingPaths = (baseSkills?.paths as string[] | undefined) ?? [];
  const skillsPaths = [
    ...existingPaths,
    ...env.opencodeSkillsPaths.filter((p) => !existingPaths.includes(p)),
  ];
  const skillsConfig = skillsPaths.length > 0 ? { ...baseSkills, paths: skillsPaths } : baseSkills;
  // mcp 动态挂载，后执行节点覆盖之前的配置
  const finalMcp = { ...baseMcp, ...opencodeMcp };
  const content = JSON.stringify(
    {
      ...baseConfig,
      mcp: finalMcp,
      ...(skillsConfig && Object.keys(skillsConfig).length > 0 ? { skills: skillsConfig } : {}),
    },
    null,
    2
  );
  await fs.promises.mkdir(path.dirname(opencodePath), { recursive: true });
  await fs.promises.writeFile(opencodePath, content, 'utf-8');
  const finalMcpCount = Object.keys(finalMcp).length;
  logger.debug('McpMerge', `Wrote .opencode/opencode.json to ${opencodePath}`, {
    finalMcpCount,
    mcpNames: Object.keys(finalMcp),
  });
}

/** 加载 OpenCode 基础配置（种子） */
async function loadOpenCodeBaseConfig(): Promise<Record<string, unknown>> {
  const candidates = [
    env.opencodeConfigSeedPath,
    path.join(process.cwd(), 'docker', 'opencode-config.json'),
    path.join(process.cwd(), '..', 'docker', 'opencode-config.json'),
  ].filter(Boolean) as string[];

  for (const p of candidates) {
    try {
      if (fs.existsSync(p)) {
        const raw = await fs.promises.readFile(p, 'utf-8');
        return JSON.parse(raw) as Record<string, unknown>;
      }
    } catch {
      /* ignore */
    }
  }
  return {};
}
