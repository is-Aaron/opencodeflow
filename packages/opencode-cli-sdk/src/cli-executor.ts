/**
 * CLI Executor
 * 核心执行器，负责调用 OpenCode CLI 并处理结果
 */

import { spawn, exec } from 'child_process';
import path from 'path';
import { promisify } from 'util';

import { OPENCODE_CLI_TIMEOUT } from '@workspace/shared';

import {
  AuthenticationError,
  TimeoutError,
  CancellationError,
  ExecutionError,
  TtyRequiredError,
} from './errors';
import { ConsoleLogger, NoopLogger } from './logger';
import { toOpenCodeModel } from './model-mapping';

import type { Logger } from './logger';
import type {
  OpenCodeAgentOptions,
  OpenCodeCliResult,
  StreamHandler,
  SimpleStreamHandler,
  FullStreamHandler,
} from './types';
import type { ChildProcess } from 'child_process';

const execAsync = promisify(exec);

/**
 * 执行上下文，用于管理进程生命周期
 */
export interface ExecutionContext {
  /** 取消执行的方法 */
  cancel: () => void;
  /** 是否已取消 */
  cancelled: boolean;
  /** 子进程引用 */
  process?: ChildProcess;
}

/**
 * CLI 命令执行器类（OpenCode）
 */
export class CliExecutor {
  private defaultApiKey?: string;
  private logger: Logger;
  private authChecked: boolean = false;
  private isAuthenticated: boolean = false;

  constructor(defaultApiKey?: string, verbose: boolean = false) {
    this.defaultApiKey = defaultApiKey;
    this.logger = verbose ? new ConsoleLogger() : new NoopLogger();
  }

  /**
   * 设置默认 API Key
   */
  setDefaultApiKey(apiKey: string): void {
    this.defaultApiKey = apiKey;
  }

  /**
   * 设置详细日志模式
   */
  setVerbose(verbose: boolean): void {
    this.logger = verbose ? new ConsoleLogger() : new NoopLogger();
  }

  /**
   * 设置自定义日志器
   */
  setLogger(logger: Logger): void {
    this.logger = logger;
  }

  /**
   * 检查认证状态（API Key 或 opencode auth）
   */
  private async ensureAuthentication(options: OpenCodeAgentOptions = {}): Promise<void> {
    const apiKey = options.apiKey || this.defaultApiKey;

    if (apiKey) {
      this.logger.debug('Using provided API Key');
      return;
    }

    if (!this.authChecked) {
      try {
        const { stdout } = await execAsync('opencode auth list', { timeout: 5000 });
        this.isAuthenticated = stdout.trim().length > 0;
        this.authChecked = true;
        this.logger.debug(`Auth status: ${this.isAuthenticated ? 'Configured' : 'Not configured'}`);
      } catch {
        this.authChecked = true;
        this.isAuthenticated = false;
      }
    }

    if (!this.isAuthenticated) {
      throw new AuthenticationError(
        'Authentication required. Please either:\n' +
          '  1. Run: opencode auth login\n' +
          '  2. Or provide API Key: new OpenCodeCliSdk(apiKey)'
      );
    }
  }

  /**
   * 创建执行上下文
   */
  createExecutionContext(): ExecutionContext {
    const context: ExecutionContext = {
      cancelled: false,
      cancel: () => {
        context.cancelled = true;
        if (context.process) {
          context.process.kill('SIGTERM');
        }
      },
    };
    return context;
  }

  /**
   * 流式执行命令（输出格式 json）
   */
  async executeStream(
    prompt: string,
    onStream: StreamHandler,
    options: OpenCodeAgentOptions = {},
    context?: ExecutionContext
  ): Promise<OpenCodeCliResult> {
    await this.ensureAuthentication(options);

    if (context?.cancelled) {
      throw new CancellationError();
    }

    const startTime = Date.now();
    const args = this.buildCommandArgs(prompt, options);
    const env = this.buildEnvironment(options);
    const cwd = path.resolve(options.cwd || process.cwd());

    const isSimpleHandler = (handler: StreamHandler): handler is SimpleStreamHandler =>
      handler.length === 1;

    return new Promise((resolve, reject) => {
      const childProcess = spawn('opencode', args, {
        cwd,
        env,
        stdio: ['pipe', 'pipe', 'pipe'],
      });

      if (context) {
        context.process = childProcess;
      }

      if (childProcess.stdin) {
        childProcess.stdin.end();
      }

      let stdout = '';
      let stderr = '';

      if (!isSimpleHandler(onStream)) {
        (onStream as FullStreamHandler)({ type: 'start', timestamp: new Date() });
      }

      childProcess.stdout.on('data', async (data) => {
        const output = data.toString();
        stdout += output;

        if (isSimpleHandler(onStream)) {
          await onStream(output);
        } else {
          await (onStream as FullStreamHandler)({
            type: 'chunk',
            data: output,
            timestamp: new Date(),
          });
        }
      });

      childProcess.stderr.on('data', (data) => {
        stderr += data.toString();
      });

      const timeout = options.timeout || OPENCODE_CLI_TIMEOUT.DEFAULT_MS;
      const timeoutId = setTimeout(() => {
        childProcess.kill('SIGTERM');
        reject(new TimeoutError(timeout));
      }, timeout);

      childProcess.on('close', async (code) => {
        clearTimeout(timeoutId);
        const duration = Date.now() - startTime;

        if (context?.cancelled) {
          reject(new CancellationError());
          return;
        }

        const result: OpenCodeCliResult = {
          success: code === 0,
          stdout: stdout.trim(),
          stderr: stderr.trim(),
          exitCode: code || 0,
          duration,
          modifiedFiles: this.extractModifiedFiles(stdout),
          sessionId: this.extractSessionId(stdout),
        };

        if (code !== 0) {
          result.error = stderr || `Process exited with code ${code}`;
          if (!isSimpleHandler(onStream)) {
            await (onStream as FullStreamHandler)({
              type: 'error',
              data: result.error,
              timestamp: new Date(),
            });
          }
        } else {
          if (!isSimpleHandler(onStream)) {
            await (onStream as FullStreamHandler)({
              type: 'end',
              data: result,
              timestamp: new Date(),
            });
          }
        }

        resolve(result);
      });

      childProcess.on('error', async (error) => {
        clearTimeout(timeoutId);
        const detail =
          (error as Error & { code?: string }).code === 'ENOENT'
            ? `Failed to spawn OpenCode CLI: ${error.message} (cwd: ${cwd}). ` +
              'Ensure "opencode" is in PATH. Install: curl -fsSL https://opencode.ai/install | bash'
            : `Failed to spawn OpenCode CLI: ${error.message}`;
        if (!isSimpleHandler(onStream)) {
          await (onStream as FullStreamHandler)({
            type: 'error',
            data: detail,
            timestamp: new Date(),
          });
        }
        reject(new ExecutionError(detail, 1, stdout, stderr, error));
      });
    });
  }

  /**
   * 列出会话（OpenCode session list）
   */
  async listSessions(): Promise<string[]> {
    if (!process.stdin.isTTY) {
      throw new TtyRequiredError(
        'listSessions() requires an interactive terminal (TTY).\n' +
          'In non-interactive environments, use resumeSession(sessionId) with a known session ID.'
      );
    }

    try {
      const { stdout } = await execAsync('opencode session list --format json', { timeout: 10000 });
      const parsed = JSON.parse(stdout.trim());
      const sessions = Array.isArray(parsed) ? parsed : [];
      return sessions
        .map((s: { id?: string }) => s.id)
        .filter((id): id is string => typeof id === 'string');
    } catch {
      try {
        const { stdout } = await execAsync('opencode session list', { timeout: 10000 });
        return stdout
          .trim()
          .split('\n')
          .filter((line) => line.trim().length > 0);
      } catch (error) {
        const err = error as { stderr?: string; message?: string };
        throw new ExecutionError(
          `Failed to list sessions: ${err.message ?? String(error)}`,
          1,
          '',
          err.stderr ?? ''
        );
      }
    }
  }

  /**
   * 恢复会话
   */
  async resumeSession(
    sessionId?: string,
    additionalPrompt?: string,
    options: OpenCodeAgentOptions = {},
    context?: ExecutionContext
  ): Promise<OpenCodeCliResult> {
    const resumeOptions = {
      ...options,
      sessionId: sessionId || options.sessionId,
      resumeLatest: !sessionId && !options.sessionId,
    };

    return this.executeStream(additionalPrompt || '', () => {}, resumeOptions, context);
  }

  /**
   * 构建 OpenCode run 命令参数
   * @see https://opencode.ai/docs/cli 官方 run 命令：--model, --format, --session, --agent
   */
  private buildCommandArgs(prompt: string, options: OpenCodeAgentOptions): string[] {
    const args: string[] = ['run'];

    const model = toOpenCodeModel(options.model);
    args.push('--model', model);

    args.push('--format', 'json');

    if (options.mode === 'plan' || options.mode === 'ask') {
      args.push('--agent', 'plan');
    }

    if (options.sessionId || options.resumeSessionId) {
      const sid = (options.sessionId || options.resumeSessionId) ?? '';
      if (sid) args.push('--session', sid);
    } else if (options.resumeLatest) {
      args.push('--continue');
    }

    if (prompt) {
      args.push(prompt);
    }

    return args;
  }

  /**
   * 构建环境变量（包含 API Key；当前仅 MiniMax / MINIMAX_API_KEY）
   */
  private buildEnvironment(options: OpenCodeAgentOptions): Record<string, string> {
    const apiKey = options.apiKey || this.defaultApiKey;

    const env: Record<string, string> = {
      ...(process.env as Record<string, string>),
      ...options.env,
    };

    if (apiKey) {
      env.MINIMAX_API_KEY = apiKey;
    }

    return env;
  }

  private extractModifiedFiles(output: string): string[] {
    const files: string[] = [];
    const patterns = [
      /Modified:\s+(.+)/gi,
      /Updated:\s+(.+)/gi,
      /Created:\s+(.+)/gi,
      /Edited:\s+(.+)/gi,
      /"path"\s*:\s*"([^"]+)"/g,
    ];

    for (const pattern of patterns) {
      const matches = output.matchAll(pattern);
      for (const match of matches) {
        if (match[1] && !match[1].includes('{')) {
          files.push(match[1].trim());
        }
      }
    }

    return [...new Set(files)];
  }

  private extractSessionId(output: string): string | undefined {
    // OpenCode stream format (step_start, text, step_finish) uses sessionID
    const sessionIdMatch = output.match(/"sessionID"\s*:\s*"([^"]+)"/);
    if (sessionIdMatch?.[1]) return sessionIdMatch[1];

    const jsonMatch = output.match(/"session_id"\s*:\s*"([^"]+)"/);
    if (jsonMatch?.[1]) return jsonMatch[1];

    const sessionMatch = output.match(/"id"\s*:\s*"([^"]+)"/);
    if (sessionMatch?.[1]) return sessionMatch[1];

    const textMatch = output.match(/Session ID:\s*([a-zA-Z0-9-_]+)/i);
    if (textMatch?.[1]) return textMatch[1];

    return undefined;
  }
}

/**
 * 创建默认执行器实例
 */
export function createExecutor(apiKey?: string, verbose: boolean = false): CliExecutor {
  return new CliExecutor(apiKey, verbose);
}
