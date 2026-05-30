/**
 * OpenCode CLI API 路由
 *
 * @openapi
 * tags:
 *   - name: OpenCode
 *     description: OpenCode CLI 操作接口
 *   - name: Sessions
 *     description: 会话管理接口
 *   - name: Stats
 *     description: 使用统计接口
 */

import { Router } from 'express';

import {
  verifyApiKey,
  executeCommand,
  executeCommandStream,
  handleCancelExecution,
  browsePath,
  createDirectory,
  getExecutorWorkingDir,
  copyWorkspace,
} from '../controllers/opencode/index.js';
import {
  getSessions,
  getSessionStats,
  getSessionDetail,
  deleteSessionRecord,
  clearAllSessions,
} from '../controllers/session/index.js';
import { getUsageStats } from '../controllers/stats/index.js';
import {
  validateExecuteRequest,
  validateCancelRequest,
  validateGetSessionsQuery,
  validateSessionIdParam,
  validateBrowseQuery,
  validateMkdirBody,
  validateCopyWorkspaceBody,
} from '../middlewares/validateRequest.js';
const router: Router = Router();

/**
 * @openapi
 * /api/opencode/browse:
 *   get:
 *     summary: 浏览工作目录下的文件和目录
 *     tags: [OpenCode]
 *     parameters:
 *       - in: query
 *         name: path
 *         schema:
 *           type: string
 *           default: ''
 *         description: 部分路径（用于搜索过滤）
 *       - in: query
 *         name: type
 *         schema:
 *           type: string
 *           enum: [dir, file, all]
 *           default: all
 *         description: 浏览类型
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           default: 50
 *         description: 返回条目数量限制
 *       - in: query
 *         name: basePath
 *         schema:
 *           type: string
 *         description: 基础路径（可选，覆盖默认 CWD）
 *     responses:
 *       200:
 *         description: 文件/目录列表
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 entries:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       name:
 *                         type: string
 *                       path:
 *                         type: string
 *                       type:
 *                         type: string
 *                         enum: [file, directory]
 */
router.get('/browse', validateBrowseQuery, browsePath);

/**
 * GET /api/opencode/executor-working-dir
 * 返回执行器镜像的 WorkingDir（如 /workspace），用于展示默认 workspace 路径
 * Query: executorImageId（可选）
 */
router.get('/executor-working-dir', getExecutorWorkingDir);

/**
 * @openapi
 * /api/opencode/mkdir:
 *   post:
 *     summary: 创建目录
 *     tags: [OpenCode]
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [path]
 *             properties:
 *               path:
 *                 type: string
 *               basePath:
 *                 type: string
 *     responses:
 *       200:
 *         description: 创建成功
 *       400:
 *         description: 路径无效或越界
 */
router.post('/mkdir', validateMkdirBody, createDirectory);

/**
 * POST /api/opencode/workspaces/copy
 * 复制源工作流 workspace 到目标路径（用于合并时复制 workspace）
 */
router.post('/workspaces/copy', validateCopyWorkspaceBody, copyWorkspace);

/**
 * @openapi
 * /api/opencode/verify:
 *   post:
 *     summary: 检查 backend MINIMAX_API_KEY 是否已配置
 *     tags: [OpenCode]
 *     responses:
 *       200:
 *         description: 验证结果
 *       401:
 *         description: MINIMAX_API_KEY 未配置
 */
router.post('/verify', verifyApiKey);

/**
 * @openapi
 * /api/opencode/execute:
 *   post:
 *     summary: 执行 CLI 命令（底层 OpenCode）
 *     tags: [OpenCode]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - prompt
 *             properties:
 *               prompt:
 *                 type: string
 *                 description: 要执行的提示词/指令
 *               cwd:
 *                 type: string
 *                 description: 工作目录
 *               stream:
 *                 type: boolean
 *                 description: 是否启用流式输出
 *               model:
 *                 type: string
 *                 description: AI 模型，可选；未提供或为空时使用默认模型 minimax/MiniMax-M2.7
 *               timeout:
 *                 type: number
 *                 description: 超时时间（毫秒）
 *               mcpPluginIds:
 *                 type: array
 *                 items:
 *                   type: string
 *                 description: MCP 插件 ID 列表，写入 .opencode/opencode.json 的 mcp 字段
 *               mcpPluginVars:
 *                 type: object
 *                 additionalProperties:
 *                   type: object
 *                   additionalProperties:
 *                     type: string
 *                 description: MCP 插件变量 pluginId -> { varName -> value }，用于 ${VAR} 占位符
 *     responses:
 *       200:
 *         description: 执行结果
 *       401:
 *         description: 未授权
 *       503:
 *         description: CLI 不可用
 */
router.post('/execute', validateExecuteRequest, (req, res, next) => {
  const body = req.body as { stream?: boolean };
  if (body.stream) {
    executeCommandStream(req, res, next);
  } else {
    executeCommand(req, res, next);
  }
});

/**
 * @openapi
 * /api/opencode/cancel:
 *   post:
 *     summary: 取消正在执行的命令
 *     tags: [OpenCode]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - contextId
 *             properties:
 *               contextId:
 *                 type: string
 *                 description: 执行上下文 ID
 *     responses:
 *       200:
 *         description: 取消结果
 *       404:
 *         description: 上下文不存在
 */
router.post('/cancel', validateCancelRequest, handleCancelExecution);

/**
 * @openapi
 * /api/opencode/usage:
 *   get:
 *     summary: 获取 API 使用统计
 *     tags: [Stats]
 *     responses:
 *       200:
 *         description: 使用统计
 */
router.get('/usage', getUsageStats);

/**
 * @openapi
 * /api/opencode/sessions:
 *   get:
 *     summary: 获取会话历史列表
 *     tags: [Sessions]
 *     parameters:
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           default: 20
 *         description: 返回的会话数量限制
 *     responses:
 *       200:
 *         description: 会话列表
 *   delete:
 *     summary: 清空所有会话历史
 *     tags: [Sessions]
 *     responses:
 *       200:
 *         description: 清空成功
 */
router.get('/sessions', validateGetSessionsQuery, getSessions);
router.delete('/sessions', clearAllSessions);

/**
 * @openapi
 * /api/opencode/sessions/stats:
 *   get:
 *     summary: 获取会话历史统计信息
 *     tags: [Sessions]
 *     responses:
 *       200:
 *         description: 统计信息
 */
router.get('/sessions/stats', getSessionStats);

/**
 * @openapi
 * /api/opencode/sessions/{sessionId}:
 *   get:
 *     summary: 获取指定会话的详细信息
 *     tags: [Sessions]
 *     parameters:
 *       - in: path
 *         name: sessionId
 *         required: true
 *         schema:
 *           type: string
 *         description: 会话 ID
 *     responses:
 *       200:
 *         description: 会话详情
 *       404:
 *         description: 会话不存在
 *   delete:
 *     summary: 删除指定的会话记录
 *     tags: [Sessions]
 *     parameters:
 *       - in: path
 *         name: sessionId
 *         required: true
 *         schema:
 *           type: string
 *         description: 会话 ID
 *     responses:
 *       200:
 *         description: 删除成功
 *       404:
 *         description: 会话不存在
 */
router.get('/sessions/:sessionId', validateSessionIdParam, getSessionDetail);
router.delete('/sessions/:sessionId', validateSessionIdParam, deleteSessionRecord);

export default router;
