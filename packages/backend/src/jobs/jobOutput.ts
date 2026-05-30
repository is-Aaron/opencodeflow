/**
 * Job 产出目录与文件操作
 *
 * 目录结构：workflows/{wfId}/jobs/{jobId}/
 * - context.md     backend 写入（节点 prompt + 抽取后的文本输出，供 response 生成）
 * - response.md    OpenCode 成功时写入（针对用户对话需求的回复）
 * - response-error.txt  OpenCode 失败时 backend 写入
 */

import fs from 'fs';
import path from 'path';

import { env } from '../config/env.js';
import logger from '../utils/logger.js';

import type { ExecutionResult, NodeExecutionResult } from '@workspace/shared/workflow';

const SAFE_ID = /^[a-zA-Z0-9_-]+$/;

function validateId(id: string, name: string): void {
  if (!SAFE_ID.test(id) || id.includes('..')) {
    throw new Error(`Invalid ${name}: ${id}`);
  }
}

/**
 * 从 OpenCode CLI 原始 stdout（NDJSON）中抽取 AI 文本输出
 * 解析 type=text 的 part.text，忽略 step_start、step_finish、tool_use 等元数据
 */
export function extractTextFromOpenCodeStdout(stdout: string): string {
  if (!stdout?.trim()) return '';
  const lines = stdout.split('\n');
  const texts: string[] = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      const json = JSON.parse(trimmed) as Record<string, unknown>;
      if (json.type !== 'text') continue;
      const part = json.part as Record<string, unknown> | undefined;
      const text = part?.text ? String(part.text).trim() : '';
      if (text) texts.push(text);
    } catch {
      // 非 JSON 行忽略
    }
  }
  return texts
    .join('\n\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** 递归从 NodeExecutionResult 抽取文本（含 Loop 的 iterationResults） */
function extractTextFromNodeResult(r: NodeExecutionResult): string {
  if (r.iterationResults && r.iterationResults.length > 0) {
    return r.iterationResults
      .map((ir) => extractTextFromNodeResult(ir as NodeExecutionResult))
      .filter(Boolean)
      .join('\n\n---\n\n');
  }
  return extractTextFromOpenCodeStdout(r.stdout ?? '');
}

/** 递归从 NodeExecutionResult 查找 prompt（含 Loop 内层 opencode 节点） */
function findPromptInNodeResult(r: NodeExecutionResult & { prompt?: string }): string {
  if (r.prompt) return r.prompt;
  if (r.iterationResults && r.iterationResults.length > 0) {
    for (const ir of r.iterationResults) {
      const p = findPromptInNodeResult(ir as NodeExecutionResult & { prompt?: string });
      if (p) return p;
    }
  }
  return '';
}

/** 节点上下文：prompt + 抽取后的文本输出 */
export interface NodeContextEntry {
  nodeId: string;
  prompt: string;
  output: string;
}

/** context.md 数据 */
export interface JobContextSchema {
  workflowName: string;
  userMessage?: string;
  nodes: NodeContextEntry[];
}

/**
 * 从 ExecutionResult 构建 context 结构（仅保留 prompt + 抽取文本）
 */
export function buildContextFromResult(
  workflowName: string,
  result: ExecutionResult,
  userMessage?: string
): JobContextSchema {
  const nodes: NodeContextEntry[] = [];

  for (const [nodeId, nodeResult] of result.context.nodeResults) {
    const nr = nodeResult as NodeExecutionResult & { prompt?: string };
    const prompt = findPromptInNodeResult(nr);
    const output = extractTextFromNodeResult(nr);

    // 仅保留有内容的节点（openCode 节点），过滤 start/condition 等
    if (!prompt && !output) continue;

    nodes.push({ nodeId, prompt, output });
  }

  const schema: JobContextSchema = { workflowName, nodes };
  if (userMessage != null && typeof userMessage === 'string' && userMessage.trim()) {
    schema.userMessage = userMessage.trim();
  }
  return schema;
}

/**
 * 将 context 写入 context.md（Markdown 格式，聚焦 prompt 与输出）
 */
export function writeContextMd(workflowId: string, jobId: string, data: JobContextSchema): string {
  const dir = ensureJobOutputDir(workflowId, jobId);
  const filePath = path.join(dir, 'context.md');

  const lines: string[] = ['# 工作流执行上下文', ''];

  if (data.userMessage) {
    lines.push('## 用户本次请求', '');
    lines.push(data.userMessage);
    lines.push('');
  }

  lines.push('## 节点执行', '');
  if (data.nodes.length === 0) {
    lines.push('（本次工作流无 OpenCode 节点执行或均无输出）', '');
  }
  for (const node of data.nodes) {
    lines.push(`### 节点 ${node.nodeId}`, '');
    lines.push('**提示词：**', '');
    lines.push(node.prompt || '（无）');
    lines.push('');
    lines.push('**输出：**', '');
    lines.push(node.output || '（无）');
    lines.push('');
  }

  fs.writeFileSync(filePath, lines.join('\n'), 'utf-8');
  logger.debug('JobOutput', 'Wrote context.md', { workflowId, jobId, filePath });
  return filePath;
}

/**
 * 获取 job 产出目录的宿主机路径
 */
export function getJobOutputDirPath(workflowId: string, jobId: string): string {
  validateId(workflowId, 'workflowId');
  validateId(jobId, 'jobId');
  const root = path.resolve(env.workflowWorkspacesBase);
  return path.join(root, 'workflows', workflowId, 'jobs', jobId);
}

/**
 * 获取 job 产出目录在 executor 容器内的路径
 * （/app/resources 挂载点下）
 */
export function getJobOutputContainerPath(workflowId: string, jobId: string): string {
  validateId(workflowId, 'workflowId');
  validateId(jobId, 'jobId');
  return path.posix.join('/app/resources', 'workflows', workflowId, 'jobs', jobId);
}

/**
 * 确保 job 产出目录存在
 */
export function ensureJobOutputDir(workflowId: string, jobId: string): string {
  const dir = getJobOutputDirPath(workflowId, jobId);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

/**
 * 确保 jobs 目录下有 .opencode/opencode.json，供 OpenCode 回复任务读取配置
 */
export function ensureOpenCodeConfigInJobOutput(workflowId: string, jobId: string): void {
  const candidates = [
    env.opencodeConfigSeedPath,
    path.join(process.cwd(), 'docker', 'opencode-config.json'),
    path.join(process.cwd(), '..', 'docker', 'opencode-config.json'),
  ];
  let seedPath: string | null = null;
  for (const p of candidates) {
    try {
      if (p && fs.existsSync(p)) {
        seedPath = p;
        break;
      }
    } catch {
      // ignore
    }
  }
  if (!seedPath) {
    logger.debug('JobOutput', 'OpenCode config seed not found, skip copying');
    return;
  }
  const dir = getJobOutputDirPath(workflowId, jobId);
  const opencodeDir = path.join(dir, '.opencode');
  const destPath = path.join(opencodeDir, 'opencode.json');
  try {
    fs.mkdirSync(opencodeDir, { recursive: true });
    if (fs.existsSync(destPath)) return;
    fs.copyFileSync(seedPath, destPath);
  } catch (err) {
    logger.warn('JobOutput', 'Failed to copy opencode.json to job output dir', {
      destPath,
      error: (err as Error).message,
    });
  }
}

/**
 * 写入 response-error.txt（OpenCode 失败时）
 */
export function writeResponseError(
  workflowId: string,
  jobId: string,
  errorMessage: string
): string {
  const dir = ensureJobOutputDir(workflowId, jobId);
  const filePath = path.join(dir, 'response-error.txt');
  fs.writeFileSync(filePath, errorMessage, 'utf-8');
  logger.debug('JobOutput', 'Wrote response-error.txt', { workflowId, jobId });
  return filePath;
}

/**
 * 读取 response.md（若存在）
 */
export function readResponse(workflowId: string, jobId: string): string | null {
  const filePath = path.join(getJobOutputDirPath(workflowId, jobId), 'response.md');
  try {
    if (fs.existsSync(filePath)) {
      return fs.readFileSync(filePath, 'utf-8');
    }
  } catch (err) {
    logger.warn('JobOutput', 'Failed to read response.md', { workflowId, jobId, err });
  }
  return null;
}

/**
 * 读取 response-error.txt（若存在）
 */
export function readResponseError(workflowId: string, jobId: string): string | null {
  const filePath = path.join(getJobOutputDirPath(workflowId, jobId), 'response-error.txt');
  try {
    if (fs.existsSync(filePath)) {
      return fs.readFileSync(filePath, 'utf-8');
    }
  } catch (err) {
    logger.warn('JobOutput', 'Failed to read response-error.txt', { workflowId, jobId, err });
  }
  return null;
}
