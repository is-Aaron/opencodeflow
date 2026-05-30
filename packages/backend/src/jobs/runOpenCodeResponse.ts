/**
 * Job 完成后调用 OpenCode CLI 生成 response.md
 *
 * - cwd = jobs/{jobId}/（容器内路径）
 * - prompt: 读取 context.md（节点 prompt + 抽取后的文本输出），结合用户对话需求生成回复
 * - OpenCode 成功时写入 response.md
 * - 失败时由调用方写入 response-error.txt
 */

import { getDefaultExecutionContainer } from '@workspace/shared/workflow';

import { resolveExecutorImageRef } from '../executorImages/index.js';
import logger from '../utils/logger.js';
import {
  getOrCreateExecutorContainer,
  executeInExecutorContainer,
} from '../workflow/DockerNodeExecutor.js';

import { getJobOutputContainerPath, ensureOpenCodeConfigInJobOutput } from './jobOutput.js';

import type { Workflow } from '@workspace/shared/workflow';

/** 有用户对话需求时：聚焦用户需求生成回复 */
const RESPONSE_PROMPT_WITH_USER = `请读取当前目录下的 context.md 文件，其中包含各 OpenCode 节点的提示词与文字输出。

用户本次对话需求：`;

/** 无用户对话需求时的 fallback：简要说明执行情况 */
const RESPONSE_PROMPT_FALLBACK = `请读取当前目录下的 context.md 文件，其中包含各 OpenCode 节点的提示词与文字输出。请根据内容，用一段自然语言对本次工作流执行进行简要说明，将内容写入 response.md。`;

/** 默认超时 2 分钟 */
const RESPONSE_TIMEOUT_MS = 2 * 60 * 1000;

/**
 * 调用 OpenCode CLI 生成 response.md
 *
 * @param options - 可选。options.userMessage 为用户调用时的对话内容，会作为 prompt 核心聚焦用户需求
 * @returns 成功时无返回值；失败时 throw
 */
export async function runOpenCodeResponse(
  workflow: Workflow,
  workflowId: string,
  jobId: string,
  apiKey: string,
  options?: { userMessage?: string }
): Promise<void> {
  ensureOpenCodeConfigInJobOutput(workflowId, jobId);

  let prompt: string;
  const userMessage = options?.userMessage;
  if (userMessage != null && typeof userMessage === 'string' && userMessage.trim()) {
    prompt = `${
      RESPONSE_PROMPT_WITH_USER
    }${userMessage.trim()}\n\n请紧密结合执行结果，针对用户的上述需求生成回复。将回复内容写入 response.md。`;
  } else {
    prompt = RESPONSE_PROMPT_FALLBACK;
  }

  const defaultContainer = getDefaultExecutionContainer(workflow);
  const executionContainerId = defaultContainer?.id ?? 'default';

  const imageRef = await resolveExecutorImageRef(defaultContainer?.executorImageId ?? undefined);
  const { container } = await getOrCreateExecutorContainer(imageRef, workflowId, {
    executionContainerId,
  });

  const cwd = getJobOutputContainerPath(workflowId, jobId);

  logger.info('JobResponse', 'Invoking OpenCode for response', {
    workflowId,
    jobId,
    cwd,
  });

  await executeInExecutorContainer(container, prompt, {
    apiKey,
    cwd,
    timeout: RESPONSE_TIMEOUT_MS,
    force: true,
  });

  logger.info('JobResponse', 'OpenCode response completed', { workflowId, jobId });
}
