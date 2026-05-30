/**
 * 环境变量统一配置
 *
 * 集中解析、校验、导出所有 env，供后端模块使用。
 * 需在应用入口最早加载 dotenv，此处读取前需确保已加载。
 */

import path from 'path';

import dotenv from 'dotenv';

// 确保在读取 process.env 前已加载 .env
dotenv.config();

/** 解析正整数，失败时返回默认值 */
function parseIntEnv(key: string, def: number): number {
  const val = process.env[key];
  if (val == null || val === '') return def;
  const n = parseInt(val, 10);
  return Number.isNaN(n) ? def : Math.max(1, n);
}

/** 解析毫秒数（支持大数值） */
function parseIntMsEnv(key: string, def: number): number {
  const val = process.env[key];
  if (val == null || val === '') return def;
  const n = parseInt(val, 10);
  return Number.isNaN(n) ? def : Math.max(0, n);
}

/** 后端环境配置 */
export const env = {
  /** 运行环境 */
  nodeEnv: process.env.NODE_ENV || 'development',
  isDevelopment: process.env.NODE_ENV !== 'production',

  /** 服务端口 */
  port: parseInt(process.env.PORT || '8934', 10),

  /** CORS 允许来源，逗号分隔 */
  corsOrigins: process.env.CORS_ORIGINS?.split(',')
    .map((s) => s.trim())
    .filter(Boolean) || ['http://localhost:8173'],

  /** 优雅关机超时(ms) */
  shutdownTimeout: parseIntMsEnv('SHUTDOWN_TIMEOUT', 30000),

  /** MySQL */
  db: {
    host: process.env.DB_HOST ?? 'localhost',
    port: parseInt(process.env.DB_PORT ?? '3306', 10),
    user: process.env.DB_USER ?? 'opencodeflow',
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME ?? 'opencodeflow',
  },

  /** 执行状态 - 超时与清理 */
  execution: {
    maxAgeMinutes: parseIntEnv('EXECUTION_MAX_AGE_MINUTES', 30),
    cleanupIntervalSeconds: parseIntEnv('EXECUTION_CLEANUP_INTERVAL_SECONDS', 60),
    manualMaxAgeMinutes: parseIntEnv('EXECUTION_MANUAL_MAX_AGE_MINUTES', 120),
  },

  /** 速率限制 - API 请求频率 */
  rateLimit: {
    maxRequests: parseIntEnv('RATE_LIMIT_MAX_REQUESTS', 500),
    windowMs: parseIntMsEnv('RATE_LIMIT_WINDOW_MS', 15 * 60 * 1000),
  },

  /** 日志 */
  log: {
    level: process.env.LOG_LEVEL || (process.env.NODE_ENV !== 'production' ? 'debug' : 'info'),
    maxSize: parseIntMsEnv('LOG_MAX_SIZE', 10 * 1024 * 1024),
    maxFiles: parseIntEnv('LOG_MAX_FILES', 5),
    compress: process.env.LOG_COMPRESS === 'true',
  },

  /** 工作流目录根，路径为 workflows/{id}（含 containers 子目录） */
  workflowWorkspacesBase:
    process.env.WORKFLOW_WORKSPACES_BASE || path.join(process.cwd(), 'resources'),

  /** 工作流执行器 Docker 镜像名（用于 docker run） */
  executorImage: process.env.EXECUTOR_IMAGE || 'opencodeflow-executor',

  /** Raccoon Docker image（需支持 OpenCode skills.paths 以发现共享 Skill） */
  robotImage: process.env.ROBOT_IMAGE || 'opencodeflow-robot',

  /** 宿主机 resources 目录（compose 用于挂载；若为绝对路径则 Executor 也直接使用，否则从 backend inspect 获取） */
  workflowResourcesDir: process.env.WORKFLOW_RESOURCES_DIR || '',

  /** backend 容器名（用于从该容器 inspect 获取 /app/resources 的宿主机路径） */
  executorVolumesFrom: process.env.EXECUTOR_VOLUMES_FROM_CONTAINER || 'opencodeflow-backend',

  /** 常驻 executor 容器名（固定名称便于 backend 重启后复用，避免累积） */
  executorContainerName: process.env.EXECUTOR_CONTAINER_NAME || 'opencodeflow-executor',

  /** Robot 容器加入的 Docker 网络（用于访问 backend，默认 opencodeflow-net） */
  robotNetwork: process.env.OPENCODEFLOW_NETWORK || 'opencodeflow-net',

  /** OpenCode 配置种子路径（复制到工作空间根供 opencode run 读取） */
  opencodeConfigSeedPath:
    process.env.OPENCODE_CONFIG_SEED_PATH || '/app/seed-opencode/opencode-config.json',

  /** OpenCode skills.paths：Executor 容器内 Skill 目录，供 OpenCode 原生发现。逗号分隔，默认 /app/resources/skills */
  opencodeSkillsPaths: (process.env.OPENCODE_SKILLS_PATHS || '/app/resources/skills')
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean),
} as const;
