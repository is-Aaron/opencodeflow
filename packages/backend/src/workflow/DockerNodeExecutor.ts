/**
 * 工作流执行器 - Docker 容器模式
 *
 * 设计 B：工作流 → 多个执行容器 → 每容器多个工作空间
 * 目录结构：workflows/{workflowId}/containers/{containerId}/workspaces/{workspaceId}/
 * 挂载：workspaces→/workspaces；OpenCode 配置在 .opencode/opencode.json
 */

import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { PassThrough, type Readable } from 'stream';

import { PromptBuilder, toOpenCodeModel } from '@workspace/opencode-cli-sdk';
import { OPENCODE_CLI_TIMEOUT } from '@workspace/shared';
import { DEFAULT_WORKSPACE_ID } from '@workspace/shared/workflow';
import Docker from 'dockerode';

import { env } from '../config/env.js';
import { resolveExecutorImageRef } from '../executorImages/index.js';
import { getWorkspaceContainerPath } from '../utils/executionContainerPaths.js';
import logger from '../utils/logger.js';
import { prepareMcpForNode } from '../utils/mcpMerge.js';
import { filterSqliteMigrationFromStderr } from '../utils/opencodeStderr.js';

import type { NodeExecutor } from './types.js';
import type {
  OpenCodeCliNode,
  NodeExecutionResult,
  ExecutionContext,
  Workflow,
} from '@workspace/shared/workflow';

/** 执行器选项（流式回调、默认工作空间、Pause/Cancel 控制） */
export interface DockerStreamingOptions {
  onStreamChunk?: (nodeId: string, chunk: string) => void;
  /** 执行器容器的工作流 ID */
  workflowIdForExecutor?: string;
  /** 执行容器 ID，未传时使用 default */
  executionContainerId?: string;
  /** 工作空间 ID，未传时使用 workdir */
  workspaceId?: string;
  /** 获取是否已取消（用于轮询并终止容器内 opencode 进程） */
  getCancelled?: () => boolean;
  /** 获取是否已暂停（用于轮询并终止容器内 opencode 进程） */
  getPaused?: () => boolean;
}

/** Docker CLI 选项 */
interface DockerAgentOptions {
  apiKey: string;
  cwd: string;
  model?: string;
  timeout?: number;
  force?: boolean;
  sessionId?: string;
  mode?: 'plan' | 'ask';
  sandbox?: 'enabled' | 'disabled';
  approveMcps?: boolean;
  workspace?: string;
  headers?: string[];
}

function buildPrompt(config: OpenCodeCliNode['config']): string {
  const builder = new PromptBuilder();
  builder.setInstruction(config.prompt || '');

  if (config.customFields?.length) {
    builder.addCustomFields(config.customFields);
  }

  if (config.fileReferences?.length) {
    builder.addFiles(config.fileReferences);
  }

  if (config.skillReferences?.length) {
    builder.addSkills(config.skillReferences);
  }

  return builder.build();
}

/**
 * 解析工作流节点的执行目录（供 docker exec WorkingDir 使用，为容器内路径）
 * 节点执行路径仅来自配置：node.config.workingDirectory 有值则用；否则用工作空间根目录。
 * 相对路径以工作空间根为基准解析；绝对路径直接使用。
 */
function resolveWorkspacePath(
  node: OpenCodeCliNode,
  _workflow: Workflow,
  options?: { defaultWorkspacePath?: string }
): string {
  const baseWd = (options?.defaultWorkspacePath || `/workspaces/${DEFAULT_WORKSPACE_ID}`).replace(
    /\/+$/,
    ''
  );

  const raw = node.config.workingDirectory?.trim();
  if (!raw) return baseWd;

  let resolved: string;
  if (path.isAbsolute(raw)) {
    resolved = path.normalize(raw);
  } else {
    resolved = path.normalize(path.join(baseWd, raw));
    // 相对路径解析后不得越出工作空间根，防止 path traversal（容器路径统一用 /）
    if (resolved !== baseWd && !resolved.startsWith(`${baseWd}/`)) {
      throw new Error(
        `Node ${node.id} workingDirectory "${raw}" resolves outside workspace (${baseWd})`
      );
    }
  }
  return resolved;
}

function ensureDirExists(dirPath: string): void {
  try {
    fs.mkdirSync(dirPath, { recursive: true });
  } catch (err) {
    logger.warn(
      'DockerNodeExecutor',
      `Failed to create directory ${dirPath}, might be a container-only path`,
      { error: (err as Error).message }
    );
  }
}

/** 解析 OpenCode 配置种子路径 */
function resolveOpenCodeConfigSeedPath(): string | null {
  const candidates = [
    env.opencodeConfigSeedPath,
    path.join(process.cwd(), 'docker', 'opencode-config.json'),
    path.join(process.cwd(), '..', 'docker', 'opencode-config.json'),
  ];
  for (const p of candidates) {
    try {
      if (p && fs.existsSync(p)) return p;
    } catch {
      // ignore
    }
  }
  return null;
}

/** 将 opencode-config.json 复制到工作空间 .opencode/ 目录。
 * 仅在文件不存在时复制，避免覆盖 prepareMcpForNode 写入的 MCP 配置。 */
function ensureOpenCodeConfigInWorkspace(workspaceRoot: string): void {
  const seedPath = resolveOpenCodeConfigSeedPath();
  if (!seedPath) {
    logger.debug(
      'DockerNodeExecutor',
      'OpenCode config seed not found, skip copying (use OPENCODE_CONFIG_SEED_PATH for Docker)'
    );
    return;
  }
  const opencodeDir = path.join(workspaceRoot, '.opencode');
  const destPath = path.join(opencodeDir, 'opencode.json');
  try {
    fs.mkdirSync(opencodeDir, { recursive: true });
    if (fs.existsSync(destPath)) return; // 已存在则跳过，保留 prepareMcpForNode 写入的 MCP
    fs.copyFileSync(seedPath, destPath);
  } catch (err) {
    logger.warn('DockerNodeExecutor', 'Failed to copy opencode.json to .opencode', {
      seedPath,
      destPath,
      error: (err as Error).message,
    });
  }
}

/** 校验镜像 WORKDIR，防止异常值导致 shell 注入；不通过时返回 /workspace */
function sanitizeImageWorkingDir(raw: string): string {
  return /^\/[^"'`$\\;|&<>]*$/.test(raw) ? raw : '/workspace';
}

/**
 * 构建 OpenCode run CLI 参数
 * @see https://opencode.ai/docs/cli 官方 run 命令：--model, --format, --session, --agent
 */
function buildOpenCodeArgs(prompt: string, options: DockerAgentOptions): string[] {
  const args: string[] = ['run'];

  const model = toOpenCodeModel(options.model);
  args.push('--model', model);
  args.push('--format', 'json');

  if (options.mode === 'plan' || options.mode === 'ask') {
    args.push('--agent', 'plan');
  }

  if (options.sessionId) {
    args.push('--session', options.sessionId);
  }

  if (prompt) {
    args.push(prompt);
  }

  return args;
}

function extractSessionId(output: string): string | undefined {
  // OpenCode stream format (step_start, text, step_finish) 使用 sessionID
  const sessionIdMatch = output.match(/"sessionID"\s*:\s*"([^"]+)"/);
  if (sessionIdMatch?.[1]) return sessionIdMatch[1];
  // Legacy/result 格式使用 session_id
  const jsonMatch = output.match(/"session_id"\s*:\s*"([^"]+)"/);
  if (jsonMatch?.[1]) return jsonMatch[1];
  const textMatch = output.match(/Session ID:\s*([a-zA-Z0-9-_]+)/i);
  return textMatch?.[1];
}

/** 在容器内执行命令并等待完成，返回退出码和输出 */
async function runExecInContainer(
  container: Docker.Container,
  cmd: string[],
  envVars?: string[]
): Promise<{ exitCode: number; stdout: string; stderr: string }> {
  const exec = await container.exec({
    Cmd: cmd,
    AttachStdout: true,
    AttachStderr: true,
    Env: envVars,
  });
  const stream = await exec.start({ hijack: true, stdin: false });
  const outStream = new PassThrough();
  const errStream = new PassThrough();
  let stdout = '';
  let stderr = '';
  outStream.on('data', (chunk: Buffer | string) => {
    stdout += chunk.toString();
  });
  errStream.on('data', (chunk: Buffer | string) => {
    stderr += chunk.toString();
  });
  const modem = (
    container as unknown as { modem: { demuxStream: (a: unknown, b: unknown, c: unknown) => void } }
  ).modem;
  modem.demuxStream(stream, outStream, errStream);
  await new Promise<void>((resolve, reject) => {
    stream.on('end', () => resolve());
    stream.on('close', () => resolve());
    stream.on('error', reject);
  });
  const inspect = await exec.inspect();
  const exitCode = inspect.ExitCode ?? 127;
  return { exitCode, stdout, stderr };
}

/** 确保容器内已安装 OpenCode CLI，未安装时自动安装 */
async function ensureOpenCodeInContainer(container: Docker.Container): Promise<void> {
  const pathEnv =
    'PATH=/root/.opencode/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin';
  try {
    const check = await runExecInContainer(
      container,
      ['sh', '-c', 'command -v opencode >/dev/null 2>&1 || test -f /root/.opencode/bin/opencode'],
      [pathEnv]
    );
    if (check.exitCode === 0) {
      return;
    }
  } catch (err) {
    logger.warn('DockerNodeExecutor', 'OpenCode CLI check failed, attempting install', {
      error: err instanceof Error ? err.message : String(err),
    });
  }

  try {
    const install = await runExecInContainer(
      container,
      ['sh', '-c', 'curl -fsSL https://opencode.ai/install | bash'],
      [pathEnv]
    );
    if (install.exitCode !== 0) {
      logger.warn('DockerNodeExecutor', 'OpenCode CLI auto-install failed', {
        exitCode: install.exitCode,
        stderr: install.stderr.slice(0, 500),
      });
      return;
    }
    const verify = await runExecInContainer(
      container,
      ['sh', '-c', 'opencode --version'],
      [pathEnv]
    );
    if (verify.exitCode === 0) {
      logger.info('DockerNodeExecutor', 'OpenCode CLI auto-installed successfully');
    } else {
      logger.warn(
        'DockerNodeExecutor',
        'OpenCode CLI install completed but opencode --version failed',
        {
          stderr: verify.stderr.slice(0, 200),
        }
      );
    }
  } catch (err) {
    logger.warn('DockerNodeExecutor', 'OpenCode CLI auto-install error', {
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

/** 获取 Docker 客户端（检测 socket 可用性） */
function getDocker(): Docker {
  const docker = new Docker();
  return docker;
}

/** 常驻 executor 容器缓存（按 imageRef::workflowId::executionContainerId 分键） */
const executorContainerCache = new Map<
  string,
  {
    container: Docker.Container;
    containerId: string;
    /** 容器内工作空间根路径 /workspaces */
    workspacesRoot: string;
    defaultWorkspacePath: string;
  }
>();
const executorContainerPromises = new Map<
  string,
  Promise<{
    container: Docker.Container;
    containerId: string;
    workspacesRoot: string;
    defaultWorkspacePath: string;
  }>
>();

/** 构建执行容器缓存键 */
function buildExecutorCacheKey(
  imageRef: string,
  workflowId: string,
  executionContainerId: string
): string {
  return `${imageRef}::${workflowId}::${executionContainerId}`;
}

/** 将字符串转为安全的容器名后缀（Docker 名规则：[a-zA-Z0-9][a-zA-Z0-9_.-]*，最长 63） */
function toContainerNameSuffix(input: string): string {
  const hash = crypto.createHash('sha256').update(input).digest('hex').slice(0, 12);
  return hash;
}

/** 判断是否为容器不可用错误（需清除缓存并重建） */
function isContainerUnavailableError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  const msg = err.message.toLowerCase();
  return (
    msg.includes('container not running') ||
    msg.includes('no such container') ||
    msg.includes('is not running') ||
    msg.includes('404') ||
    msg.includes('409')
  );
}

/** 清除 executor 容器缓存（容器失效时调用，下次 getOrCreate 会重建） */
export function clearExecutorContainerCache(): void {
  executorContainerCache.clear();
  executorContainerPromises.clear();
}

/**
 * 清除指定 imageRef 的容器缓存（会清除该镜像下所有工作流/容器的缓存）
 * 供镜像删除时调用，避免内存中仍持有已删镜像的容器引用
 */
export function clearExecutorContainerCacheForImage(imageRef: string): void {
  const prefix = `${imageRef}::`;
  for (const key of executorContainerCache.keys()) {
    if (key.startsWith(prefix)) {
      executorContainerCache.delete(key);
      executorContainerPromises.delete(key);
    }
  }
}

/** 默认执行容器 ID（未指定时使用） */
export const DEFAULT_EXECUTION_CONTAINER_ID = 'default';

/** getOrCreateExecutorContainer 的选项 */
export interface GetOrCreateExecutorOptions {
  /** 执行容器 ID，未传时使用 default，用于宿主机路径 containers/{id} */
  executionContainerId?: string;
  /** 工作空间 ID（宿主机路径 workspaces/{id}、init、默认 cwd），未传时使用 DEFAULT_WORKSPACE_ID (workdir) */
  workspaceId?: string;
  /** 跳过 Init 复制：不将镜像 WORKDIR 复制到工作空间，直接挂载现有目录（用于「新容器保留工作空间」） */
  skipInitCopy?: boolean;
}

/**
 * 完全初始化工作空间：将指定工作空间重置为镜像 WORKDIR 内容（覆盖现有文件）
 * 数据流：镜像 WORKDIR → 覆盖 → 宿主机 containers/{containerId}/workspaces/{workspaceId}
 *
 * @param workflowId 工作流 ID
 * @param executionContainerId 执行容器 ID（宿主机路径 containers/{id}）
 * @param workspaceId 工作空间 ID（宿主机路径 workspaces/{id}）
 * @param imageRef 可选，Docker 镜像引用。未传时使用 env.executorImage
 */
export async function reinitializeWorkspace(
  workflowId: string,
  executionContainerId: string = DEFAULT_EXECUTION_CONTAINER_ID,
  workspaceId: string = DEFAULT_WORKSPACE_ID,
  imageRef?: string
): Promise<void> {
  const effectiveImageRef = (imageRef || env.executorImage).trim();
  const docker = getDocker();
  const effectiveContainerId = executionContainerId.trim();
  const effectiveWorkspaceId = workspaceId.trim();

  try {
    await docker.ping();
  } catch {
    throw new Error('Docker is required. Ensure Docker is running and the socket is accessible.');
  }

  const { bind: resourcesBind } = await getExecutorResourcesBind(docker);
  const inspectInfo = await docker.getImage(effectiveImageRef).inspect();
  let imageWorkingDir = inspectInfo.Config?.WorkingDir;
  if (!imageWorkingDir || imageWorkingDir === '/') {
    imageWorkingDir = '/workspace';
  }
  const safeImageWorkingDir = sanitizeImageWorkingDir(imageWorkingDir);

  const copyScript = `
WF_ID="$1"
CT_ID="$2"
WS_ID="$3"
IMG_WD="${safeImageWorkingDir}"
WS_PATH="/app/resources/workflows/$WF_ID/containers/$CT_ID/workspaces/$WS_ID"
mkdir -p "$WS_PATH"
rm -rf "$WS_PATH"/* "$WS_PATH"/.[!.]* 2>/dev/null || true
if [ -d "$IMG_WD" ] && [ -n "$(ls -A "$IMG_WD" 2>/dev/null)" ]; then
  cp -a "$IMG_WD"/. "$WS_PATH/" 2>/dev/null || true
fi
  `.trim();

  const initContainer = await docker.createContainer({
    Image: effectiveImageRef,
    Cmd: ['sh', '-c', copyScript, '--', workflowId, effectiveContainerId, effectiveWorkspaceId],
    HostConfig: {
      Binds: [resourcesBind],
      NetworkMode: 'bridge',
      AutoRemove: true,
    },
  });
  await initContainer.start();
  await initContainer.wait();

  logger.info('DockerNodeExecutor', 'Workspace reinitialized from image', {
    workflowId,
    executionContainerId,
    workspaceId,
    imageRef: effectiveImageRef,
  });
}

/**
 * 驱逐指定执行容器（从缓存移除并停止/删除容器）
 * 供「新容器保留工作空间」等场景使用
 */
export async function evictExecutorContainer(
  workflowId: string,
  executionContainerId?: string,
  imageRef?: string
): Promise<void> {
  const effectiveWorkflowId = (workflowId || 'default').trim();
  const effectiveContainerId = (executionContainerId || DEFAULT_EXECUTION_CONTAINER_ID).trim();
  const effectiveImageRef = (imageRef || env.executorImage).trim();
  const cacheKey = buildExecutorCacheKey(
    effectiveImageRef,
    effectiveWorkflowId,
    effectiveContainerId
  );

  executorContainerCache.delete(cacheKey);
  executorContainerPromises.delete(cacheKey);

  const containerName = `${env.executorContainerName}-${toContainerNameSuffix(cacheKey)}-mcp`;

  try {
    const docker = getDocker();
    const existing = docker.getContainer(containerName);
    await removeExecutorContainer(existing);
    logger.info('DockerNodeExecutor', 'Executor container evicted', {
      workflowId: effectiveWorkflowId,
      executionContainerId: effectiveContainerId,
      imageRef: effectiveImageRef,
    });
  } catch {
    // 容器不存在或已移除，忽略
  }
}

/**
 * 获取或创建常驻执行器容器
 * 容器保持运行，供多次工作流执行复用，不随单次执行结束而移除。
 * 使用固定名称，backend 重启时复用已有容器，避免累积。
 *
 * 同一镜像下，按 workflowId 区分容器，使多个工作流共享同一镜像时各自使用独立容器。
 *
 * @param imageRef 可选，Docker 镜像引用（如 opencodeflow-executor:latest）。未传时使用 env.executorImage
 * @param workflowId 可选，工作流 ID，用于按工作流隔离容器。未传时使用 'default'（非工作流上下文共用）
 * @param options 可选，executionContainerId/workspaceId 指定容器与工作空间；skipInitCopy=true 时跳过 Init 复制
 */

interface ResourcesBindResult {
  bind: string;
  hostPath: string;
}

/** 校验容器的 /workspaces 挂载源是否与预期一致 */
async function isWorkspacesMountValid(
  container: Docker.Container,
  expectedWorkspacesHostPath: string
): Promise<boolean> {
  try {
    const inspect = await container.inspect();
    const workspacesMount = (inspect.Mounts ?? []).find(
      (m: { Destination?: string }) => m.Destination === '/workspaces'
    );
    const source = (workspacesMount as { Source?: string })?.Source;
    if (!source) return false;
    return path.resolve(source) === path.resolve(expectedWorkspacesHostPath);
  } catch {
    return false;
  }
}

/** 获取 executor 容器 /app/resources 的 bind 配置（仅挂载此目录，不继承 docker.sock 等） */
async function getExecutorResourcesBind(docker: Docker): Promise<ResourcesBindResult> {
  const resourcesDir = (env.workflowResourcesDir || '').trim();
  if (resourcesDir && path.isAbsolute(resourcesDir)) {
    const resolved = path.resolve(resourcesDir);
    return { bind: `${resolved}:/app/resources:rw`, hostPath: resolved };
  }
  try {
    const backend = docker.getContainer(env.executorVolumesFrom);
    const inspect = await backend.inspect();
    const mount = inspect.Mounts?.find(
      (m: { Destination?: string }) => m.Destination === '/app/resources'
    );
    if (mount && (mount as { Source?: string }).Source) {
      const source = (mount as { Source: string }).Source;
      return { bind: `${source}:/app/resources:rw`, hostPath: source };
    }
  } catch {
    // backend 容器可能不存在（如 Backend 在 DevContainer 或宿主机直接运行）
  }
  throw new Error(
    `Executor 需要挂载 /app/resources。请设置 WORKFLOW_RESOURCES_DIR 为宿主机 resources 绝对路径，或确保 backend 容器（${env.executorVolumesFrom}）存在且已挂载该目录。`
  );
}

export async function getOrCreateExecutorContainer(
  imageRef?: string,
  workflowId?: string,
  options?: GetOrCreateExecutorOptions
): Promise<{
  container: Docker.Container;
  containerId: string;
  workspacesRoot: string;
  defaultWorkspacePath: string;
  imageWorkingDir: string;
  /** 宿主机 resources 根路径（与 executor 挂载一致，用于创建 .opencode 等） */
  resourcesRootHostPath: string;
}> {
  const effectiveImageRef = (imageRef || env.executorImage).trim();
  const effectiveWorkflowId = (workflowId || 'default').trim();
  const effectiveContainerId = (
    options?.executionContainerId || DEFAULT_EXECUTION_CONTAINER_ID
  ).trim();
  const effectiveWorkspaceId = (options?.workspaceId || DEFAULT_WORKSPACE_ID).trim();

  const cacheKey = buildExecutorCacheKey(
    effectiveImageRef,
    effectiveWorkflowId,
    effectiveContainerId
  );

  const docker = getDocker();
  const { bind: resourcesBind, hostPath: resourcesHostPath } =
    await getExecutorResourcesBind(docker);
  // backend 可见的 resources 根路径（用于 ensureDirExists、创建 .opencode 等），避免 backend 在容器内时无法访问 host 路径
  const backendResourcesRoot = path.resolve(env.workflowWorkspacesBase);
  const workspacesHostPath = path.join(
    resourcesHostPath,
    'workflows',
    effectiveWorkflowId,
    'containers',
    effectiveContainerId,
    'workspaces'
  );

  const cached = executorContainerCache.get(cacheKey);
  if (cached) {
    const valid = await isWorkspacesMountValid(cached.container, workspacesHostPath);
    if (valid) {
      return {
        ...cached,
        imageWorkingDir: cached.defaultWorkspacePath,
        resourcesRootHostPath: backendResourcesRoot,
      };
    }
    executorContainerCache.delete(cacheKey);
    try {
      await removeExecutorContainer(cached.container);
    } catch {
      /* ignore */
    }
  }

  const existingPromise = executorContainerPromises.get(cacheKey);
  if (existingPromise) {
    const r = await existingPromise;
    const valid = await isWorkspacesMountValid(r.container, workspacesHostPath);
    if (valid) {
      return {
        ...r,
        imageWorkingDir: r.defaultWorkspacePath,
        resourcesRootHostPath: backendResourcesRoot,
      };
    }
    executorContainerCache.delete(cacheKey);
    executorContainerPromises.delete(cacheKey);
    try {
      await removeExecutorContainer(r.container);
    } catch {
      /* ignore */
    }
  }
  const promise = (async () => {
    try {
      await docker.ping();
    } catch {
      throw new Error(
        'Docker is required for workflow execution. Ensure Docker is running and the socket is accessible.'
      );
    }

    const baseName = `${env.executorContainerName}-${toContainerNameSuffix(cacheKey)}`;
    const containerName = `${baseName}-mcp`;

    // 尝试复用已有容器（backend 重启场景）；若挂载路径与预期不符则重建，确保 Executor 与 Backend 看到同一目录
    try {
      const existing = docker.getContainer(containerName);
      const inspect = await existing.inspect();
      if (inspect.State?.Running) {
        const valid = await isWorkspacesMountValid(existing, workspacesHostPath);
        if (valid) {
          const defaultWorkspacePath = getWorkspaceContainerPath(effectiveWorkspaceId);
          const entry = {
            container: existing,
            containerId: inspect.Id ?? existing.id,
            workspacesRoot: '/workspaces',
            defaultWorkspacePath,
            resourcesRootHostPath: backendResourcesRoot,
          };
          executorContainerCache.set(cacheKey, entry);
          return { ...entry, imageWorkingDir: defaultWorkspacePath };
        }
        const workspacesMount = (inspect.Mounts ?? []).find(
          (m: { Destination?: string }) => m.Destination === '/workspaces'
        );
        const existingSource = (workspacesMount as { Source?: string })?.Source ?? '';
        logger.info(
          'DockerNodeExecutor',
          'Evicting executor container: workspaces mount mismatch',
          {
            expected: path.resolve(workspacesHostPath),
            existing: existingSource ? path.resolve(existingSource) : '(none)',
          }
        );
        executorContainerCache.delete(cacheKey);
        await existing.stop({ t: 5 }).catch(() => {});
        await existing.remove({ force: true });
      } else {
        await existing.remove({ force: true });
      }
    } catch {
      // 容器不存在或移除失败，继续创建
    }

    const inspectInfo = await docker.getImage(effectiveImageRef).inspect();
    let imageWorkingDir = inspectInfo.Config?.WorkingDir;
    if (!imageWorkingDir || imageWorkingDir === '/') {
      imageWorkingDir = '/workspace';
    }

    // 校验 WORKDIR 格式，防止异常镜像元数据导致 shell 注入；统一用于 init 脚本、bind、返回值
    const safeImageWorkingDir = sanitizeImageWorkingDir(imageWorkingDir);
    const skipInitCopy = options?.skipInitCopy === true;

    // 1. Init 容器：复制镜像 WORKDIR 到 containers/{containerId}/workspaces/{workspaceId}
    if (!skipInitCopy) {
      try {
        const copyScript = `
WF_ID="$1"
CT_ID="$2"
WS_ID="$3"
IMG_WD="${safeImageWorkingDir}"
WS_PATH="/app/resources/workflows/$WF_ID/containers/$CT_ID/workspaces/$WS_ID"
mkdir -p "$WS_PATH"
if [ -d "$IMG_WD" ] && [ -n "$(ls -A "$IMG_WD" 2>/dev/null)" ]; then
  if [ ! -n "$(ls -A "$WS_PATH" 2>/dev/null)" ]; then
    cp -a "$IMG_WD"/. "$WS_PATH/" 2>/dev/null || true
  fi
fi
        `.trim();
        const initContainer = await docker.createContainer({
          Image: effectiveImageRef,
          Cmd: [
            'sh',
            '-c',
            copyScript,
            '--',
            effectiveWorkflowId,
            effectiveContainerId,
            effectiveWorkspaceId,
          ],
          HostConfig: {
            Binds: [resourcesBind],
            NetworkMode: 'bridge',
            AutoRemove: true,
          },
        });
        await initContainer.start();
        await initContainer.wait();
      } catch (err) {
        logger.warn('DockerNodeExecutor', 'Init container copy workspace failed', {
          error: (err as Error).message,
        });
      }
    }

    // ensureDirExists 使用 backend 可见路径，避免 backend 在容器内时无法访问 host 路径
    const workspaceHostPath = path.join(
      backendResourcesRoot,
      'workflows',
      effectiveWorkflowId,
      'containers',
      effectiveContainerId,
      'workspaces',
      effectiveWorkspaceId
    );
    ensureDirExists(workspaceHostPath);

    // 工作空间 .opencode：配置种子与 MCP 由 executeOpenCodeCliNode 按节点写入
    ensureOpenCodeConfigInWorkspace(workspaceHostPath);

    // 主 Executor 容器：挂载 /app/resources + workspaces→/workspaces
    // 普通 Executor：host 网络，dev server 可直接从宿主机访问（多容器同时运行会端口冲突；host 仅 Linux 有效）
    // Robot：opencodeflow-net，需通过 opencodeflow-backend:8934 访问 Backend MCP
    const isRobotImage = effectiveImageRef === env.robotImage;
    const workspacesBind = `${workspacesHostPath}:/workspaces:rw`;
    const container = await docker.createContainer({
      Image: effectiveImageRef,
      name: containerName,
      Cmd: ['tail', '-f', '/dev/null'],
      HostConfig: {
        Binds: [resourcesBind, workspacesBind],
        NetworkMode: isRobotImage ? env.robotNetwork : 'host',
      },
    });

    await container.start();
    await ensureOpenCodeInContainer(container);

    const { Id: containerId } = await container.inspect();
    const defaultWorkspacePath = getWorkspaceContainerPath(effectiveWorkspaceId);
    const entry = {
      container,
      containerId: containerId ?? container.id,
      workspacesRoot: '/workspaces',
      defaultWorkspacePath,
      resourcesRootHostPath: backendResourcesRoot,
    };
    executorContainerCache.set(cacheKey, entry);
    return { ...entry, imageWorkingDir: defaultWorkspacePath };
  })();

  executorContainerPromises.set(cacheKey, promise);
  try {
    const result = await promise;
    return {
      ...result,
      imageWorkingDir: result.defaultWorkspacePath,
    };
  } finally {
    executorContainerPromises.delete(cacheKey);
  }
}

/**
 * 移除执行器容器（供手动清理使用，正常流程不调用）
 */
export async function removeExecutorContainer(container: Docker.Container): Promise<void> {
  try {
    await container.stop({ t: 5 });
  } catch {
    // 容器可能已退出，忽略
  }
  try {
    await container.remove({ force: true });
  } catch {
    // 忽略移除失败
  }
}

/** standalone 执行结果 */
export interface ExecuteInContainerResult {
  success: boolean;
  stdout: string;
  stderr: string;
  exitCode: number;
  sessionId?: string;
}

/**
 * 在 executor 容器中执行 OpenCode run 命令（供 /api/opencode/execute 使用）
 *
 * @param container - 执行器容器
 * @param prompt - 提示词
 * @param options - CLI 选项
 * @param onStreamChunk - 可选流式回调
 * @returns 执行结果
 */
export async function executeInExecutorContainer(
  container: Docker.Container,
  prompt: string,
  options: DockerAgentOptions,
  onStreamChunk?: (chunk: string) => void
): Promise<ExecuteInContainerResult> {
  const cwd = path.resolve(options.cwd || process.cwd());
  if (!cwd.startsWith('/workspaces')) {
    ensureDirExists(cwd);
  }

  const opts: DockerAgentOptions = { ...options, cwd };
  const args = buildOpenCodeArgs(prompt, opts);
  const cmd = ['opencode', ...args];

  const basePath = '/root/.opencode/bin';
  const existingPath = process.env.PATH || '';
  const pathWithOpenCode = existingPath.includes(basePath)
    ? existingPath
    : `${basePath}:${existingPath}`;

  const apiKeyEnv = opts.apiKey ? `MINIMAX_API_KEY=${opts.apiKey}` : null;

  // 显式指定 OpenCode 配置路径（.opencode/opencode.json）
  const parts = cwd.split('/').filter(Boolean);
  const workspaceRoot =
    cwd.startsWith('/workspaces/') && parts.length >= 2 ? `/workspaces/${parts[1]}` : cwd;
  const opencodeConfigPath = path.posix.join(workspaceRoot, '.opencode', 'opencode.json');

  let exec;
  try {
    exec = await container.exec({
      Cmd: cmd,
      AttachStdout: true,
      AttachStderr: true,
      WorkingDir: cwd,
      Env: [
        ...(apiKeyEnv ? [apiKeyEnv] : []),
        `PATH=${pathWithOpenCode}`,
        `OPENCODE_CONFIG=${opencodeConfigPath}`,
        ...Object.entries(process.env as Record<string, string>)
          .filter(
            ([k]) =>
              k.startsWith('MINIMAX_') || (k.startsWith('OPENCODE_') && k !== 'OPENCODE_CONFIG')
          )
          .map(([k, v]) => `${k}=${v ?? ''}`),
      ],
    });
  } catch (err) {
    if (isContainerUnavailableError(err)) {
      clearExecutorContainerCache();
    }
    throw err;
  }

  let stream: Readable;
  try {
    stream = await exec.start({
      hijack: true,
      stdin: false,
    });
  } catch (err) {
    if (isContainerUnavailableError(err)) {
      clearExecutorContainerCache();
    }
    throw err;
  }

  let stdout = '';
  let stderr = '';
  const outStream = new PassThrough();
  const errStream = new PassThrough();

  outStream.on('data', (chunk: Buffer | string) => {
    const str = chunk.toString();
    stdout += str;
    onStreamChunk?.(str);
  });

  errStream.on('data', (chunk: Buffer | string) => {
    stderr += chunk.toString();
  });

  const modem = (
    container as unknown as { modem: { demuxStream: (a: unknown, b: unknown, c: unknown) => void } }
  ).modem;
  modem.demuxStream(stream, outStream, errStream);

  return new Promise<ExecuteInContainerResult>((resolve, reject) => {
    const timeout = opts.timeout ?? OPENCODE_CLI_TIMEOUT.DEFAULT_MS;
    const timeoutId = setTimeout(() => {
      reject(new Error(`OpenCode CLI execution timed out after ${timeout}ms`));
    }, timeout);

    let finished = false;
    const finish = async () => {
      if (finished) return;
      finished = true;
      clearTimeout(timeoutId);
      try {
        const inspect = await exec.inspect();
        const exitCode = inspect.ExitCode ?? (inspect.Running ? 1 : 0);
        const success = exitCode === 0;
        resolve({
          success,
          stdout: stdout.trim(),
          stderr: stderr.trim(),
          exitCode,
          sessionId: extractSessionId(stdout),
        });
      } catch (err) {
        reject(err);
      }
    };

    stream.on('end', finish);
    stream.on('close', finish);
    stream.on('error', (err) => {
      clearTimeout(timeoutId);
      if (isContainerUnavailableError(err)) {
        clearExecutorContainerCache();
      }
      reject(err);
    });
  });
}

/**
 * 创建 Docker NodeExecutor
 *
 * @param apiKey - MiniMax API 密钥（与 MINIMAX_API_KEY 一致）
 * @param workflow - 工作流定义
 * @param container - 已启动的执行器容器
 * @param streaming - 可选流式回调
 */
export function createDockerNodeExecutor(
  apiKey: string,
  workflow: Workflow,
  options?: DockerStreamingOptions
): NodeExecutor {
  const onStreamChunk = options?.onStreamChunk;
  const workflowIdForExecutor = options?.workflowIdForExecutor;
  const getCancelled = options?.getCancelled;
  const getPaused = options?.getPaused;

  const effectiveContainerId = options?.executionContainerId || DEFAULT_EXECUTION_CONTAINER_ID;
  const effectiveWorkspaceId = options?.workspaceId || DEFAULT_WORKSPACE_ID;

  return {
    async executeOpenCodeCliNode(
      node: OpenCodeCliNode,
      context: ExecutionContext
    ): Promise<NodeExecutionResult> {
      let fullPrompt = buildPrompt(node.config);
      if (!fullPrompt?.trim()) {
        throw new Error(`Node ${node.name || node.id} has empty prompt`);
      }
      const userMessage = context.variables.get('userMessage');
      if (userMessage != null && typeof userMessage === 'string' && userMessage.trim()) {
        fullPrompt += `\n\n用户本次请求：${userMessage.trim()}`;
      }

      const effectiveImageId = node.config.executorImageId;
      const imageRef = await resolveExecutorImageRef(effectiveImageId);
      const nodeContainer = node.config.executionContainerId?.trim();
      const nodeWorkspace = node.config.workspaceId?.trim();
      const nodeContainerId = nodeContainer && nodeWorkspace ? nodeContainer : effectiveContainerId;
      const nodeWorkspaceId = nodeContainer && nodeWorkspace ? nodeWorkspace : effectiveWorkspaceId;
      const { container, defaultWorkspacePath, resourcesRootHostPath } =
        await getOrCreateExecutorContainer(imageRef, workflowIdForExecutor, {
          executionContainerId: nodeContainerId,
          workspaceId: nodeWorkspaceId,
        });

      const cwd = resolveWorkspacePath(node, workflow, {
        defaultWorkspacePath,
      });

      // 工作空间 .opencode：执行到什么节点就动态挂载什么 mcp；先确保种子存在，再写入该节点的 mcp
      const workspaceRootPath = path.join(
        resourcesRootHostPath,
        'workflows',
        (workflowIdForExecutor || workflow.id || 'default').trim(),
        'containers',
        nodeContainerId,
        'workspaces',
        nodeWorkspaceId
      );
      ensureDirExists(workspaceRootPath);
      ensureOpenCodeConfigInWorkspace(workspaceRootPath);
      logger.debug('DockerNodeExecutor', 'Workspace root path (host)', {
        workspaceRootPath,
        resourcesRootHostPath,
      });
      logger.debug('DockerNodeExecutor', 'OpenCodeCli node MCP config', {
        nodeId: node.id,
        mcpPluginIds: node.config.mcpPluginIds,
        mcpPluginVarsKeys: node.config.mcpPluginVars ? Object.keys(node.config.mcpPluginVars) : [],
      });
      await prepareMcpForNode(
        workspaceRootPath,
        node.config.mcpPluginIds,
        node.config.mcpPluginVars,
        undefined,
        false,
        true
      );

      const agentOptions: DockerAgentOptions = {
        apiKey,
        cwd,
        workspace: cwd,
        model: toOpenCodeModel(node.config.model),
        timeout: node.config.timeout ?? OPENCODE_CLI_TIMEOUT.DEFAULT_MS,
        force: true,
        sessionId: node.config.sessionId ?? context.sessions.get(node.id),
        // opencode cli 节点始终使用 Build 模式（完整 edit/bash 权限），忽略持久化中的 plan/ask
        mode: undefined,
      };

      const args = buildOpenCodeArgs(fullPrompt, agentOptions);
      const cmd = ['opencode', ...args];

      // 在容器内确保 cwd 存在（避免 host 与 container 挂载时序导致 chdir 失败）
      const mkdirResult = await runExecInContainer(container, ['mkdir', '-p', cwd]);
      if (mkdirResult.exitCode !== 0) {
        throw new Error(
          `Failed to create cwd in executor container (exitCode=${mkdirResult.exitCode}): ${mkdirResult.stderr || mkdirResult.stdout || cwd}`
        );
      }

      const pathEnv = (process.env.PATH || '').includes('/root/.opencode/bin')
        ? process.env.PATH
        : `/root/.opencode/bin:${process.env.PATH || ''}`;
      const apiKeyEnv = agentOptions.apiKey ? `MINIMAX_API_KEY=${agentOptions.apiKey}` : null;

      // 显式指定 OpenCode 配置路径（.opencode/opencode.json）
      const workspaceContainerPath = getWorkspaceContainerPath(nodeWorkspaceId);
      const opencodeConfigPath = path.posix.join(
        workspaceContainerPath,
        '.opencode',
        'opencode.json'
      );

      let exec;
      try {
        exec = await container.exec({
          Cmd: cmd,
          AttachStdout: true,
          AttachStderr: true,
          WorkingDir: cwd,
          Env: [
            ...(apiKeyEnv ? [apiKeyEnv] : []),
            `PATH=${pathEnv}`,
            `OPENCODE_CONFIG=${opencodeConfigPath}`,
            ...Object.entries(process.env as Record<string, string>)
              .filter(
                ([k]) =>
                  k.startsWith('MINIMAX_') || (k.startsWith('OPENCODE_') && k !== 'OPENCODE_CONFIG')
              )
              .map(([k, v]) => `${k}=${v ?? ''}`),
          ],
        });
      } catch (err) {
        if (isContainerUnavailableError(err)) {
          clearExecutorContainerCache();
        }
        throw err;
      }

      let stream: Readable;
      try {
        stream = await exec.start({
          hijack: true,
          stdin: false,
        });
      } catch (err) {
        if (isContainerUnavailableError(err)) {
          clearExecutorContainerCache();
        }
        throw err;
      }

      let stdout = '';
      let stderr = '';
      const outStream = new PassThrough();
      const errStream = new PassThrough();

      outStream.on('data', (chunk: Buffer | string) => {
        const str = chunk.toString();
        stdout += str;
        onStreamChunk?.(node.id, str);
      });

      errStream.on('data', (chunk: Buffer | string) => {
        stderr += chunk.toString();
      });

      const modem = (
        container as unknown as {
          modem: { demuxStream: (a: unknown, b: unknown, c: unknown) => void };
        }
      ).modem;
      modem.demuxStream(stream, outStream, errStream);

      return new Promise<NodeExecutionResult>((resolve, reject) => {
        let finished = false;
        let cancelledByUser: 'cancelled' | 'paused' | null = null;
        let pollId: ReturnType<typeof setInterval> | null = null;

        const timeout = agentOptions.timeout ?? OPENCODE_CLI_TIMEOUT.DEFAULT_MS;
        const timeoutId = setTimeout(() => {
          finished = true;
          if (pollId != null) clearInterval(pollId);
          clearTimeout(timeoutId);
          reject(new Error(`OpenCode CLI execution timed out after ${timeout}ms`));
        }, timeout);

        /** 轮询 Pause/Cancel，触发时向容器内 opencode 发送 SIGTERM */
        const pollIntervalMs = 500;
        if (getCancelled || getPaused) {
          pollId = setInterval(() => {
            if (getCancelled?.()) {
              cancelledByUser = 'cancelled';
            } else if (getPaused?.()) {
              cancelledByUser = 'paused';
            }
            if (cancelledByUser && pollId !== null) {
              clearInterval(pollId);
              pollId = null;
              container
                .exec({
                  Cmd: [
                    'sh',
                    '-c',
                    'pkill -TERM -f opencode 2>/dev/null || killall -TERM opencode 2>/dev/null',
                  ],
                  AttachStdout: false,
                  AttachStderr: false,
                })
                .then((pkillExec) => pkillExec.start({ hijack: true, stdin: false }))
                .then((pkillStream) => {
                  if (pkillStream && typeof (pkillStream as Readable).resume === 'function') {
                    (pkillStream as Readable).resume();
                    (pkillStream as Readable).on('error', () => {});
                  }
                })
                .catch((err) => {
                  logger.warn(
                    'DockerNodeExecutor',
                    'pkill/killall failed (opencode may already exit)',
                    {
                      error: err instanceof Error ? err.message : String(err),
                    }
                  );
                });
            }
          }, pollIntervalMs);
        }

        const finish = async () => {
          if (finished) return;
          finished = true;
          clearTimeout(timeoutId);
          if (pollId != null) clearInterval(pollId);
          try {
            const inspect = await exec.inspect();
            const exitCode = inspect.ExitCode ?? (inspect.Running ? 1 : 0);
            // 并行节点场景：本节点未轮询到 cancel，但 pkill 由同层其他节点触发，本节点 opencode 也被杀
            // 仅当进程被信号终止（143=SIGTERM, 137=SIGKILL）时视为 collateral，避免正常完成时误判
            if (
              !cancelledByUser &&
              (getCancelled?.() || getPaused?.()) &&
              (exitCode === 143 || exitCode === 137)
            ) {
              cancelledByUser = getPaused?.() ? 'paused' : 'cancelled';
            }
            const success = exitCode === 0 && !cancelledByUser;
            const stderrMsg = cancelledByUser
              ? cancelledByUser === 'paused'
                ? 'Paused'
                : 'Execution cancelled'
              : filterSqliteMigrationFromStderr(stderr.trim());
            resolve({
              success,
              stdout: stdout.trim(),
              stderr: stderrMsg,
              exitCode: cancelledByUser ? 143 : exitCode,
              sessionId: extractSessionId(stdout),
              cwd,
              prompt: fullPrompt,
            });
          } catch (err) {
            reject(err);
          }
        };

        stream.on('end', finish);
        stream.on('close', finish);
        stream.on('error', (err) => {
          finished = true;
          clearTimeout(timeoutId);
          if (pollId != null) clearInterval(pollId);
          if (isContainerUnavailableError(err)) {
            clearExecutorContainerCache();
          }
          reject(err);
        });
      });
    },
  };
}
