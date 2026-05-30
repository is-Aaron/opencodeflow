/**
 * Logger - 使用 pino 实现
 *
 * 特性：
 * - 结构化 JSON 日志
 * - 日志轮转
 * - 敏感信息自动过滤
 * - 请求上下文支持
 * - 子日志器
 */

import fs from 'fs';
import path from 'path';

import pino, { multistream } from 'pino';

import { env } from '../config/env.js';

// =============================================================================
// 配置
// =============================================================================

const isDev = env.isDevelopment;
const logDir = path.join(process.cwd(), 'logs');

// 确保日志目录存在
try {
  fs.mkdirSync(logDir, { recursive: true });
} catch {
  // 目录已存在，忽略错误
}

// =============================================================================
// 敏感信息过滤
// =============================================================================

/**
 * 敏感字段名模式
 */
const SENSITIVE_FIELD_PATTERNS = [
  /password/i,
  /secret/i,
  /token/i,
  /apikey/i,
  /api_key/i,
  /authorization/i,
  /cookie/i,
  /credential/i,
  /private/i,
  /key$/i,
];

/**
 * 掩码字符串
 */
const MASK = '[REDACTED]';

/**
 * 检查字段名是否敏感
 */
function isSensitiveField(fieldName: string): boolean {
  return SENSITIVE_FIELD_PATTERNS.some((pattern) => pattern.test(fieldName));
}

/**
 * 递归过滤敏感信息
 */
function filterSensitiveData(obj: unknown, visited = new WeakSet()): unknown {
  if (obj === null || obj === undefined) {
    return obj;
  }

  if (typeof obj !== 'object') {
    return obj;
  }

  // 防止循环引用
  if (visited.has(obj as object)) {
    return '[Circular]';
  }
  visited.add(obj as object);

  if (Array.isArray(obj)) {
    return obj.map((item) => filterSensitiveData(item, visited));
  }

  const filtered: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (isSensitiveField(key)) {
      // 对敏感字段进行掩码处理
      if (typeof value === 'string' && value.length > 0) {
        filtered[key] = MASK;
      } else {
        filtered[key] = value;
      }
    } else if (typeof value === 'object' && value !== null) {
      filtered[key] = filterSensitiveData(value, visited);
    } else {
      filtered[key] = value;
    }
  }

  return filtered;
}

// =============================================================================
// 日志轮转
// =============================================================================

/**
 * 日志轮转配置
 */
interface LogRotationConfig {
  /** 最大文件大小（字节），默认 10MB */
  maxSize: number;
  /** 保留的日志文件数量 */
  maxFiles: number;
  /** 是否压缩旧日志 */
  compress: boolean;
}

const rotationConfig: LogRotationConfig = {
  maxSize: env.log.maxSize,
  maxFiles: env.log.maxFiles,
  compress: env.log.compress,
};

/**
 * 检查并执行日志轮转
 */
function checkLogRotation(logFilePath: string): void {
  try {
    const stats = fs.statSync(logFilePath);

    if (stats.size >= rotationConfig.maxSize) {
      rotateLog(logFilePath);
    }
  } catch {
    // 文件不存在，不需要轮转
  }
}

/**
 * 执行日志轮转
 */
function rotateLog(logFilePath: string): void {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const rotatedPath = `${logFilePath}.${timestamp}`;

  try {
    // 重命名当前日志文件
    fs.renameSync(logFilePath, rotatedPath);

    // 清理旧日志文件
    cleanupOldLogs(logFilePath);
  } catch (error) {
    console.error('Log rotation failed:', error);
  }
}

/**
 * 清理旧日志文件
 */
function cleanupOldLogs(baseLogPath: string): void {
  try {
    const dir = path.dirname(baseLogPath);
    const baseName = path.basename(baseLogPath);

    const logFiles = fs
      .readdirSync(dir)
      .filter((file) => file.startsWith(`${baseName}.`))
      .map((file) => ({
        name: file,
        path: path.join(dir, file),
        mtime: fs.statSync(path.join(dir, file)).mtime.getTime(),
      }))
      .sort((a, b) => b.mtime - a.mtime);

    // 删除超出数量限制的旧文件
    for (let i = rotationConfig.maxFiles; i < logFiles.length; i++) {
      const logFile = logFiles[i];
      if (logFile) {
        fs.unlinkSync(logFile.path);
      }
    }
  } catch {
    // 清理失败不影响主流程
  }
}

// =============================================================================
// Pino Logger 创建
// =============================================================================

// 创建日志文件路径
const logFilePath = path.join(logDir, 'app.log');

// 检查是否需要轮转
checkLogRotation(logFilePath);

/**
 * Create the pino logger instance.
 * - Development: uses pino-pretty transport for colorized console output.
 * - Production: uses multistream to write JSON logs to both stdout and file simultaneously
 *   with a single logger instance (eliminates double log-entry construction).
 */
const pinoLogger = isDev
  ? pino({
      level: env.log.level,
      base: { pid: process.pid, hostname: undefined },
      timestamp: pino.stdTimeFunctions.isoTime,
      transport: {
        target: 'pino-pretty',
        options: {
          colorize: true,
          translateTime: 'SYS:yyyy-mm-dd HH:MM:ss.l',
          ignore: 'pid,hostname',
          singleLine: false,
        },
      },
      serializers: {
        err: pino.stdSerializers.err,
        req: (req) => ({
          method: req.method,
          url: req.url,
          headers: filterSensitiveData(req.headers),
        }),
        res: (res) => ({ statusCode: res.statusCode }),
      },
    })
  : pino(
      {
        level: env.log.level,
        base: { pid: process.pid, hostname: undefined },
        timestamp: pino.stdTimeFunctions.isoTime,
        formatters: {
          level: (label: string) => ({ level: label.toUpperCase() }),
          log: (obj: Record<string, unknown>) =>
            filterSensitiveData(obj) as Record<string, unknown>,
        },
        serializers: {
          err: pino.stdSerializers.err,
          req: (req) => ({
            method: req.method,
            url: req.url,
            headers: filterSensitiveData(req.headers),
          }),
          res: (res) => ({ statusCode: res.statusCode }),
        },
      },
      multistream([
        { stream: process.stdout },
        { stream: fs.createWriteStream(logFilePath, { flags: 'a' }) },
      ])
    );

// =============================================================================
// 日志数据类型
// =============================================================================

type LogData = Record<string, unknown>;

interface LogContext {
  requestId?: string;
  userId?: string;
  sessionId?: string;
  [key: string]: unknown;
}

// =============================================================================
// Logger API
// =============================================================================

/**
 * 创建带上下文的日志条目
 */
function createLogEntry(
  category: string,
  data?: LogData,
  context?: LogContext
): Record<string, unknown> {
  const entry: Record<string, unknown> = {
    category,
    ...context,
  };

  if (data) {
    // 在开发环境跳过敏感数据过滤（便于调试）
    Object.assign(entry, isDev ? data : filterSensitiveData(data));
  }

  return entry;
}

/**
 * 日志 API
 */
const loggerApi = {
  /**
   * 信息日志
   */
  info: (category: string, message: string, data?: LogData, context?: LogContext) => {
    pinoLogger.info(createLogEntry(category, data, context), message);
  },

  /**
   * 错误日志
   */
  error: (
    category: string,
    message: string,
    error?: Error | unknown,
    data?: LogData,
    context?: LogContext
  ) => {
    const errorInfo: Record<string, unknown> = {};

    if (error instanceof Error) {
      errorInfo.error = error.message;
      errorInfo.errorName = error.name;
      errorInfo.errorStack = error.stack;
    } else if (error !== undefined) {
      errorInfo.error = String(error);
    }

    pinoLogger.error(createLogEntry(category, { ...errorInfo, ...data }, context), message);
  },

  /**
   * 警告日志
   */
  warn: (category: string, message: string, data?: LogData, context?: LogContext) => {
    pinoLogger.warn(createLogEntry(category, data, context), message);
  },

  /**
   * 调试日志
   */
  debug: (category: string, message: string, data?: LogData, context?: LogContext) => {
    pinoLogger.debug(createLogEntry(category, data, context), message);
  },

  /**
   * 创建子日志器
   * In production, the child logger writes to both stdout and file via multistream.
   */
  child: (bindings: LogContext) => {
    const childLogger = pinoLogger.child(bindings);

    return {
      info: (category: string, message: string, data?: LogData) => {
        childLogger.info({ category, ...data }, message);
      },
      error: (category: string, message: string, error?: Error | unknown, data?: LogData) => {
        const errorMessage = error instanceof Error ? error.message : String(error);
        childLogger.error({ category, error: errorMessage, ...data }, message);
      },
      warn: (category: string, message: string, data?: LogData) => {
        childLogger.warn({ category, ...data }, message);
      },
      debug: (category: string, message: string, data?: LogData) => {
        childLogger.debug({ category, ...data }, message);
      },
    };
  },

  /**
   * 获取日志目录
   */
  getLogDir: () => logDir,

  /**
   * 获取日志文件路径
   */
  getLogFilePath: () => logFilePath,

  /**
   * 手动触发日志轮转
   */
  rotate: () => {
    rotateLog(logFilePath);
  },

  /**
   * 获取日志配置
   */
  getConfig: () => ({
    level: env.log.level,
    logDir,
    logFilePath,
    rotation: rotationConfig,
    isDev,
  }),
};

export default loggerApi;

// 导出类型
export type { LogData, LogContext };
