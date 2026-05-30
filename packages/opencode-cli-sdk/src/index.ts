/**
 * OpenCode CLI SDK
 * TypeScript SDK for OpenCode CLI
 *
 * 提供完整的 OpenCode CLI 封装，包括：
 * - 提示词构建
 * - 文件引用
 * - 所有 CLI 参数支持
 * - 流式输出
 * - 批量处理
 * - 会话管理
 * - 图像分析
 * - 代码操作
 * - 自定义错误类型
 * - 可配置日志
 * - 取消执行功能
 */

import { createExecutor } from './cli-executor';
import { Operations } from './operations';
import { PromptBuilder } from './prompt-builder';
import * as utils from './utils';

import type { CliExecutor, ExecutionContext } from './cli-executor';
import type { Logger } from './logger';
import type { OpenCodeAgentOptions, OpenCodeCliResult, StreamHandler } from './types';

/**
 * OpenCode CLI SDK 主类
 */
export class OpenCodeCliSdk {
  private executor: CliExecutor;
  private operations: Operations;

  /**
   * 创建 SDK 实例
   *
   * @param apiKey - 可选的 API Key。如果不提供，将使用已登录的账号
   * @param verbose - 是否启用详细日志
   *
   * @example
   * // 使用已登录账号
   * const sdk = new OpenCodeCliSdk();
   *
   * @example
   * // 使用 API Key（本项目使用 MiniMax）
   * const sdk = new OpenCodeCliSdk(process.env.MINIMAX_API_KEY);
   *
   * @example
   * // 启用详细日志
   * const sdk = new OpenCodeCliSdk(undefined, true);
   */
  constructor(apiKey?: string, verbose: boolean = false) {
    this.executor = createExecutor(apiKey, verbose);
    this.operations = new Operations(this.executor);
  }

  /**
   * 设置 API Key
   */
  setApiKey(apiKey: string): void {
    this.executor.setDefaultApiKey(apiKey);
  }

  /**
   * 设置详细日志
   */
  setVerbose(verbose: boolean): void {
    this.executor.setVerbose(verbose);
  }

  /**
   * 设置自定义日志器
   */
  setLogger(logger: Logger): void {
    this.executor.setLogger(logger);
  }

  /**
   * 创建执行上下文，用于取消操作
   *
   * @example
   * const context = sdk.createExecutionContext();
   *
   * // 在另一个地方取消
   * setTimeout(() => context.cancel(), 5000);
   *
   * try {
   *   await sdk.executeStream('长时间任务', () => {}, {}, context);
   * } catch (error) {
   *   if (isCancellationError(error)) {
   *     console.log('操作已取消');
   *   }
   * }
   */
  createExecutionContext(): ExecutionContext {
    return this.executor.createExecutionContext();
  }

  /**
   * 流式执行命令（唯一执行入口，输出格式固定为 stream-json）
   */
  async executeStream(
    prompt: string,
    onStream: StreamHandler,
    options?: OpenCodeAgentOptions,
    context?: ExecutionContext
  ): Promise<OpenCodeCliResult> {
    return this.executor.executeStream(prompt, onStream, options, context);
  }

  /**
   * 列出会话
   * @deprecated 此方法在非交互式环境中不可靠
   */
  async listSessions(): Promise<string[]> {
    return this.executor.listSessions();
  }

  /**
   * 恢复会话
   */
  async resumeSession(
    sessionId?: string,
    additionalPrompt?: string,
    options?: OpenCodeAgentOptions,
    context?: ExecutionContext
  ): Promise<OpenCodeCliResult> {
    return this.executor.resumeSession(sessionId, additionalPrompt, options, context);
  }

  /**
   * 创建提示词构建器
   */
  createPromptBuilder(): PromptBuilder {
    return new PromptBuilder();
  }

  /**
   * 获取操作对象
   */
  get ops(): Operations {
    return this.operations;
  }

  /**
   * 检查 CLI 是否可用
   */
  static async checkAvailability() {
    return utils.checkCliAvailability();
  }

  /**
   * 检查登录状态
   *
   * @returns 登录状态信息
   *
   * @example
   * const status = await OpenCodeCliSdk.checkLoginStatus();
   * if (status.loggedIn) {
   *   console.log(`Logged in as: ${status.username}`);
   * }
   */
  static async checkLoginStatus() {
    return utils.checkLoginStatus();
  }

  /**
   * 验证 API Key
   */
  static async validateApiKey(apiKey: string) {
    return utils.validateApiKey(apiKey);
  }

  /**
   * 获取可用的 AI 模型列表（当前固定为 minimax/MiniMax-M2.7）
   * @param apiKey - 保留参数以兼容调用方，当前不参与筛选
   */
  static async getAvailableModels(apiKey?: string) {
    return utils.getAvailableModels(apiKey);
  }
}

// 导出所有类型
export * from './types';

// 导出提示词构建器
export { PromptBuilder } from './prompt-builder';
export * from './prompt-builder';

// 导出执行器
export { CliExecutor, ExecutionContext } from './cli-executor';

// 导出操作
export { Operations } from './operations';

// 导出工具函数
export * from './utils';

// 导出错误类型
export * from './errors';

// 导出模型映射
export { toOpenCodeModel } from './model-mapping';

// 导出日志接口
export * from './logger';

// 导出中间件系统
export {
  MiddlewareChain,
  loggingMiddleware,
  retryMiddleware,
  timeoutMiddleware,
  validationMiddleware,
  metricsMiddleware,
  createDefaultChain,
  composeMiddlewares,
} from './middleware';
export type {
  MiddlewareContext,
  Middleware,
  NextFunction,
  CoreExecutor,
  LoggingMiddlewareOptions,
  RetryMiddlewareOptions,
  TimeoutMiddlewareOptions,
  ValidationMiddlewareOptions,
  MetricsData,
} from './middleware';

// 导出插件系统
export {
  PluginManager,
  createPlugin,
  loggingPlugin,
  createMetricsPlugin,
  createRetryPlugin,
  createCachingPlugin,
  createRateLimitPlugin,
} from './plugins';
export type {
  Plugin,
  PluginHooks,
  PluginContext,
  PluginRegistrationOptions,
  RetryConfig,
} from './plugins';

// 默认导出
export default OpenCodeCliSdk;
