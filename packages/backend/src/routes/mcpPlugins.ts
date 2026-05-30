/**
 * MCP Plugins API 路由
 *
 *   /api/mcp-plugins/*     - MCP 插件管理
 */

import { Router } from 'express';

import {
  listMcpPlugins,
  getMcpPlugin,
  createMcpPlugin,
  updateMcpPlugin,
  deleteMcpPlugin,
} from '../controllers/mcpPlugins/mcpPluginController.js';

const router: Router = Router();

router.get('/', listMcpPlugins);
router.get('/:id', getMcpPlugin);
router.post('/', createMcpPlugin);
router.put('/:id', updateMcpPlugin);
router.delete('/:id', deleteMcpPlugin);

export default router;
