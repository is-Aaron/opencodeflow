/**
 * 执行器镜像 - Docker 本地状态检测与拉取
 */

import { EventEmitter } from 'events';
import { PassThrough } from 'stream';

import Docker from 'dockerode';

import logger from '../utils/logger.js';

let docker: Docker | null = null;

function getDocker(): Docker | null {
  if (docker) return docker;
  try {
    docker = new Docker();
    return docker;
  } catch {
    return null;
  }
}

export type ImageStatus = 'present' | 'absent' | 'unknown';

export interface ImageStatusResult {
  status: ImageStatus;
  error?: string;
}

/** Docker pull 进度事件（对应 Docker API 返回的 JSON 对象） */
export interface PullProgressEvent {
  status?: string;
  progress?: string;
  progressDetail?: { current?: number; total?: number };
  id?: string;
  [key: string]: unknown;
}

/**
 * 检测镜像是否已存在于本地
 */
export async function checkImageStatus(imageRef: string): Promise<ImageStatusResult> {
  const d = getDocker();
  if (!d) {
    return { status: 'unknown', error: 'Docker not available' };
  }

  try {
    await d.ping();
  } catch {
    return { status: 'unknown', error: 'Cannot connect to Docker' };
  }

  try {
    const image = d.getImage(imageRef);
    await image.inspect();
    return { status: 'present' };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('no such image') || msg.includes('404') || msg.includes('Not Found')) {
      return { status: 'absent' };
    }
    return { status: 'unknown', error: msg };
  }
}

interface PullState {
  promise: Promise<ImageStatusResult>;
  progressEmitter: EventEmitter;
}

/** 按 imageRef 加锁，避免同一镜像被并发拉取；支持多端订阅进度 */
const pullStateMap = new Map<string, PullState>();

/**
 * 拉取镜像到本地
 * 同一 imageRef 的并发请求会串行等待，仅执行一次实际拉取
 */
export async function pullImage(imageRef: string): Promise<ImageStatusResult> {
  const state = getOrCreatePullState(imageRef);
  return state.promise;
}

/**
 * 拉取镜像并订阅进度事件
 * 与 pullImage 共享同一拉取任务，多端可同时订阅进度
 */
export async function pullImageWithProgress(
  imageRef: string,
  onProgress: (event: PullProgressEvent) => void
): Promise<ImageStatusResult> {
  const state = getOrCreatePullState(imageRef);
  state.progressEmitter.on('progress', onProgress);
  try {
    return await state.promise;
  } finally {
    state.progressEmitter.off('progress', onProgress);
  }
}

function getOrCreatePullState(imageRef: string): PullState {
  const existing = pullStateMap.get(imageRef);
  if (existing) return existing;

  const progressEmitter = new EventEmitter();
  progressEmitter.setMaxListeners(50);

  const promise = (async (): Promise<ImageStatusResult> => {
    try {
      return await doPullImage(imageRef, (event) =>
        progressEmitter.emit('progress', event as PullProgressEvent)
      );
    } finally {
      pullStateMap.delete(imageRef);
    }
  })();

  const state: PullState = { promise, progressEmitter };
  pullStateMap.set(imageRef, state);
  return state;
}

async function doPullImage(
  imageRef: string,
  onProgress?: (event: PullProgressEvent) => void
): Promise<ImageStatusResult> {
  const d = getDocker();
  if (!d) {
    return { status: 'unknown', error: 'Docker not available' };
  }

  try {
    await d.ping();
  } catch {
    return { status: 'unknown', error: 'Cannot connect to Docker' };
  }

  try {
    const stream = await d.pull(imageRef);
    await new Promise<void>((resolve, reject) => {
      d.modem.followProgress(
        stream,
        (err: Error | null) => {
          if (err) reject(err);
          else resolve();
        },
        onProgress ? (event: unknown) => onProgress(event as PullProgressEvent) : undefined
      );
    });
    return { status: 'present' };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    logger.error('ExecutorImages', 'Failed to pull image', err as Error, { imageRef });
    return { status: 'absent', error: msg };
  }
}

export interface ProbeResult {
  workingDir: string;
  files: string[];
}

/** 默认 WorkingDir（与 DockerNodeExecutor 创建容器时一致） */
const DEFAULT_WORKING_DIR = '/workspace';

/**
 * 获取镜像的 WorkingDir（仅 inspect，不启动容器）
 * 用于前端展示默认 workspace 路径
 */
export async function getImageWorkingDir(imageRef: string): Promise<string> {
  const d = getDocker();
  if (!d) {
    throw new Error('Docker not available');
  }
  await d.ping();
  const image = d.getImage(imageRef);
  const inspectInfo = await image.inspect();
  const wd = inspectInfo.Config?.WorkingDir;
  if (!wd || wd === '/') return DEFAULT_WORKING_DIR;
  return wd;
}

/**
 * 探测镜像的内置工作目录及其初始文件列表
 */
export async function probeImageWorkspace(imageRef: string): Promise<ProbeResult> {
  const d = getDocker();
  if (!d) {
    throw new Error('Docker not available');
  }

  await d.ping();

  const image = d.getImage(imageRef);
  const inspectInfo = await image.inspect();
  let workingDir = inspectInfo.Config?.WorkingDir;
  if (!workingDir || workingDir === '/') {
    workingDir = DEFAULT_WORKING_DIR;
  }

  try {
    const container = await d.createContainer({
      Image: imageRef,
      Cmd: ['sh', '-c', `ls -1a "${workingDir}" 2>/dev/null || echo ""`],
      AttachStdout: true,
      AttachStderr: true,
      Tty: false,
    });

    const stream = await container.attach({ stream: true, stdout: true, stderr: true });
    const outStream = new PassThrough();
    const errStream = new PassThrough();

    d.modem.demuxStream(stream, outStream, errStream);

    let stdout = '';
    outStream.on('data', (chunk: Buffer | string) => {
      stdout += chunk.toString();
    });

    await container.start();
    await container.wait();
    await container.remove({ force: true });

    const files = stdout
      .split('\n')
      .map((l) => l.trim())
      .filter((f) => f && f !== '.' && f !== '..');

    return { workingDir, files };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    logger.error('ExecutorImages', 'Failed to probe image workspace', err as Error, { imageRef });
    throw new Error(`Failed to probe image workspace: ${msg}`);
  }
}
