/**
 * MCP 插件控制器
 *
 * 提供 MCP 插件的 CRUD 操作接口。
 *
 *
 * API:
 *   GET    /api/mcp-plugins          - 列表
 *   GET    /api/mcp-plugins/:id      - 详情
 *   POST   /api/mcp-plugins          - 创建
 *   PUT    /api/mcp-plugins/:id      - 更新
 *   DELETE /api/mcp-plugins/:id      - 删除
 */

import logger from '../../utils/logger.js';
import * as mcpStorage from '../../utils/mcpPluginStorage.js';
import { sendSuccess, sendNotFoundError, sendValidationError } from '../../utils/response.js';

import type { McpPlugin } from '@workspace/shared';
import type { Request, Response, NextFunction } from 'express';

/**
 * GET /api/mcp-plugins
 * 获取所有 MCP 插件列表
 */
export async function listMcpPlugins(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const plugins = await mcpStorage.findAll();
    sendSuccess(res, {
      plugins,
      count: plugins.length,
      basePath: mcpStorage.MCP_PLUGINS_DIR,
    });
  } catch (err) {
    logger.error('McpPlugin', 'Failed to list MCP plugins', err as Error);
    next(err);
  }
}

/**
 * GET /api/mcp-plugins/:id
 * 获取单个 MCP 插件详情
 */
export async function getMcpPlugin(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;
    if (!id) {
      sendValidationError(res, 'Plugin ID is required');
      return;
    }

    const plugin = await mcpStorage.findById(id);
    if (!plugin) {
      sendNotFoundError(res, `MCP plugin ${id} not found`);
      return;
    }

    sendSuccess(res, { plugin });
  } catch (err) {
    logger.error('McpPlugin', 'Failed to get MCP plugin', err as Error);
    next(err);
  }
}

/**
 * POST /api/mcp-plugins
 * 创建新的 MCP 插件（ID 由平台自动生成）
 */
export async function createMcpPlugin(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = req.body as {
      name?: string;
      description?: string;
      serverConfig?: unknown;
      requiredVariables?: McpPlugin['requiredVariables'];
      tags?: string[];
    };
    if (!body?.name || !body?.serverConfig) {
      sendValidationError(res, 'name and serverConfig are required');
      return;
    }

    const plugin = await mcpStorage.create({
      name: body.name,
      description: body.description,
      serverConfig: body.serverConfig as McpPlugin['serverConfig'],
      requiredVariables: body.requiredVariables,
      tags: body.tags,
    });
    logger.info('McpPlugin', `Created MCP plugin: ${plugin.id}`);

    sendSuccess(res, { plugin }, 201);
  } catch (err) {
    logger.error('McpPlugin', 'Failed to create MCP plugin', err as Error);
    next(err);
  }
}

/**
 * PUT /api/mcp-plugins/:id
 * 更新 MCP 插件
 */
export async function updateMcpPlugin(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { id } = req.params;
    const body = req.body as Partial<McpPlugin>;

    if (!id) {
      sendValidationError(res, 'Plugin ID is required');
      return;
    }

    const plugin = await mcpStorage.update(id, body);
    if (!plugin) {
      sendNotFoundError(res, `MCP plugin ${id} not found`);
      return;
    }

    logger.info('McpPlugin', `Updated MCP plugin: ${id}`);
    sendSuccess(res, { plugin });
  } catch (err) {
    logger.error('McpPlugin', 'Failed to update MCP plugin', err as Error);
    next(err);
  }
}

/**
 * DELETE /api/mcp-plugins/:id
 * 删除 MCP 插件
 */
export async function deleteMcpPlugin(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { id } = req.params;
    if (!id) {
      sendValidationError(res, 'Plugin ID is required');
      return;
    }

    const deleted = await mcpStorage.remove(id);
    if (!deleted) {
      sendNotFoundError(res, `MCP plugin ${id} not found`);
      return;
    }

    logger.info('McpPlugin', `Deleted MCP plugin: ${id}`);
    sendSuccess(res, { message: `MCP plugin ${id} deleted` });
  } catch (err) {
    logger.error('McpPlugin', 'Failed to delete MCP plugin', err as Error);
    next(err);
  }
}
