/**
 * MCP 服务端：暴露 load_workflow、list_skills、list_mcp_plugins、add_mcp_plugin 等工具供 Raccoon（OpenCode agent）调用
 */

import { randomUUID } from 'node:crypto';

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { isInitializeRequest } from '@modelcontextprotocol/sdk/types.js';
import { WorkflowSchema } from '@workspace/shared/workflow';
import { z } from 'zod';

import { env } from '../config/env.js';
import logger from '../utils/logger.js';
import * as mcpStorage from '../utils/mcpPluginStorage.js';
import * as skillStorage from '../utils/skillStorage.js';

import { getActiveWorkflow } from './activeContextStore.js';
import { addWorkflow } from './workflowStore.js';

import type { Implementation } from '@modelcontextprotocol/sdk/types.js';
import type { IncomingMessage, ServerResponse } from 'node:http';

const SERVER_INFO: Implementation = {
  name: 'opencodeflow-backend',
  version: '1.0.0',
};

const EMPTY_PLACEHOLDER = '{}';

/**
 * 确保 MCP 工具返回的 content 中至少有一个非空 text 块。
 * OpenAI 兼容 API 要求 tool role 的 content 不能为空，否则会报 "tool role content cannot be empty"。
 * 处理逻辑：
 * 1. content 为空或缺失 → 添加 [ { type: 'text', text: '{}' } ]
 * 2. 所有 text 类型的项，空/空白 → 替换为 '{}'
 * 3. 若处理后没有任何非空 text 块（如仅有 image 等）→ 追加 { type: 'text', text: '{}' }
 */
function ensureNonEmptyContent<
  T extends { content?: Array<{ type: string; text?: string }>; isError?: boolean },
>(result: T): T {
  const content = result.content ?? [];
  if (content.length === 0) {
    return { ...result, content: [{ type: 'text' as const, text: EMPTY_PLACEHOLDER }] } as T;
  }
  const normalized = content.map((c) => {
    if (c.type === 'text') {
      const t = c.text;
      const safe = typeof t === 'string' && t.trim().length > 0 ? t : EMPTY_PLACEHOLDER;
      return { ...c, text: safe };
    }
    return c;
  });
  // 归一化后，若有 text 块则其 text 已保证非空（空则已替换为 '{}'）；若无则追加占位
  const hasTextBlock = normalized.some((c) => c.type === 'text');
  const finalContent = hasTextBlock
    ? normalized
    : [...normalized, { type: 'text' as const, text: EMPTY_PLACEHOLDER }];
  return { ...result, content: finalContent } as T;
}

/**
 * 校验 serverConfig 格式，返回错误信息或 null
 * 支持单服务（McpServerConfig）和多服务（{ mcp: Record<string, McpServerConfig> }）
 */
function validateMcpServerConfig(obj: unknown): string | null {
  if (!obj || typeof obj !== 'object') return 'serverConfig must be an object';

  const configs: Array<{ type: unknown; url?: unknown; command?: unknown }> = [];

  if ('mcp' in (obj as Record<string, unknown>)) {
    const mcp = (obj as Record<string, unknown>).mcp;
    if (!mcp || typeof mcp !== 'object') return 'serverConfig.mcp must be an object';
    for (const cfg of Object.values(mcp as Record<string, unknown>)) {
      if (cfg && typeof cfg === 'object')
        configs.push(cfg as { type: unknown; url?: unknown; command?: unknown });
    }
    if (configs.length === 0)
      return 'serverConfig.mcp must contain at least one valid server config';
  } else {
    configs.push(obj as { type: unknown; url?: unknown; command?: unknown });
  }

  for (let i = 0; i < configs.length; i++) {
    const c = configs[i];
    if (!c) continue;
    const type = c.type;
    if (type !== 'local' && type !== 'remote') {
      return `serverConfig${configs.length > 1 ? `[${i}]` : ''}: type must be "local" or "remote"`;
    }
    if (type === 'remote') {
      if (!c.url || typeof c.url !== 'string' || !c.url.trim()) {
        return `serverConfig${configs.length > 1 ? `[${i}]` : ''}: remote type requires non-empty url`;
      }
    }
    if (type === 'local') {
      const cmd = c.command;
      if (cmd === undefined || cmd === null) {
        return `serverConfig${configs.length > 1 ? `[${i}]` : ''}: local type requires command (string or string[])`;
      }
      if (Array.isArray(cmd)) {
        if (cmd.length === 0 || !cmd.every((x) => typeof x === 'string')) {
          return `serverConfig${configs.length > 1 ? `[${i}]` : ''}: local command array must have at least one string`;
        }
      } else if (typeof cmd !== 'string' || !cmd.trim()) {
        return `serverConfig${configs.length > 1 ? `[${i}]` : ''}: local command must be non-empty string or string[]`;
      }
    }
  }

  return null;
}

/** 创建并配置 McpServer（含 load_workflow、list_skills、list_mcp_plugins、add_mcp_plugin 工具） */
function createMcpServer(): McpServer {
  const server = new McpServer(SERVER_INFO, {
    capabilities: { logging: {} },
  });

  server.registerTool(
    'list_skills',
    {
      title: 'List Skills',
      description:
        '获取平台可用的 Skill 列表。用于了解可用的 Skill 能力或管理 Skill。返回 id、name、description、path。',
      inputSchema: {},
    },
    async (_args, _extra) => {
      try {
        const skills = await skillStorage.findAll();
        const basePath = env.opencodeSkillsPaths[0] || '/app/resources/skills';
        const items = skills.map((s) => ({
          id: s.id,
          name: s.name,
          description: s.description || '',
          path: `${basePath}/${s.id}`,
        }));
        return ensureNonEmptyContent({
          content: [
            {
              type: 'text' as const,
              text: JSON.stringify({ skills: items }, null, 2),
            },
          ],
        });
      } catch (err) {
        logger.error('MCP', 'list_skills error', err as Error);
        return ensureNonEmptyContent({
          content: [{ type: 'text' as const, text: `Error: ${(err as Error).message}` }],
          isError: true,
        });
      }
    }
  );

  server.registerTool(
    'list_mcp_plugins',
    {
      title: 'List MCP Plugins',
      description:
        '获取平台可用的 MCP 插件列表。Raccoon 应在需要为 opencodeCli 节点配置 MCP 能力，或者需要管理 MCP 插件时调用此工具。返回 id、name、description、serverConfig、requiredVariables、tags。',
      inputSchema: {},
    },
    async (_args, _extra) => {
      try {
        const plugins = await mcpStorage.findAll();
        const items = plugins.map((p) => ({
          id: p.id,
          name: p.name,
          description: p.description || '',
          serverConfig: p.serverConfig,
          requiredVariables: p.requiredVariables,
          tags: p.tags,
        }));
        return ensureNonEmptyContent({
          content: [
            {
              type: 'text' as const,
              text: JSON.stringify({ plugins: items }, null, 2),
            },
          ],
        });
      } catch (err) {
        logger.error('MCP', 'list_mcp_plugins error', err as Error);
        return ensureNonEmptyContent({
          content: [{ type: 'text' as const, text: `Error: ${(err as Error).message}` }],
          isError: true,
        });
      }
    }
  );

  server.registerTool(
    'get_active_workflow',
    {
      title: 'Get Active Workflow',
      description:
        '获取用户当前打开的工作流画布快照。当用户要求修改已有工作流时，先调用此工具获取当前状态，再基于该状态生成修改后的工作流，并用 load_workflow(mode: "replace", targetWorkflowId) 写回。',
      inputSchema: {
        clientId: z.string().min(1).describe('前端 prompt 中注入的 clientId，用于按用户查表'),
      },
    },
    async ({ clientId }, _extra) => {
      try {
        const trimmedId = typeof clientId === 'string' ? clientId.trim() : '';
        const snapshot = trimmedId ? getActiveWorkflow(trimmedId) : null;
        if (!snapshot) {
          return ensureNonEmptyContent({
            content: [
              {
                type: 'text' as const,
                text: 'No active workflow. The user has not opened a workflow in the editor, or has not sent a message with an open workflow.',
              },
            ],
          });
        }
        return ensureNonEmptyContent({
          content: [
            {
              type: 'text' as const,
              text: JSON.stringify({
                id: snapshot.id,
                name: snapshot.name,
                workflow: snapshot.workflow,
              }),
            },
          ],
        });
      } catch (err) {
        logger.error('MCP', 'get_active_workflow error', err as Error);
        return ensureNonEmptyContent({
          content: [{ type: 'text' as const, text: `Error: ${(err as Error).message}` }],
          isError: true,
        });
      }
    }
  );

  server.registerTool(
    'load_workflow',
    {
      title: 'Load Workflow',
      description:
        '将澄清后的工作流 JSON 加载到 OpenCodeflow 系统中。Raccoon 在完成需求澄清后调用此工具，传入符合 Workflow 结构的 JSON。前端将收到推送并可选择是否保存。修改已有工作流时，使用 mode: "replace" 和 targetWorkflowId 整体替换画布。',
      inputSchema: {
        workflowJson: z
          .string()
          .describe(
            '完整 Workflow JSON 字符串，或 { version, type: "opencode-workflow", workflow } 格式'
          ),
        name: z.string().optional().describe('可选，覆盖工作流名称'),
        clientId: z
          .string()
          .min(1)
          .describe(
            '定向推送给该用户的 SSE 连接。前端在 prompt 中会注入此值，Raccoon 需原样传入。'
          ),
        mode: z
          .enum(['create', 'replace'])
          .optional()
          .describe('create: 新建（默认）；replace: 整体替换当前画布'),
        targetWorkflowId: z
          .string()
          .min(1)
          .optional()
          .describe('mode 为 replace 时必填，指定要替换的画布工作流 ID'),
      },
    },
    async ({ workflowJson, name, clientId, mode, targetWorkflowId }, _extra) => {
      try {
        let data: Record<string, unknown>;
        try {
          data = JSON.parse(workflowJson) as Record<string, unknown>;
        } catch {
          return ensureNonEmptyContent({
            content: [
              {
                type: 'text' as const,
                text: 'Invalid JSON: workflowJson 必须是合法的 JSON 字符串',
              },
            ],
            isError: true,
          });
        }

        // 支持 { version, type, workflow } 导出格式
        let workflowObj = data;
        if (
          data.type === 'opencode-workflow' &&
          data.workflow &&
          typeof data.workflow === 'object'
        ) {
          workflowObj = data.workflow as Record<string, unknown>;
        }

        const now = new Date().toISOString();
        const toValidate = {
          ...workflowObj,
          createdAt: (workflowObj.createdAt as string) || now,
          updatedAt: (workflowObj.updatedAt as string) || now,
        };

        const result = WorkflowSchema.safeParse(toValidate);
        if (!result.success) {
          const issues = result.error.issues
            .slice(0, 5)
            .map((i) => `${String(i.path.join('.'))}: ${i.message}`)
            .join('; ');
          return ensureNonEmptyContent({
            content: [{ type: 'text' as const, text: `Validation failed: ${issues}` }],
            isError: true,
          });
        }

        let workflow = result.data as Parameters<typeof addWorkflow>[0];
        if (name?.trim()) {
          workflow = { ...workflow, name: name.trim(), updatedAt: now };
        }

        const effectiveMode = (mode as 'create' | 'replace' | undefined) ?? 'create';
        const effectiveClientId = typeof clientId === 'string' ? clientId.trim() : '';
        if (!effectiveClientId) {
          return ensureNonEmptyContent({
            content: [{ type: 'text' as const, text: 'clientId is required and cannot be empty' }],
            isError: true,
          });
        }
        await addWorkflow(workflow, {
          clientId: effectiveClientId,
          mode: effectiveMode,
          targetWorkflowId,
        });
        logger.info('MCP', 'Workflow loaded via load_workflow', {
          workflowId: workflow.id,
          workflowName: workflow.name,
          nodesCount: workflow.nodes.length,
          clientId: `${effectiveClientId.substring(0, 8)}...`,
        });

        return ensureNonEmptyContent({
          content: [
            {
              type: 'text' as const,
              text: `Workflow "${workflow.name}" (id: ${workflow.id}) loaded successfully. Frontend will receive a notification. User can save it from the workflow editor.`,
            },
          ],
        });
      } catch (err) {
        logger.error('MCP', 'load_workflow error', err as Error);
        return ensureNonEmptyContent({
          content: [{ type: 'text' as const, text: `Error: ${(err as Error).message}` }],
          isError: true,
        });
      }
    }
  );

  server.registerTool(
    'add_mcp_plugin',
    {
      title: 'Add MCP Plugin',
      description:
        '添加新的 MCP 插件到平台。当 list_mcp_plugins 无可复用插件时，Raccoon 可调用此工具创建插件。创建后可在 opencodeCli 节点的 mcpPluginIds 中引用返回的 id。serverConfig 支持：remote 型需 url；local 型需 command（字符串或数组）。多服务格式：{ mcp: { "serverName": { type, url?|command?, ... } } }。',
      inputSchema: {
        name: z.string().min(1).describe('插件显示名称，必填'),
        description: z.string().optional().describe('插件描述'),
        serverConfig: z
          .union([z.string(), z.record(z.string(), z.unknown())])
          .describe(
            'MCP 服务器配置，JSON 字符串或对象。remote: { type: "remote", url: string }；local: { type: "local", command: string | string[] }'
          ),
        requiredVariables: z
          .array(
            z.object({
              name: z.string(),
              label: z.string().optional(),
              secret: z.boolean().optional(),
            })
          )
          .optional()
          .describe('必填变量声明，用于 ${VAR} 占位符'),
        tags: z.array(z.string()).optional().describe('标签列表'),
      },
    },
    async ({ name, description, serverConfig, requiredVariables, tags }, _extra) => {
      try {
        if (!name || typeof name !== 'string' || !name.trim()) {
          return ensureNonEmptyContent({
            content: [
              {
                type: 'text' as const,
                text: 'name is required and cannot be empty or whitespace-only',
              },
            ],
            isError: true,
          });
        }
        let configObj: Record<string, unknown>;
        if (typeof serverConfig === 'string') {
          try {
            configObj = JSON.parse(serverConfig) as Record<string, unknown>;
          } catch {
            return ensureNonEmptyContent({
              content: [
                {
                  type: 'text' as const,
                  text: 'Invalid JSON: serverConfig 必须是合法的 JSON 字符串',
                },
              ],
              isError: true,
            });
          }
        } else if (serverConfig && typeof serverConfig === 'object') {
          configObj = serverConfig as Record<string, unknown>;
        } else {
          return ensureNonEmptyContent({
            content: [
              {
                type: 'text' as const,
                text: 'serverConfig is required and must be a valid object or JSON string',
              },
            ],
            isError: true,
          });
        }

        const validationError = validateMcpServerConfig(configObj);
        if (validationError) {
          return ensureNonEmptyContent({
            content: [{ type: 'text' as const, text: validationError }],
            isError: true,
          });
        }

        const plugin = await mcpStorage.create({
          name: name.trim(),
          description: description?.trim() || undefined,
          serverConfig: configObj as import('@workspace/shared').McpPlugin['serverConfig'],
          requiredVariables:
            requiredVariables && requiredVariables.length > 0 ? requiredVariables : undefined,
          tags: tags && tags.length > 0 ? tags : undefined,
        });

        logger.info('MCP', 'MCP plugin added via add_mcp_plugin', {
          pluginId: plugin.id,
          pluginName: plugin.name,
        });

        return ensureNonEmptyContent({
          content: [
            {
              type: 'text' as const,
              text: `MCP plugin "${plugin.name}" (id: ${plugin.id}) added successfully. Use this id in mcpPluginIds when generating opencodeCli nodes.`,
            },
          ],
        });
      } catch (err) {
        logger.error('MCP', 'add_mcp_plugin error', err as Error);
        return ensureNonEmptyContent({
          content: [{ type: 'text' as const, text: `Error: ${(err as Error).message}` }],
          isError: true,
        });
      }
    }
  );

  server.registerTool(
    'update_mcp_plugin',
    {
      title: 'Update MCP Plugin',
      description: '修改已有的 MCP 插件配置',
      inputSchema: {
        id: z.string().min(1).describe('要修改的 MCP 插件 ID'),
        name: z.string().min(1).optional().describe('插件显示名称'),
        description: z.string().optional().describe('插件描述'),
        serverConfig: z
          .union([z.string(), z.record(z.string(), z.unknown())])
          .optional()
          .describe('MCP 服务器配置'),
        requiredVariables: z
          .array(
            z.object({
              name: z.string(),
              label: z.string().optional(),
              secret: z.boolean().optional(),
            })
          )
          .optional(),
        tags: z.array(z.string()).optional(),
      },
    },
    async ({ id, name, description, serverConfig, requiredVariables, tags }, _extra) => {
      try {
        let configObj: Record<string, unknown> | undefined;
        if (typeof serverConfig === 'string') {
          configObj = JSON.parse(serverConfig) as Record<string, unknown>;
        } else if (serverConfig && typeof serverConfig === 'object') {
          configObj = serverConfig as Record<string, unknown>;
        }

        if (configObj) {
          const validationError = validateMcpServerConfig(configObj);
          if (validationError) {
            return ensureNonEmptyContent({
              content: [{ type: 'text' as const, text: validationError }],
              isError: true,
            });
          }
        }

        const updates: Partial<import('@workspace/shared').McpPlugin> = {};
        if (name) updates.name = name.trim();
        if (description !== undefined) updates.description = description.trim();
        if (configObj)
          updates.serverConfig = configObj as import('@workspace/shared').McpPlugin['serverConfig'];
        if (requiredVariables) updates.requiredVariables = requiredVariables;
        if (tags) updates.tags = tags;

        const plugin = await mcpStorage.update(id, updates);
        if (!plugin) {
          return ensureNonEmptyContent({
            content: [{ type: 'text' as const, text: `Plugin with ID ${id} not found.` }],
            isError: true,
          });
        }

        return ensureNonEmptyContent({
          content: [
            { type: 'text' as const, text: `MCP plugin "${plugin.name}" updated successfully.` },
          ],
        });
      } catch (err) {
        return ensureNonEmptyContent({
          content: [{ type: 'text' as const, text: `Error: ${(err as Error).message}` }],
          isError: true,
        });
      }
    }
  );

  server.registerTool(
    'delete_mcp_plugin',
    {
      title: 'Delete MCP Plugin',
      description: '删除已有的 MCP 插件',
      inputSchema: {
        id: z.string().min(1).describe('要删除的 MCP 插件 ID'),
      },
    },
    async ({ id }, _extra) => {
      try {
        const success = await mcpStorage.remove(id);
        if (!success) {
          return ensureNonEmptyContent({
            content: [{ type: 'text' as const, text: `Plugin with ID ${id} not found.` }],
            isError: true,
          });
        }
        return ensureNonEmptyContent({
          content: [{ type: 'text' as const, text: `MCP plugin ${id} deleted successfully.` }],
        });
      } catch (err) {
        return ensureNonEmptyContent({
          content: [{ type: 'text' as const, text: `Error: ${(err as Error).message}` }],
          isError: true,
        });
      }
    }
  );

  server.registerTool(
    'add_skill',
    {
      title: 'Add Skill',
      description:
        '添加一个新的 Skill。文件列表中必须包含 SKILL.md，并在其 frontmatter 中包含 name 和 description。',
      inputSchema: {
        files: z
          .array(
            z.object({
              path: z.string().describe('相对路径，如 SKILL.md'),
              content: z.string().describe('文件内容'),
            })
          )
          .min(1)
          .describe('包含 SKILL.md 等文件的数组'),
      },
    },
    async ({ files }, _extra) => {
      try {
        const skill = await skillStorage.create(files);
        return ensureNonEmptyContent({
          content: [{ type: 'text' as const, text: `Skill "${skill.name}" added successfully.` }],
        });
      } catch (err) {
        return ensureNonEmptyContent({
          content: [{ type: 'text' as const, text: `Error: ${(err as Error).message}` }],
          isError: true,
        });
      }
    }
  );

  server.registerTool(
    'update_skill',
    {
      title: 'Update Skill',
      description: '更新一个已有的 Skill。将使用新提供的文件列表完全替换旧文件。',
      inputSchema: {
        name: z.string().min(1).describe('要更新的 Skill 的名称（对应 SKILL.md 中的 name）'),
        files: z
          .array(
            z.object({
              path: z.string().describe('相对路径，如 SKILL.md'),
              content: z.string().describe('文件内容'),
            })
          )
          .min(1)
          .describe('包含 SKILL.md 等文件的数组'),
      },
    },
    async ({ name, files }, _extra) => {
      try {
        const exists = await skillStorage.exists(name);
        if (!exists) {
          return ensureNonEmptyContent({
            content: [{ type: 'text' as const, text: `Skill "${name}" not found.` }],
            isError: true,
          });
        }
        // 删除旧的
        await skillStorage.remove(name);
        // 创建新的
        const skill = await skillStorage.create(files);
        return ensureNonEmptyContent({
          content: [{ type: 'text' as const, text: `Skill "${skill.name}" updated successfully.` }],
        });
      } catch (err) {
        return ensureNonEmptyContent({
          content: [{ type: 'text' as const, text: `Error: ${(err as Error).message}` }],
          isError: true,
        });
      }
    }
  );

  server.registerTool(
    'delete_skill',
    {
      title: 'Delete Skill',
      description: '删除一个已有的 Skill。',
      inputSchema: {
        name: z.string().min(1).describe('要删除的 Skill 的名称'),
      },
    },
    async ({ name }, _extra) => {
      try {
        const success = await skillStorage.remove(name);
        if (!success) {
          return ensureNonEmptyContent({
            content: [{ type: 'text' as const, text: `Skill "${name}" not found.` }],
            isError: true,
          });
        }
        return ensureNonEmptyContent({
          content: [{ type: 'text' as const, text: `Skill "${name}" deleted successfully.` }],
        });
      } catch (err) {
        return ensureNonEmptyContent({
          content: [{ type: 'text' as const, text: `Error: ${(err as Error).message}` }],
          isError: true,
        });
      }
    }
  );

  return server;
}

/** 按 session 缓存的 transport */
const transportsBySession = new Map<string, StreamableHTTPServerTransport>();

function sendJsonError(res: ServerResponse, statusCode: number, body: unknown): void {
  if (res.headersSent) return;
  const json = JSON.stringify(body);
  res.writeHead(statusCode, { 'Content-Type': 'application/json' });
  res.end(json);
}

/** 处理 MCP HTTP 请求（GET/POST/DELETE） */
export async function handleMcpRequest(
  req: IncomingMessage,
  res: ServerResponse,
  body?: unknown
): Promise<void> {
  const method = req.method?.toUpperCase();
  const sessionId = req.headers['mcp-session-id'] as string | undefined;

  if (method === 'POST') {
    if (sessionId && transportsBySession.has(sessionId)) {
      const transport = transportsBySession.get(sessionId)!;
      await transport.handleRequest(req, res, body);
      return;
    }
    if (!sessionId && body && typeof body === 'object' && isInitializeRequest(body)) {
      const transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: () => randomUUID(),
        onsessioninitialized: (sid) => {
          transportsBySession.set(sid, transport);
          logger.info('MCP', 'Session initialized', { sessionId: sid });
        },
      });
      transport.onclose = () => {
        const sid = transport.sessionId;
        if (sid) {
          transportsBySession.delete(sid);
          logger.info('MCP', 'Session closed', { sessionId: sid });
        }
      };
      const server = createMcpServer();
      await server.connect(transport);
      await transport.handleRequest(req, res, body);
      return;
    }
    if (!res.headersSent) {
      sendJsonError(res, 400, {
        jsonrpc: '2.0',
        error: {
          code: -32000,
          message: 'Bad Request: No valid session ID or missing initialize request',
        },
        id: null,
      });
    }
    return;
  }

  if (method === 'GET') {
    if (!sessionId || !transportsBySession.has(sessionId)) {
      if (!res.headersSent) {
        res.writeHead(400).end('Invalid or missing mcp-session-id header');
      }
      return;
    }
    const transport = transportsBySession.get(sessionId)!;
    await transport.handleRequest(req, res);
    return;
  }

  if (method === 'DELETE') {
    if (!sessionId || !transportsBySession.has(sessionId)) {
      if (!res.headersSent) {
        res.writeHead(400).end('Invalid or missing mcp-session-id header');
      }
      return;
    }
    const transport = transportsBySession.get(sessionId)!;
    await transport.handleRequest(req, res);
    transportsBySession.delete(sessionId);
    return;
  }

  if (!res.headersSent) {
    sendJsonError(res, 405, {
      jsonrpc: '2.0',
      error: { code: -32601, message: 'Method not allowed' },
      id: null,
    });
  }
}
