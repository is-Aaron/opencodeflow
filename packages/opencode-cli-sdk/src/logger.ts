/**
 * OpenCode CLI SDK 日志接口
 * 支持自定义日志器，便于集成到不同的日志系统
 */

/**
 * 日志级别
 */
export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

/**
 * 日志器接口
 */
export interface Logger {
  debug(message: string, ...args: unknown[]): void;
  info(message: string, ...args: unknown[]): void;
  warn(message: string, ...args: unknown[]): void;
  error(message: string, ...args: unknown[]): void;
}

/**
 * 默认控制台日志器
 */
export class ConsoleLogger implements Logger {
  private prefix: string;
  private enabled: boolean;

  constructor(prefix: string = '[OpenCode CLI SDK]', enabled: boolean = true) {
    this.prefix = prefix;
    this.enabled = enabled;
  }

  /**
   * 启用/禁用日志
   */
  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  debug(message: string, ...args: unknown[]): void {
    if (this.enabled) {
      console.info(`${this.prefix} ${message}`, ...args);
    }
  }

  info(message: string, ...args: unknown[]): void {
    if (this.enabled) {
      console.info(`${this.prefix} ${message}`, ...args);
    }
  }

  warn(message: string, ...args: unknown[]): void {
    if (this.enabled) {
      console.warn(`${this.prefix} ${message}`, ...args);
    }
  }

  error(message: string, ...args: unknown[]): void {
    if (this.enabled) {
      console.error(`${this.prefix} ${message}`, ...args);
    }
  }
}

/**
 * 空日志器（不输出任何日志）
 */
export class NoopLogger implements Logger {
  debug(_message: string, ..._args: unknown[]): void {
    void _message;
    void _args;
  }

  info(_message: string, ..._args: unknown[]): void {
    void _message;
    void _args;
  }

  warn(_message: string, ..._args: unknown[]): void {
    void _message;
    void _args;
  }

  error(_message: string, ..._args: unknown[]): void {
    void _message;
    void _args;
  }
}

/**
 * 全局日志器实例
 */
let globalLogger: Logger = new NoopLogger();

/**
 * 获取全局日志器
 */
export function getLogger(): Logger {
  return globalLogger;
}

/**
 * 设置全局日志器
 */
export function setLogger(logger: Logger): void {
  globalLogger = logger;
}

/**
 * 创建控制台日志器
 */
export function createConsoleLogger(enabled: boolean = true): ConsoleLogger {
  return new ConsoleLogger('[OpenCode CLI SDK]', enabled);
}
