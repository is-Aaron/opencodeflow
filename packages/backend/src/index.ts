import { createServer } from 'http';

import compression from 'compression';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';

import { env } from './config/env.js';
import { closePool } from './db/index.js';
import { startExecutionCleanup, stopExecutionCleanup } from './executions/index.js';
import { errorHandler } from './middlewares/errorHandler.js';
import { apiRateLimiter } from './middlewares/rateLimiter.js';
import { sanitizeInput } from './middlewares/sanitizeInput.js';
import { requestIdMiddleware, securityHeadersMiddleware } from './middlewares/security.js';
import apiRouter from './routes/index.js';
import logger from './utils/logger.js';
import { validateSkillsAtStartup, logSkillsConfigAtStartup } from './utils/startupValidation.js';

import type { Application, Request, Response } from 'express';

// 记录服务器启动
logger.info('Server', 'Starting backend server...');

const app: Application = express();
const PORT = env.port;
const isDevelopment = env.isDevelopment;

// Create HTTP server
const server = createServer(app);

// =============================================================================
// Security Middleware
// =============================================================================

// Helmet - 设置安全相关的 HTTP 响应头
app.use(
  helmet({
    // 允许跨域脚本（开发环境需要）
    crossOriginEmbedderPolicy: false,
    // 内容安全策略
    contentSecurityPolicy: isDevelopment
      ? false
      : {
          directives: {
            defaultSrc: ["'self'"],
            styleSrc: ["'self'", "'unsafe-inline'"],
            scriptSrc: ["'self'"],
            imgSrc: ["'self'", 'data:', 'blob:'],
          },
        },
  })
);

// Rate Limiting - 防止 API 滥用
// Uses the custom sliding-window rate limiter from middlewares/rateLimiter.ts
// which supports per-API-key and per-IP limiting with configurable presets
app.use('/api', apiRateLimiter);

// Request ID - 为每个请求分配唯一 ID
app.use(requestIdMiddleware);

// Additional Security Headers
app.use(securityHeadersMiddleware);

// =============================================================================
// Standard Middleware
// =============================================================================

// CORS 配置 - 根据环境设置不同的策略
const corsOptions = {
  // 允许的来源
  origin: isDevelopment ? true : env.corsOrigins,
  // 允许的方法
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  // 允许的头部
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id'],
  // 暴露给客户端的响应头
  exposedHeaders: [
    'X-Request-Id',
    'X-Context-Id',
    'X-RateLimit-Limit',
    'X-RateLimit-Remaining',
    'X-RateLimit-Reset',
  ],
  // 允许携带凭证
  credentials: true,
  // 预检请求缓存时间（秒）
  maxAge: 86400, // 24 小时
};
app.use(cors(corsOptions));

// Gzip 压缩 - 减少传输大小
// 注意：流式端点（/api/opencode/execute）必须跳过压缩，否则 compression 中间件
// 会缓冲所有 res.write() 的 chunk，直到 res.end() 才一次性发送，
// 导致前端无法实时接收流式输出。
app.use(
  compression({
    level: 6, // 压缩级别 (1-9)，6 是默认值，平衡压缩率和速度
    threshold: 1024, // 仅压缩大于 1KB 的响应
    filter: (req, res) => {
      // 不压缩已经是压缩格式的响应（请求头标记）
      if (req.headers['x-no-compression']) {
        return false;
      }
      // 不压缩流式端点（支持流式输出，压缩会缓冲 chunk）
      const streamPaths = [
        '/api/opencode/execute',
        '/api/workflows/execute/stream',
        '/api/mcp',
        '/api/mcp/workflow-events',
      ];
      const pathMatch =
        streamPaths.some(
          (p) => req.originalUrl === p || req.originalUrl?.startsWith(p) || req.path === p
        ) || req.originalUrl?.includes('/sync/stream');
      if (pathMatch) return false;
      // 不压缩带有 X-No-Compression 响应头的响应（兜底检查）
      if (res.getHeader('X-No-Compression')) {
        return false;
      }
      // 使用默认过滤器
      return compression.filter(req, res);
    },
  })
);

app.use(express.json({ limit: '10mb' })); // Parse JSON bodies with size limit
app.use(express.urlencoded({ extended: true, limit: '10mb' })); // Parse URL-encoded bodies

// Input Sanitization - 清理请求体中的危险内容
app.use(sanitizeInput);

// Health check endpoint
app.get('/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// API routes
app.use('/api', apiRouter);

// Root endpoint - 提供 API 信息而不是 404
app.get('/', (_req: Request, res: Response) => {
  res.json({
    message: 'Backend API Server',
    version: '1.0.0',
    endpoints: {
      health: '/health',
      api: '/api/opencode',
    },
    note: 'This is a backend API server. Frontend is available at http://localhost:8173',
  });
});

// 404 handler for other routes
app.use((req: Request, res: Response) => {
  // 忽略 favicon 请求的 404 日志
  if (req.path === '/favicon.ico') {
    res.status(204).end();
    return;
  }

  res.status(404).json({
    error: 'Route not found',
    path: req.path,
    method: req.method,
  });
});

// Error handling middleware
app.use(errorHandler);

// =============================================================================
// Graceful Shutdown
// =============================================================================

/** Track if shutdown is in progress */
let isShuttingDown = false;

/** Shutdown timeout (ms) - force exit after this time */
const SHUTDOWN_TIMEOUT = env.shutdownTimeout;

/**
 * Graceful shutdown handler
 * Closes server and cleans up resources before exiting
 */
async function gracefulShutdown(signal: string): Promise<void> {
  if (isShuttingDown) {
    logger.warn('Server', 'Shutdown already in progress, ignoring signal', { signal });
    return;
  }

  isShuttingDown = true;

  logger.info('Server', `Received ${signal}, starting graceful shutdown...`, { signal });

  // Set a timeout to force exit if graceful shutdown takes too long
  const forceExitTimeout = setTimeout(() => {
    logger.error('Server', 'Graceful shutdown timed out, forcing exit');
    process.exit(1);
  }, SHUTDOWN_TIMEOUT);

  try {
    // Stop accepting new connections
    await new Promise<void>((resolve, reject) => {
      server.close((err) => {
        if (err) {
          logger.error('Server', 'Error closing HTTP server', err);
          reject(err);
        } else {
          logger.info('Server', 'HTTP server closed successfully');
          resolve();
        }
      });
    });

    // Stop execution cleanup
    stopExecutionCleanup();

    // Close MySQL connection pool if used
    await closePool();

    // Clear the force exit timeout
    clearTimeout(forceExitTimeout);

    logger.info('Server', 'Graceful shutdown completed');

    process.exit(0);
  } catch (error) {
    logger.error('Server', 'Error during graceful shutdown', error);
    clearTimeout(forceExitTimeout);
    process.exit(1);
  }
}

// Register signal handlers for graceful shutdown
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

// Handle uncaught exceptions
process.on('uncaughtException', (error: Error) => {
  logger.error('Server', 'Uncaught exception', error);
  // Attempt graceful shutdown
  gracefulShutdown('uncaughtException').catch(() => process.exit(1));
});

// Handle unhandled promise rejections
process.on('unhandledRejection', (reason: unknown, promise: Promise<unknown>) => {
  logger.error('Server', 'Unhandled promise rejection', reason as Error, {
    promise: String(promise),
  });
  // Don't exit on unhandled rejection, but log it
});

// =============================================================================
// Start Server
// =============================================================================

server.listen(PORT, async () => {
  const message = `Server is running on http://localhost:${PORT}`;
  logger.info('Server', message);

  try {
    const { maxAgeMinutes, cleanupIntervalSeconds } = env.execution;
    startExecutionCleanup({
      maxAgeMs: Math.max(1, maxAgeMinutes) * 60 * 1000,
      intervalMs: Math.max(10, cleanupIntervalSeconds) * 1000,
    });
  } catch (err) {
    logger.warn('Server', 'Execution cleanup failed to start (non-fatal)', {
      error: (err as Error).message,
    });
  }

  validateSkillsAtStartup();
  logSkillsConfigAtStartup();

  logger.info('Server', 'Environment', {
    env: env.nodeEnv,
    logDir: logger.getLogDir(),
    shutdownTimeout: SHUTDOWN_TIMEOUT,
  });

  logger.info('Server', message, {
    port: PORT,
    environment: env.nodeEnv,
    logDir: logger.getLogDir(),
    shutdownTimeout: SHUTDOWN_TIMEOUT,
  });
});

// Export for testing
export { app, server, gracefulShutdown };
export default app;
