import { Router } from 'express';

import { executionsRouter } from '../executions/index.js';
import { executorImagesRouter } from '../executorImages/index.js';
import mcpRouter from '../mcp/router.js';
import { workflowDescriptionsRouter } from '../workflowDescriptions/index.js';

import mcpPluginsRouter from './mcpPlugins.js';
import opencodeRouter from './opencode.js';
import skillsRouter from './skills.js';
import workflowRouter from './workflow.js';

const router: Router = Router();

/**
 * API 路由配置
 *
 * 路径格式:
 *   /api/opencode/*        - OpenCode CLI 操作接口
 *   /api/mcp/*             - MCP 服务（load_workflow、list_skills、list_mcp_plugins、add_mcp_plugin 等工具）+ 工作流推送 SSE
 *   /api/skills            - Skill 管理
 *   /api/mcp-plugins       - MCP 插件管理
 *   /api/workflows         - 工作流 CRUD 与执行
 *   /api/executions        - 执行状态（running）+ 执行快照（snapshots）
 *   /api/executor-images   - 执行器镜像管理（独立模块）
 *   /api/workflow-descriptions - 全部工作流描述（轻量列表，独立模块）
 */
router.use('/opencode', opencodeRouter);
router.use(mcpRouter);
router.use('/skills', skillsRouter);
router.use('/mcp-plugins', mcpPluginsRouter);
router.use('/workflows', workflowRouter);
router.use('/workflow-descriptions', workflowDescriptionsRouter);
router.use('/executions', executionsRouter);
router.use('/executor-images', executorImagesRouter);

export default router;
