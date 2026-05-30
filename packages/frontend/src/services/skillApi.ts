/**
 * Skill API 服务
 *
 * 提供与后端 Skill API 交互的方法。
 */

import { getApiBaseUrl } from '../config/env';

import type { Skill } from '@workspace/shared';

const API_BASE_URL = getApiBaseUrl();

// =============================================================================
// Types
// =============================================================================

/**
 * Skill 列表项（摘要，不含完整文件列表）
 */
export interface SkillSummary {
  id: string;
  name: string;
  description: string;
  fileCount: number;
  publishedAt: string;
  updatedAt: string;
}

/**
 * Skill 详情（与后端 Skill 类型一致）
 */
export type SkillDetail = Skill;

// =============================================================================
// Error Handling
// =============================================================================

class SkillApiError extends Error {
  public readonly statusCode: number;

  constructor(message: string, statusCode: number) {
    super(message);
    this.name = 'SkillApiError';
    this.statusCode = statusCode;
  }
}

async function handleResponseError(response: Response): Promise<never> {
  let errorMessage = 'Skill API request failed';

  try {
    const error = await response.json();
    errorMessage = error?.error?.message || error?.message || errorMessage;
  } catch {
    errorMessage = `HTTP ${response.status}: ${response.statusText}`;
  }

  throw new SkillApiError(errorMessage, response.status);
}

// =============================================================================
// API Methods
// =============================================================================

/**
 * 获取所有 Skill 列表
 */
export async function getSkills(
  signal?: AbortSignal
): Promise<{ skills: SkillSummary[]; count: number; basePath: string }> {
  const response = await fetch(`${API_BASE_URL}/skills`, {
    method: 'GET',
    signal,
  });

  if (!response.ok) {
    await handleResponseError(response);
  }

  const result = await response.json();
  return {
    skills: result.skills || [],
    count: result.count || 0,
    basePath: result.basePath || '',
  };
}

/**
 * 获取单个 Skill 详情
 */
export async function getSkill(id: string, signal?: AbortSignal): Promise<SkillDetail> {
  const response = await fetch(`${API_BASE_URL}/skills/${encodeURIComponent(id)}`, {
    method: 'GET',
    signal,
  });

  if (!response.ok) {
    await handleResponseError(response);
  }

  const result = await response.json();
  return result.skill;
}

/**
 * 获取 Skill 中某个文件的内容
 */
export async function getSkillFileContent(
  id: string,
  filePath: string,
  signal?: AbortSignal
): Promise<string> {
  const response = await fetch(
    `${API_BASE_URL}/skills/${encodeURIComponent(id)}/file?path=${encodeURIComponent(filePath)}`,
    { method: 'GET', signal }
  );

  if (!response.ok) {
    await handleResponseError(response);
  }

  const result = await response.json();
  return result.content;
}

/**
 * 上传新的 Skill
 *
 * @param files 文件列表，每个包含 File 对象和相对路径
 */
export async function uploadSkill(
  files: Array<{ file: File; relativePath: string }>,
  signal?: AbortSignal
): Promise<SkillDetail> {
  const formData = new FormData();
  const paths: string[] = [];

  for (const { file, relativePath } of files) {
    formData.append('files', file);
    paths.push(relativePath);
  }
  formData.append('paths', JSON.stringify(paths));

  const response = await fetch(`${API_BASE_URL}/skills`, {
    method: 'POST',
    body: formData,
    signal,
  });

  if (!response.ok) {
    await handleResponseError(response);
  }

  const result = await response.json();
  return result.skill;
}

/**
 * 删除 Skill
 */
export async function deleteSkill(id: string, signal?: AbortSignal): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/skills/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    signal,
  });

  if (!response.ok) {
    await handleResponseError(response);
  }
}
