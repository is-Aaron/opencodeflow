/**
 * Utilities - OpenCode CLI
 * 工具函数集合
 */

import { exec } from 'child_process';
import { promisify } from 'util';

import { DEFAULT_MODEL } from '@workspace/shared';

import type { CliAvailability } from './types';

const execAsync = promisify(exec);

/**
 * 检查 OpenCode CLI 是否可用
 */
export async function checkCliAvailability(): Promise<CliAvailability> {
  try {
    const { stdout: whichOutput } = await execAsync('which opencode');
    const cliPath = whichOutput.trim();

    if (!cliPath) {
      return {
        available: false,
        error:
          'OpenCode CLI (opencode) not found in PATH. Install: curl -fsSL https://opencode.ai/install | bash',
      };
    }

    try {
      const { stdout: versionOutput } = await execAsync('opencode --version');
      const version = versionOutput.trim();

      return {
        available: true,
        version,
        path: cliPath,
      };
    } catch {
      return {
        available: true,
        path: cliPath,
      };
    }
  } catch (error) {
    return {
      available: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/**
 * 检查 OpenCode 认证状态
 */
export async function checkLoginStatus(): Promise<{
  loggedIn: boolean;
  username?: string;
  error?: string;
}> {
  try {
    const { stdout } = await execAsync('opencode auth list', { timeout: 10000 });
    const output = stdout.trim();

    if (output && output.length > 0) {
      const lines = output.split('\n').filter((l) => l.trim());
      const firstProvider = lines[0]?.split(/\s+/)[0];
      return {
        loggedIn: true,
        username: firstProvider,
      };
    }

    return {
      loggedIn: false,
      error: 'No providers configured. Run: opencode auth login',
    };
  } catch (error) {
    return {
      loggedIn: false,
      error: `Failed to check auth: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
}

/**
 * 获取可用的 AI 模型列表（当前仅支持 minimax/MiniMax-M2.7）
 */
export async function getAvailableModels(_apiKey?: string): Promise<string[]> {
  return [DEFAULT_MODEL];
}

/**
 * 验证 API Key（通过 opencode models minimax 检查是否可加载）
 */
export async function validateApiKey(apiKey: string): Promise<{
  valid: boolean;
  username?: string;
  error?: string;
}> {
  const env = { ...process.env, MINIMAX_API_KEY: apiKey };

  try {
    const { stdout } = await execAsync('opencode models minimax', {
      timeout: 15000,
      env: env as Record<string, string | undefined>,
    });

    if (stdout && stdout.trim().length > 0) {
      return { valid: true };
    }

    return { valid: false, error: 'No models returned' };
  } catch (error) {
    const err = error as { stderr?: string; message?: string };
    return {
      valid: false,
      error: err.stderr ?? err.message ?? String(error),
    };
  }
}

export function getFileExtension(filePath: string): string {
  const parts = filePath.split('.');
  return parts.length > 1 ? parts[parts.length - 1] : '';
}

export function getExtensionByLanguage(language: string): string {
  const extensions: Record<string, string> = {
    typescript: 'ts',
    javascript: 'js',
    python: 'py',
    java: 'java',
    cpp: 'cpp',
    'c++': 'cpp',
    c: 'c',
    go: 'go',
    rust: 'rs',
    php: 'php',
    ruby: 'rb',
    swift: 'swift',
    kotlin: 'kt',
    html: 'html',
    css: 'css',
    scss: 'scss',
    sass: 'sass',
    less: 'less',
    json: 'json',
    yaml: 'yml',
    yml: 'yml',
    xml: 'xml',
    markdown: 'md',
    md: 'md',
    sh: 'sh',
    bash: 'sh',
    shell: 'sh',
    sql: 'sql',
    jsx: 'jsx',
    tsx: 'tsx',
    vue: 'vue',
    svelte: 'svelte',
  };
  return extensions[language.toLowerCase()] || 'txt';
}

export function isImageFile(filePath: string): boolean {
  const imageExtensions = ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'svg', 'ico'];
  return imageExtensions.includes(getFileExtension(filePath).toLowerCase());
}

export function isMediaFile(filePath: string): boolean {
  const mediaExtensions = [
    'jpg',
    'jpeg',
    'png',
    'gif',
    'bmp',
    'webp',
    'svg',
    'ico',
    'mp4',
    'avi',
    'mov',
    'wmv',
    'flv',
    'webm',
    'mkv',
    'mp3',
    'wav',
    'ogg',
    'flac',
    'aac',
    'm4a',
  ];
  return mediaExtensions.includes(getFileExtension(filePath).toLowerCase());
}

export function formatDuration(milliseconds: number): string {
  if (milliseconds < 1000) return `${milliseconds}ms`;
  if (milliseconds < 60000) return `${(milliseconds / 1000).toFixed(2)}s`;
  const minutes = Math.floor(milliseconds / 60000);
  const seconds = ((milliseconds % 60000) / 1000).toFixed(0);
  return `${minutes}m ${seconds}s`;
}

export function safeParseJson<T = unknown>(jsonString: string): T | null {
  try {
    return JSON.parse(jsonString);
  } catch {
    return null;
  }
}

export function extractErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  return 'Unknown error';
}

export function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function retry<T>(
  fn: () => Promise<T>,
  options: { maxAttempts?: number; delayMs?: number; backoff?: boolean } = {}
): Promise<T> {
  const { maxAttempts = 3, delayMs = 1000, backoff = true } = options;
  let lastError: Error | undefined;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      if (attempt < maxAttempts) {
        await delay(backoff ? delayMs * attempt : delayMs);
      }
    }
  }

  throw lastError || new Error('Retry failed');
}

export function chunk<T>(array: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < array.length; i += size) {
    chunks.push(array.slice(i, i + size));
  }
  return chunks;
}
