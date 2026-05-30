/**
 * 执行 OpenCode CLI 命令 Controller
 *
 * 使用 Docker executor 容器执行，与工作流执行一致。
 * 支持通过 executorImageId 指定执行器镜像，未指定时使用系统默认。
 */

import { toOpenCodeModel } from '@workspace/opencode-cli-sdk';
import { OPENCODE_CLI_TIMEOUT, generateId } from '@workspace/shared';
import { DEFAULT_WORKSPACE_ID } from '@workspace/shared/workflow';

import { resolveExecutorImageRef } from '../../executorImages/index.js';
import { setActiveWorkflow } from '../../mcp/activeContextStore.js';
import { getWorkspaceHostPath } from '../../utils/executionContainerPaths.js';
import logger from '../../utils/logger.js';
import { prepareMcpForNode } from '../../utils/mcpMerge.js';
import {
  isOnlySqliteMigrationStderr,
  filterSqliteMigrationFromStderr,
} from '../../utils/opencodeStderr.js';
import { sendSuccess, sendError, sendServiceUnavailableError } from '../../utils/response.js';
import { recordSession } from '../../utils/sessionHistory.js';
import {
  getOrCreateExecutorContainer,
  executeInExecutorContainer,
  DEFAULT_EXECUTION_CONTAINER_ID,
} from '../../workflow/index.js';

import type { ExecuteRequest } from '../../types/requests.js';
import type { ExecuteResponse } from '../../types/responses.js';
import type { Request, Response, NextFunction } from 'express';

/** 使用 backend .env 中的 MINIMAX_API_KEY */
function getBackendApiKey(): string | null {
  return process.env.MINIMAX_API_KEY ?? null;
}

/** CLI 选项（用于 executeInExecutorContainer，与 DockerAgentOptions 对齐） */
interface ExecuteCliOptions {
  apiKey: string;
  cwd: string;
  /** 始终为 true，强制修改文件 */
  force: true;
  model?: string;
  timeout?: number;
  sessionId?: string;
  mode?: 'plan' | 'ask';
  sandbox?: 'enabled' | 'disabled';
  approveMcps?: boolean;
  workspace?: string;
  headers?: string[];
}

/**
 * 活跃执行上下文（用于 contextId 与取消请求，Docker 模式下取消无法终止容器内进程）
 */
const activeContexts = new Map<string, { timer: ReturnType<typeof setTimeout> }>();

/**
 * 创建并注册执行上下文
 */
function registerContext(): string {
  const contextId = generateId('ctx');
  const timer = setTimeout(() => activeContexts.delete(contextId), OPENCODE_CLI_TIMEOUT.DEFAULT_MS);
  activeContexts.set(contextId, { timer });
  return contextId;
}

/**
 * 从映射中移除上下文并清理 timer
 */
function removeContext(contextId: string): void {
  const entry = activeContexts.get(contextId);
  if (entry) {
    clearTimeout(entry.timer);
    activeContexts.delete(contextId);
  }
}

/**
 * 取消执行（Docker 模式下仅清理 contextId，无法终止容器内进程）
 */
export function cancelExecution(contextId: string): boolean {
  if (activeContexts.has(contextId)) {
    removeContext(contextId);
    logger.info('OpenCode CLI', 'Execution context cancelled', { contextId });
    return true;
  }
  return false;
}

/**
 * 方案 D：处理 execute metadata，存储活跃工作流快照
 * 仅在 Robot（system:robot）执行时存储，避免其他 execute 来源覆盖
 */
function storeExecuteMetadata(body: ExecuteRequest): void {
  if (body.executorImageId !== 'system:robot') return;
  const meta = body.metadata;
  const clientId = typeof meta?.clientId === 'string' ? meta.clientId.trim() : '';
  if (!clientId || !meta) return;
  const snapshot = meta.activeWorkflow ?? null;
  if (
    snapshot &&
    typeof snapshot.id === 'string' &&
    typeof snapshot.name === 'string' &&
    snapshot.workflow &&
    typeof snapshot.workflow === 'object'
  ) {
    setActiveWorkflow(clientId, {
      id: snapshot.id,
      name: snapshot.name,
      workflow: snapshot.workflow as import('@workspace/shared/workflow').Workflow,
    });
  } else {
    setActiveWorkflow(clientId, null);
  }
}

/**
 * 构建 CLI 选项（从请求体和 API Key）
 */
function buildCliOptions(apiKey: string, body: ExecuteRequest): ExecuteCliOptions {
  /** 空或纯空格 cwd 视为未提供，回退 process.cwd() */
  const cwd = typeof body.cwd === 'string' && body.cwd.trim() ? body.cwd.trim() : process.cwd();
  return {
    apiKey,
    force: true,
    model: toOpenCodeModel(body.model),
    cwd,
    timeout: body.timeout ?? OPENCODE_CLI_TIMEOUT.DEFAULT_MS,
    sessionId: body.sessionId || undefined,
    // 新选项
    mode: body.mode,
    workspace: body.workspace,
    headers: body.headers,
    sandbox: body.sandbox,
    approveMcps: true, // 非交互模式默认自动批准 MCP
  };
}

/** Robot 专用：opencodeflow-backend MCP 配置（OpenCode 格式） */
const RACCOON_MCP_EXTRA_SERVERS: Record<string, unknown> = {
  'opencodeflow-backend': {
    type: 'remote',
    url: 'http://opencodeflow-backend:8934/api/mcp',
    enabled: true,
  },
};

/**
 * 为 execute 准备 .opencode/opencode.json（含 skills.paths、MCP）。
 * Robot 时额外加入 opencodeflow-backend MCP（load_workflow、list_skills 等）。
 */
async function prepareExecuteMcp(body: ExecuteRequest): Promise<void> {
  const workflowId =
    typeof body.workflowId === 'string' && body.workflowId.trim()
      ? body.workflowId.trim()
      : 'default';
  const containerId =
    typeof body.executionContainerId === 'string' && body.executionContainerId.trim()
      ? body.executionContainerId.trim()
      : DEFAULT_EXECUTION_CONTAINER_ID;
  // 从 cwd 解析 workspaceId，确保写入路径与执行路径一致（如 cwd=/workspaces/xyz 则写入 workspaces/xyz）
  const workspaceIdFromCwd = body.cwd?.match(/^\/workspaces\/([^/]+)/)?.[1];
  const workspaceId = workspaceIdFromCwd?.trim() || DEFAULT_WORKSPACE_ID;
  const workspaceHostPath = getWorkspaceHostPath(workflowId, containerId, workspaceId);
  const isRobot = body.executorImageId === 'system:robot';
  const extraServers = isRobot ? RACCOON_MCP_EXTRA_SERVERS : undefined;
  const mcpPluginIds = body.mcpPluginIds?.filter((id) => typeof id === 'string' && id.trim()) ?? [];
  const mcpPluginVars = body.mcpPluginVars;
  await prepareMcpForNode(
    workspaceHostPath,
    mcpPluginIds,
    mcpPluginVars,
    extraServers,
    false,
    true
  );
  logger.debug('OpenCode CLI', 'Prepared .opencode/opencode.json', { workspaceHostPath });
}

/**
 * 处理执行错误，返回适当的 HTTP 响应
 */
function handleExecutionError(error: unknown, res: Response, _next: NextFunction): void {
  const msg = error instanceof Error ? error.message : String(error);
  if (msg.includes('timed out') || msg.includes('timeout')) {
    sendError(res, 'Request timeout', 504, { details: msg });
    return;
  }
  if (msg.includes('Docker is required') || msg.includes('no such container')) {
    sendServiceUnavailableError(res, 'Executor not available', msg);
    return;
  }
  sendError(res, msg, 500, { details: msg });
}

/**
 * 执行 CLI 命令（非流式，底层 OpenCode）
 */
export async function executeCommand(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  let contextId: string | undefined;
  let execStartTime = 0;
  try {
    const apiKey = getBackendApiKey();
    if (!apiKey) {
      sendError(res, 'MINIMAX_API_KEY not configured in backend .env', 401);
      return;
    }
    const body = req.body as ExecuteRequest;
    const { prompt } = body;

    storeExecuteMetadata(body);
    const options = buildCliOptions(apiKey, body);
    contextId = registerContext();

    logger.info('OpenCode CLI', 'Executing command', {
      contextId,
      prompt: prompt.substring(0, 100) + (prompt.length > 100 ? '...' : ''),
      cwd: options.cwd,
      model: options.model,
      mode: options.mode,
      sessionId: options.sessionId ? `${options.sessionId.substring(0, 8)}...` : undefined,
    });

    const imageRef = await resolveExecutorImageRef(body.executorImageId);
    const workflowId =
      typeof body.workflowId === 'string' && body.workflowId.trim()
        ? body.workflowId.trim()
        : undefined;
    const executionContainerId =
      typeof body.executionContainerId === 'string' && body.executionContainerId.trim()
        ? body.executionContainerId.trim()
        : undefined;
    const { container, defaultWorkspacePath } = await getOrCreateExecutorContainer(
      imageRef,
      workflowId,
      { executionContainerId }
    );
    await prepareExecuteMcp(body);
    // 未显式传入 cwd 时使用容器工作区路径，确保 .opencode/opencode.json 被正确读取（含 MiniMax provider）
    const effectiveCwd =
      typeof body.cwd === 'string' && body.cwd.trim() ? body.cwd.trim() : defaultWorkspacePath;

    execStartTime = Date.now();
    const result = await executeInExecutorContainer(container, prompt, {
      apiKey,
      cwd: effectiveCwd,
      model: options.model,
      timeout: options.timeout,
      force: options.force,
      sessionId: options.sessionId,
      mode: options.mode,
      sandbox: options.sandbox,
      approveMcps: options.approveMcps,
      workspace: options.workspace,
      headers: options.headers,
    });

    removeContext(contextId);

    const totalDurationMs = Date.now() - execStartTime;
    logger.info('OpenCode CLI', 'Command execution timing', {
      contextId,
      totalDurationMs,
      success: result.success,
      stdoutLength: result.stdout?.length ?? 0,
    });

    if (result.success) {
      logger.info('OpenCode CLI', 'Command executed successfully', {
        exitCode: result.exitCode,
        sessionId: result.sessionId ? `${result.sessionId.substring(0, 8)}...` : undefined,
      });

      // 记录会话历史（异步，不等待）
      if (result.sessionId) {
        recordSession(result.sessionId, prompt, options.model).catch((err) => {
          logger.error('Session History', 'Failed to record session', err);
        });
      }

      const sanitizedStderr = filterSqliteMigrationFromStderr(result.stderr);
      const responseData: ExecuteResponse = {
        success: true,
        stdout: result.stdout,
        stderr: sanitizedStderr,
        exitCode: result.exitCode,
        modifiedFiles: undefined,
        sessionId: result.sessionId,
        contextId,
      };

      sendSuccess(res, responseData);
    } else {
      const errorStderr = filterSqliteMigrationFromStderr(result.stderr || '');
      sendError(res, errorStderr || 'Command execution failed', 500, undefined);
    }
  } catch (error: unknown) {
    if (contextId) removeContext(contextId);
    const elapsedMs = execStartTime > 0 ? Date.now() - execStartTime : 0;
    logger.info('OpenCode CLI', 'Command execution failed (timing)', {
      contextId,
      totalDurationMs: elapsedMs,
      error: error instanceof Error ? error.message : String(error),
    });
    logger.error('OpenCode CLI', 'Execution error', error as Error);
    handleExecutionError(error, res, next);
  }
}

/**
 * 执行 CLI 命令（流式输出，底层 OpenCode）
 */
export async function executeCommandStream(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  let contextId: string | undefined;
  try {
    const apiKey = getBackendApiKey();
    if (!apiKey) {
      sendError(res, 'MINIMAX_API_KEY not configured in backend .env', 401);
      return;
    }
    const body = req.body as ExecuteRequest;
    const { prompt } = body;

    storeExecuteMetadata(body);
    const options = buildCliOptions(apiKey, body);
    contextId = registerContext();

    logger.info('OpenCode CLI', 'Using streaming mode', { contextId });

    // 设置响应头为流式输出
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Transfer-Encoding', 'chunked');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Context-Id', contextId); // 发送上下文ID用于取消
    // 禁用 compression 中间件（兜底标记，主要依靠 URL 级别的 filter 跳过）
    res.setHeader('X-No-Compression', '1');
    // 告知 nginx 禁用代理缓冲和输出过滤（包括 gzip）
    res.setHeader('X-Accel-Buffering', 'no');

    // 禁用 TCP Nagle 算法，确保小 chunk 立即发送而非等待凑满一个 TCP 包
    if (res.socket) {
      res.socket.setNoDelay(true);
    }

    // 立即发送响应头，使前端的 fetch() 尽快 resolve
    // 这会触发 compression 中间件的 filter，由于 URL 匹配，filter 返回 false，
    // compression 不会包装 res.write，后续写入直接到 socket
    res.flushHeaders();

    // 发送数据并强制刷新（兼容 compression 可能仍然包装的场景）
    const flushWrite = (data: string) => {
      res.write(data);
      // 如果 compression 中间件仍然包装了 res，调用 flush 强制刷出压缩缓冲
      const resWithFlush = res as Response & { flush?: () => void };
      if (typeof resWithFlush.flush === 'function') {
        resWithFlush.flush();
      }
    };

    // 发送开始日志
    const sendLog = (
      level: 'info' | 'warn' | 'error',
      message: string,
      data?: Record<string, unknown>
    ) => {
      const logData = {
        type: 'log',
        level,
        message,
        timestamp: new Date().toISOString(),
        contextId,
        ...data,
      };
      flushWrite(`\n[LOG] ${JSON.stringify(logData)}\n`);
    };

    // 发送开始执行日志
    sendLog('info', '开始执行 OpenCode CLI 命令', {
      prompt: prompt.substring(0, 100) + (prompt.length > 100 ? '...' : ''),
      cwd: options.cwd,
      model: options.model,
      mode: options.mode,
      sessionId: options.sessionId ? `${options.sessionId.substring(0, 8)}...` : undefined,
    });

    // 处理客户端断开连接：在 Node.js 16+ 中，req.on('close') 在读取完 body 后即触发，不能用于检测客户端断开。
    // 应监听 res.on('close') 并检查 res.writableEnded，以判断是否为异常断开。
    res.on('close', () => {
      if (contextId && activeContexts.has(contextId) && !res.writableEnded) {
        logger.info('OpenCode CLI', 'Client disconnected, cancelling execution', { contextId });
        cancelExecution(contextId);
      }
    });

    let execStartTime = 0;
    let totalOutputLength = 0;
    let chunkCount = 0;
    try {
      const imageRef = await resolveExecutorImageRef(body.executorImageId);
      const workflowId =
        typeof body.workflowId === 'string' && body.workflowId.trim()
          ? body.workflowId.trim()
          : undefined;
      const executionContainerId =
        typeof body.executionContainerId === 'string' && body.executionContainerId.trim()
          ? body.executionContainerId.trim()
          : undefined;
      const { container, defaultWorkspacePath } = await getOrCreateExecutorContainer(
        imageRef,
        workflowId,
        { executionContainerId }
      );
      await prepareExecuteMcp(body);
      // 未显式传入 cwd 时使用容器工作区路径，确保 .opencode/opencode.json 被正确读取（含 MiniMax provider）
      const effectiveCwd =
        typeof body.cwd === 'string' && body.cwd.trim() ? body.cwd.trim() : defaultWorkspacePath;

      // 耗时统计：用于排查「长时间无数据更新」问题
      execStartTime = Date.now();
      let lastChunkAt = execStartTime;
      let firstChunkDelayMs: number | null = null;
      let maxGapMs = 0;
      const GAP_WARN_THRESHOLD_MS = 5000; // 超过 5 秒无数据时记录警告

      const streamResult = await executeInExecutorContainer(
        container,
        prompt,
        {
          apiKey,
          cwd: effectiveCwd,
          model: options.model,
          timeout: options.timeout,
          force: options.force,
          sessionId: options.sessionId,
          mode: options.mode,
          sandbox: options.sandbox,
          approveMcps: options.approveMcps,
          workspace: options.workspace,
          headers: options.headers,
        },
        (chunk: string) => {
          const now = Date.now();
          const gapMs = now - lastChunkAt;
          if (gapMs > maxGapMs) maxGapMs = gapMs;
          if (firstChunkDelayMs === null) firstChunkDelayMs = gapMs;
          lastChunkAt = now;

          if (gapMs >= GAP_WARN_THRESHOLD_MS) {
            logger.warn(
              'OpenCode CLI',
              'Stream stall: long gap before chunk (possible slow model/MCP)',
              {
                contextId,
                gapMs,
                chunkIndex: chunkCount + 1,
                firstChunk: firstChunkDelayMs === gapMs,
              }
            );
          }

          flushWrite(chunk);
          totalOutputLength += chunk.length;
          chunkCount++;
          if (chunkCount % 10 === 0 || totalOutputLength % 1000 < chunk.length) {
            const preview = chunk.length > 100 ? `${chunk.substring(0, 100)}...` : chunk;
            logger.info('OpenCode CLI', 'Streaming output chunk', {
              chunkSize: chunk.length,
              totalLength: totalOutputLength,
              chunkCount,
              preview: preview.replace(/\n/g, '\\n'),
            });
          }
        }
      );

      const totalDurationMs = Date.now() - execStartTime;
      logger.info('OpenCode CLI', 'Stream execution timing', {
        contextId,
        totalDurationMs,
        firstChunkDelayMs: firstChunkDelayMs ?? null,
        maxGapMs: maxGapMs || null,
        chunkCount,
        totalLength: totalOutputLength,
        success: streamResult.success,
      });
      if (chunkCount === 0 && totalDurationMs >= 10000) {
        logger.warn(
          'OpenCode CLI',
          'No data received for extended period (possible hang/slow model)',
          {
            contextId,
            totalDurationMs,
            model: options.model,
            cwd: effectiveCwd,
          }
        );
      }

      // 清理上下文
      removeContext(contextId);

      if (!streamResult.success) {
        // CLI 执行失败：将错误信息追加到流末尾（屏蔽迁移信息）
        const sanitizedStderr = filterSqliteMigrationFromStderr(streamResult.stderr || '');
        const errorDetail = sanitizedStderr || 'Process exited with non-zero code';
        flushWrite(`\n\n[Error] ${errorDetail}`);

        sendLog('error', '流式执行失败', {
          totalChunks: chunkCount,
          totalLength: totalOutputLength,
          stderr: sanitizedStderr,
        });

        res.end();
        logger.error('OpenCode CLI', 'Streaming completed with error', undefined, {
          stderr: streamResult.stderr,
          exitCode: streamResult.exitCode,
          totalChunks: chunkCount,
          totalLength: totalOutputLength,
        });
      } else {
        // 在流的末尾发送 session ID（如果有）
        if (streamResult.sessionId) {
          flushWrite(`\n\n[Session ID: ${streamResult.sessionId}]`);
          // 记录会话历史（异步，不等待）
          recordSession(streamResult.sessionId, prompt, options.model).catch((err) => {
            logger.error('Session History', 'Failed to record session', err);
            sendLog('error', '记录会话历史失败', { error: err.message });
          });
        }

        // 成功但无输出时：屏蔽 SQLite 迁移信息，仅返回有用内容或友好提示
        if (totalOutputLength === 0) {
          const sanitizedStderr = filterSqliteMigrationFromStderr(streamResult.stderr || '');
          if (streamResult.stderr?.trim()) {
            if (streamResult.exitCode === 0 && isOnlySqliteMigrationStderr(streamResult.stderr)) {
              flushWrite(
                `\n\n[Info] OpenCode CLI 首次运行需迁移数据库，本次未产生回复。请稍候几秒后重试。`
              );
            } else if (sanitizedStderr) {
              flushWrite(`\n\n[No response; stderr from OpenCode CLI]\n${sanitizedStderr}`);
            }
          }
          logger.warn('OpenCode CLI', 'No stdout from OpenCode', {
            stderr: streamResult.stderr?.slice(0, 500),
            exitCode: streamResult.exitCode,
          });
        }

        // 发送完成日志
        sendLog('info', '流式输出传输完成', {
          totalChunks: chunkCount,
          totalLength: totalOutputLength,
        });

        // 流式输出完成
        res.end();
        logger.info('OpenCode CLI', 'Streaming completed successfully', {
          sessionId: streamResult.sessionId
            ? `${streamResult.sessionId.substring(0, 8)}...`
            : undefined,
          totalChunks: chunkCount,
          totalLength: totalOutputLength,
        });
      }
    } catch (error: unknown) {
      removeContext(contextId);
      const elapsedMs = execStartTime > 0 ? Date.now() - execStartTime : 0;
      logger.info('OpenCode CLI', 'Stream execution failed (timing)', {
        contextId,
        totalDurationMs: elapsedMs,
        chunkCount,
        totalLength: totalOutputLength,
        error: error instanceof Error ? error.message : String(error),
      });
      logger.error('OpenCode CLI', 'Streaming error', error as Error);

      if (!res.headersSent) {
        handleExecutionError(error, res, next);
      } else {
        const errorMessage = error instanceof Error ? error.message : String(error);
        if (errorMessage.includes('timed out') || errorMessage.includes('timeout')) {
          sendLog('error', '执行超时', {});
        } else {
          sendLog('error', '流式执行过程中发生错误', { error: errorMessage });
        }
        flushWrite(`\n\n[Error] ${errorMessage}`);
        res.end();
      }
    }
  } catch (error) {
    // 外层 try 中 setHeader/flushHeaders 等抛出时，contextId 已注册，需清理
    if (typeof contextId !== 'undefined') removeContext(contextId);
    next(error);
  }
}

/**
 * 取消执行请求处理器
 */
export function handleCancelExecution(req: Request, res: Response, next: NextFunction): void {
  try {
    // contextId is already validated by validateCancelRequest middleware
    const { contextId } = req.body as { contextId: string };

    const cancelled = cancelExecution(contextId);

    if (cancelled) {
      sendSuccess(res, { cancelled: true, contextId });
    } else {
      sendError(res, 'Context not found', 404, {
        details: 'Execution context not found or already completed',
      });
    }
  } catch (error) {
    next(error);
  }
}
