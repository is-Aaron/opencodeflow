/**
 * SDK Middleware System
 *
 * Provides a middleware pipeline for request/response processing.
 * Supports logging, retry, caching, and custom middleware.
 *
 * @module middleware
 *
 * @example
 * import { MiddlewareChain, loggingMiddleware, retryMiddleware } from './middleware';
 *
 * const chain = new MiddlewareChain();
 * chain.use(loggingMiddleware());
 * chain.use(retryMiddleware({ maxRetries: 3 }));
 *
 * const result = await chain.execute('Hello', {}, async (ctx) => {
 *   return await sdk.executeStream(ctx.prompt, () => {}, ctx.options);
 * });
 */

import { toOpenCodeModel } from './model-mapping';

import type { OpenCodeAgentOptions, OpenCodeCliResult } from './types.js';

// =============================================================================
// Types
// =============================================================================

/**
 * Middleware context - data passed through the middleware chain
 */
export interface MiddlewareContext {
  /** The prompt being executed */
  prompt: string;

  /** Execution options */
  options: OpenCodeAgentOptions;

  /** Result (populated after execution) */
  result?: OpenCodeCliResult;

  /** Error (if any) */
  error?: Error;

  /** Start time */
  startTime: number;

  /** Custom metadata */
  metadata: Record<string, unknown>;
}

/**
 * Next function to call the next middleware
 */
export type NextFunction = () => Promise<void>;

/**
 * Middleware function signature
 */
export type Middleware = (context: MiddlewareContext, next: NextFunction) => Promise<void>;

/**
 * Core execution function
 */
export type CoreExecutor = (context: MiddlewareContext) => Promise<OpenCodeCliResult>;

// =============================================================================
// Middleware Chain
// =============================================================================

/**
 * Middleware chain manager
 */
export class MiddlewareChain {
  private middlewares: Middleware[] = [];

  /**
   * Add middleware to the chain
   *
   * @param middleware - Middleware function to add
   * @returns This chain for chaining
   */
  use(middleware: Middleware): this {
    this.middlewares.push(middleware);
    return this;
  }

  /**
   * Execute the middleware chain with a core executor
   *
   * @param prompt - The prompt to execute
   * @param options - Execution options
   * @param executor - Core execution function
   * @returns Execution result
   */
  async execute(
    prompt: string,
    options: OpenCodeAgentOptions,
    executor: CoreExecutor
  ): Promise<OpenCodeCliResult> {
    const context: MiddlewareContext = {
      prompt,
      options,
      startTime: Date.now(),
      metadata: {},
    };

    // Create the execution chain
    let index = 0;

    const next: NextFunction = async () => {
      if (index < this.middlewares.length) {
        // Execute next middleware
        const middleware = this.middlewares[index];
        index++;
        if (middleware) {
          await middleware(context, next);
        }
      } else {
        // End of middleware chain - execute core function
        try {
          context.result = await executor(context);
        } catch (error) {
          context.error = error instanceof Error ? error : new Error(String(error));
          throw error;
        }
      }
    };

    await next();

    if (context.error) {
      throw context.error;
    }

    if (!context.result) {
      throw new Error('No result from execution');
    }

    return context.result;
  }

  /**
   * Get the number of middlewares in the chain
   */
  get length(): number {
    return this.middlewares.length;
  }

  /**
   * Clear all middlewares
   */
  clear(): void {
    this.middlewares = [];
  }
}

// =============================================================================
// Built-in Middlewares
// =============================================================================

/**
 * Logging middleware options
 */
export interface LoggingMiddlewareOptions {
  /** Log function for info level */
  logInfo?: (message: string, data?: Record<string, unknown>) => void;
  /** Log function for error level */
  logError?: (message: string, error?: Error, data?: Record<string, unknown>) => void;
  /** Whether to log request details */
  logRequest?: boolean;
  /** Whether to log response details */
  logResponse?: boolean;
}

/**
 * Create a logging middleware
 *
 * @param options - Logging options
 * @returns Middleware function
 */
export function loggingMiddleware(options: LoggingMiddlewareOptions = {}): Middleware {
  const {
    logInfo = console.info,
    logError = console.error,
    logRequest = true,
    logResponse = true,
  } = options;

  return async (context, next) => {
    const requestId = `req_${Date.now().toString(36)}`;
    context.metadata['requestId'] = requestId;

    if (logRequest) {
      logInfo('[SDK] Request started', {
        requestId,
        promptLength: context.prompt.length,
        model: toOpenCodeModel(context.options.model),
        hasSessionId: !!context.options.sessionId,
      });
    }

    try {
      await next();

      if (logResponse && context.result) {
        const duration = Date.now() - context.startTime;
        logInfo('[SDK] Request completed', {
          requestId,
          duration: `${duration}ms`,
          success: context.result.success,
          exitCode: context.result.exitCode,
          hasSessionId: !!context.result.sessionId,
        });
      }
    } catch (error) {
      const duration = Date.now() - context.startTime;
      logError('[SDK] Request failed', error instanceof Error ? error : new Error(String(error)), {
        requestId,
        duration: `${duration}ms`,
      });
      throw error;
    }
  };
}

/**
 * Retry middleware options
 */
export interface RetryMiddlewareOptions {
  /** Maximum number of retries */
  maxRetries?: number;
  /** Delay between retries in ms */
  retryDelay?: number;
  /** Whether to use exponential backoff */
  exponentialBackoff?: boolean;
  /** Maximum delay for exponential backoff */
  maxDelay?: number;
  /** Function to determine if error is retryable */
  isRetryable?: (error: Error) => boolean;
  /** Callback on retry */
  onRetry?: (attempt: number, error: Error) => void;
}

/**
 * Create a retry middleware
 *
 * @param options - Retry options
 * @returns Middleware function
 */
export function retryMiddleware(options: RetryMiddlewareOptions = {}): Middleware {
  const {
    maxRetries = 3,
    retryDelay = 1000,
    exponentialBackoff = true,
    maxDelay = 30000,
    isRetryable = () => true,
    onRetry,
  } = options;

  return async (context, next) => {
    let lastError: Error | undefined;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        await next();
        return; // Success, exit
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));

        if (attempt === maxRetries || !isRetryable(lastError)) {
          throw lastError;
        }

        // Calculate delay
        let delay = retryDelay;
        if (exponentialBackoff) {
          delay = Math.min(retryDelay * Math.pow(2, attempt), maxDelay);
        }

        // Add jitter (±10%)
        delay = delay * (0.9 + Math.random() * 0.2);

        onRetry?.(attempt + 1, lastError);

        // Wait before retry
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }

    if (lastError) {
      throw lastError;
    }
  };
}

/**
 * Timeout middleware options
 */
export interface TimeoutMiddlewareOptions {
  /** Timeout in milliseconds */
  timeoutMs: number;
  /** Error message on timeout */
  message?: string;
}

/**
 * Create a timeout middleware
 *
 * @param options - Timeout options
 * @returns Middleware function
 */
export function timeoutMiddleware(options: TimeoutMiddlewareOptions): Middleware {
  const { timeoutMs, message = 'Operation timed out' } = options;

  return async (context, next) => {
    const timeoutPromise = new Promise<never>((_, reject) => {
      setTimeout(() => reject(new Error(message)), timeoutMs);
    });

    await Promise.race([next(), timeoutPromise]);
  };
}

/**
 * Validation middleware options
 */
export interface ValidationMiddlewareOptions {
  /** Minimum prompt length */
  minPromptLength?: number;
  /** Maximum prompt length */
  maxPromptLength?: number;
  /** Required options */
  requiredOptions?: (keyof OpenCodeAgentOptions)[];
}

/**
 * Create a validation middleware
 *
 * @param options - Validation options
 * @returns Middleware function
 */
export function validationMiddleware(options: ValidationMiddlewareOptions = {}): Middleware {
  const { minPromptLength = 1, maxPromptLength = 100000, requiredOptions = [] } = options;

  return async (context, next) => {
    // Validate prompt
    if (context.prompt.length < minPromptLength) {
      throw new Error(`Prompt must be at least ${minPromptLength} characters`);
    }

    if (context.prompt.length > maxPromptLength) {
      throw new Error(`Prompt must not exceed ${maxPromptLength} characters`);
    }

    // Validate required options
    for (const option of requiredOptions) {
      if (context.options[option] === undefined) {
        throw new Error(`Missing required option: ${option}`);
      }
    }

    await next();
  };
}

/**
 * Metrics middleware - collects execution metrics
 */
export interface MetricsData {
  totalRequests: number;
  successfulRequests: number;
  failedRequests: number;
  totalDuration: number;
  averageDuration: number;
}

/**
 * Create a metrics collection middleware
 *
 * @param metricsRef - Reference object to store metrics
 * @returns Middleware function
 */
export function metricsMiddleware(metricsRef: { current: MetricsData }): Middleware {
  return async (context, next) => {
    metricsRef.current.totalRequests++;

    try {
      await next();
      metricsRef.current.successfulRequests++;
    } catch (error) {
      metricsRef.current.failedRequests++;
      throw error;
    } finally {
      const duration = Date.now() - context.startTime;
      metricsRef.current.totalDuration += duration;
      metricsRef.current.averageDuration =
        metricsRef.current.totalDuration / metricsRef.current.totalRequests;
    }
  };
}

// =============================================================================
// Convenience Functions
// =============================================================================

/**
 * Create a middleware chain with common middlewares
 *
 * @returns Pre-configured middleware chain
 */
export function createDefaultChain(): MiddlewareChain {
  return new MiddlewareChain()
    .use(loggingMiddleware())
    .use(validationMiddleware())
    .use(retryMiddleware({ maxRetries: 2 }));
}

/**
 * Compose multiple middlewares into one
 *
 * @param middlewares - Middlewares to compose
 * @returns Composed middleware
 */
export function composeMiddlewares(...middlewares: Middleware[]): Middleware {
  return async (context, next) => {
    let index = 0;

    const composed: NextFunction = async () => {
      if (index < middlewares.length) {
        const middleware = middlewares[index];
        index++;
        if (middleware) {
          await middleware(context, composed);
        }
      } else {
        await next();
      }
    };

    await composed();
  };
}

export default MiddlewareChain;
