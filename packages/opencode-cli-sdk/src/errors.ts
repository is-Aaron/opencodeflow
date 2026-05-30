/**
 * OpenCode CLI SDK 自定义错误类型
 * 提供更精确的错误分类，便于错误处理和调试
 */

/**
 * SDK 基础错误类
 */
export class OpenCodeSdkError extends Error {
  public readonly code: string;
  public readonly cause?: Error;

  constructor(message: string, code: string, cause?: Error) {
    super(message);
    this.name = 'OpenCodeSdkError';
    this.code = code;
    this.cause = cause;

    // 确保原型链正确
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

/**
 * 认证错误 - 未登录或 API Key 无效
 */
export class AuthenticationError extends OpenCodeSdkError {
  constructor(message: string, cause?: Error) {
    super(message, 'AUTH_ERROR', cause);
    this.name = 'AuthenticationError';
  }
}

/**
 * CLI 不可用错误 - opencode 命令未安装或不在 PATH 中
 */
export class CliNotFoundError extends OpenCodeSdkError {
  constructor(message: string = 'OpenCode CLI (opencode) not found in PATH', cause?: Error) {
    super(message, 'CLI_NOT_FOUND', cause);
    this.name = 'CliNotFoundError';
  }
}

/**
 * 执行错误 - 命令执行失败
 */
export class ExecutionError extends OpenCodeSdkError {
  public readonly exitCode: number;
  public readonly stdout: string;
  public readonly stderr: string;

  constructor(
    message: string,
    exitCode: number,
    stdout: string = '',
    stderr: string = '',
    cause?: Error
  ) {
    super(message, 'EXECUTION_ERROR', cause);
    this.name = 'ExecutionError';
    this.exitCode = exitCode;
    this.stdout = stdout;
    this.stderr = stderr;
  }
}

/**
 * 超时错误 - 命令执行超时
 */
export class TimeoutError extends OpenCodeSdkError {
  public readonly timeoutMs: number;

  constructor(timeoutMs: number, cause?: Error) {
    super(`Command execution timeout after ${timeoutMs}ms`, 'TIMEOUT_ERROR', cause);
    this.name = 'TimeoutError';
    this.timeoutMs = timeoutMs;
  }
}

/**
 * 取消错误 - 用户取消了操作
 */
export class CancellationError extends OpenCodeSdkError {
  constructor(message: string = 'Operation was cancelled', cause?: Error) {
    super(message, 'CANCELLED', cause);
    this.name = 'CancellationError';
  }
}

/**
 * 解析错误 - JSON 解析失败
 */
export class ParseError extends OpenCodeSdkError {
  public readonly rawOutput: string;

  constructor(message: string, rawOutput: string, cause?: Error) {
    super(message, 'PARSE_ERROR', cause);
    this.name = 'ParseError';
    this.rawOutput = rawOutput;
  }
}

/**
 * 验证错误 - 参数验证失败
 */
export class ValidationError extends OpenCodeSdkError {
  public readonly field?: string;

  constructor(message: string, field?: string, cause?: Error) {
    super(message, 'VALIDATION_ERROR', cause);
    this.name = 'ValidationError';
    this.field = field;
  }
}

/**
 * TTY 需求错误 - 需要交互式终端
 */
export class TtyRequiredError extends OpenCodeSdkError {
  constructor(
    message: string = 'This operation requires an interactive terminal (TTY)',
    cause?: Error
  ) {
    super(message, 'TTY_REQUIRED', cause);
    this.name = 'TtyRequiredError';
  }
}

/**
 * 检查错误是否为 SDK 错误
 */
export function isOpenCodeSdkError(error: unknown): error is OpenCodeSdkError {
  return error instanceof OpenCodeSdkError;
}

/**
 * 检查错误是否为认证错误
 */
export function isAuthenticationError(error: unknown): error is AuthenticationError {
  return error instanceof AuthenticationError;
}

/**
 * 检查错误是否为超时错误
 */
export function isTimeoutError(error: unknown): error is TimeoutError {
  return error instanceof TimeoutError;
}

/**
 * 检查错误是否为取消错误
 */
export function isCancellationError(error: unknown): error is CancellationError {
  return error instanceof CancellationError;
}
