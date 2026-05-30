/**
 * MCP 路由：MCP 协议端点 + 前端工作流推送 SSE
 *
 * 多用户路由：按 clientId 注册，workflow-loaded 仅推送给触发该事件的 clientId 连接
 */

import { Router, type Request, type Response } from 'express';

import { handleMcpRequest } from './server.js';
import {
  getPersistedWorkflow,
  clearPersistedWorkflow,
  getWorkflows,
  workflowStoreEvents,
} from './workflowStore.js';

import type { LoadedWorkflowEvent } from './workflowStore.js';

const router: Router = Router();

/** clientId → 该 client 的 SSE Response 集合（多 tab 同 clientId 时可能多条） */
const clientsByClientId = new Map<string, Set<Response>>();

/** GET /mcp/workflow-events - SSE 推送 load_workflow 事件，必须传 ?clientId=xxx */
router.get('/mcp/workflow-events', async (req: Request, res: Response): Promise<void> => {
  const clientId = typeof req.query.clientId === 'string' ? req.query.clientId.trim() : undefined;
  if (!clientId) {
    res.status(400).json({ error: 'clientId query parameter is required' });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  let set = clientsByClientId.get(clientId);
  if (!set) {
    set = new Set<Response>();
    clientsByClientId.set(clientId, set);
  }
  set.add(res);

  try {
    const existing = await getPersistedWorkflow(clientId);
    if (existing) {
      // Send as workflow-loaded to ensure the frontend loads it
      res.write(`data: ${JSON.stringify({ type: 'workflow-loaded', ...existing })}\n\n`);
    }
  } catch {
    // Ignore read errors
  }

  const onWorkflowLoaded = (event: LoadedWorkflowEvent) => {
    if (res.writableEnded) return;
    const targetClientId = event.clientId;
    if (!targetClientId || clientId !== targetClientId) return;
    res.write(`data: ${JSON.stringify({ type: 'workflow-loaded', ...event })}\n\n`);
  };

  workflowStoreEvents.on('workflow-loaded', onWorkflowLoaded);

  req.on('close', () => {
    workflowStoreEvents.off('workflow-loaded', onWorkflowLoaded);
    const set = clientsByClientId.get(clientId);
    if (set) {
      set.delete(res);
      if (set.size === 0) clientsByClientId.delete(clientId);
    }
  });
});

/** GET /mcp/workflows - 内存工作流列表 */
router.get('/mcp/workflows', (_req: Request, res: Response): void => {
  res.json({ workflows: getWorkflows() });
});

/** DELETE /mcp/workflow-events - 清除指定的待处理工作流 */
router.delete('/mcp/workflow-events', async (req: Request, res: Response): Promise<void> => {
  const clientId = typeof req.query.clientId === 'string' ? req.query.clientId.trim() : undefined;
  if (!clientId) {
    res.status(400).json({ error: 'clientId query parameter is required' });
    return;
  }
  await clearPersistedWorkflow(clientId);
  res.json({ success: true });
});

/** GET/POST/DELETE /mcp - MCP Streamable HTTP 协议 */
router.all('/mcp', async (req: Request, res: Response): Promise<void> => {
  if (req.method === 'GET') {
    await handleMcpRequest(req, res);
    return;
  }
  if (req.method === 'POST') {
    await handleMcpRequest(req, res, req.body);
    return;
  }
  if (req.method === 'DELETE') {
    await handleMcpRequest(req, res);
    return;
  }
  res.status(405).json({ error: 'Method not allowed' });
});

export default router;
