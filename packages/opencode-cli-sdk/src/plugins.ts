/**
 * SDK Plugin System
 *
 * Provides extensibility through a plugin architecture.
 * Plugins can add new functionality, modify behavior, and react to events.
 *
 * @module plugins
 *
 * @example
 * import { PluginManager, createPlugin } from './plugins';
 *
 * const myPlugin = createPlugin({
 *   name: 'my-plugin',
 *   version: '1.0.0',
 *   install: (sdk) => {
 *     // Add new methods or modify behavior
 *     sdk.addMethod('myMethod', () => 'Hello');
 *   },
 * });
 *
 * const pluginManager = new PluginManager();
 * pluginManager.register(myPlugin);
 */

import { toOpenCodeModel } from './model-mapping';

import type { OpenCodeCliSdk } from './index.js';
import type { OpenCodeAgentOptions, OpenCodeCliResult } from './types.js';

// =============================================================================
// Types
// =============================================================================

/**
 * Plugin lifecycle hooks
 */
export interface PluginHooks {
  /** Called before each execution */
  beforeExecute?: (prompt: string, options: OpenCodeAgentOptions) => void | Promise<void>;

  /** Called after each execution */
  afterExecute?: (
    prompt: string,
    options: OpenCodeAgentOptions,
    result: OpenCodeCliResult
  ) => void | Promise<void>;

  /** Called on execution error */
  onError?: (prompt: string, options: OpenCodeAgentOptions, error: Error) => void | Promise<void>;

  /** Called when plugin is installed */
  onInstall?: (sdk: OpenCodeCliSdk) => void | Promise<void>;

  /** Called when plugin is uninstalled */
  onUninstall?: (sdk: OpenCodeCliSdk) => void | Promise<void>;
}

/**
 * Plugin definition
 */
export interface Plugin {
  /** Plugin name (must be unique) */
  name: string;

  /** Plugin version */
  version: string;

  /** Plugin description */
  description?: string;

  /** Dependencies (other plugin names) */
  dependencies?: string[];

  /** Plugin lifecycle hooks */
  hooks?: PluginHooks;

  /**
   * Install function - called when plugin is registered
   * Use this to add methods, modify behavior, etc.
   */
  install?: (sdk: OpenCodeCliSdk, context: PluginContext) => void | Promise<void>;

  /**
   * Uninstall function - called when plugin is unregistered
   * Use this to clean up resources
   */
  uninstall?: (sdk: OpenCodeCliSdk) => void | Promise<void>;
}

/**
 * Plugin context - shared data between plugins
 */
export interface PluginContext {
  /** Plugin configuration */
  config: Record<string, unknown>;

  /** Shared state between plugins */
  state: Map<string, unknown>;

  /** Get another plugin's API */
  getPlugin: <T = unknown>(name: string) => T | undefined;

  /** Emit an event to all plugins */
  emit: (event: string, ...args: unknown[]) => void;

  /** Subscribe to events */
  on: (event: string, handler: (...args: unknown[]) => void) => () => void;
}

/**
 * Plugin registration options
 */
export interface PluginRegistrationOptions {
  /** Plugin configuration */
  config?: Record<string, unknown>;

  /** Override existing plugin with same name */
  override?: boolean;
}

// =============================================================================
// Plugin Manager
// =============================================================================

/**
 * Plugin manager - handles plugin registration, lifecycle, and events
 */
export class PluginManager {
  private plugins: Map<string, Plugin> = new Map();
  private installedPlugins: Set<string> = new Set();
  private eventHandlers: Map<string, Set<(...args: unknown[]) => void>> = new Map();
  private sharedState: Map<string, unknown> = new Map();
  private pluginConfigs: Map<string, Record<string, unknown>> = new Map();
  private sdk: OpenCodeCliSdk | null = null;

  /**
   * Attach the SDK instance
   *
   * @param sdk - SDK instance to attach
   */
  attach(sdk: OpenCodeCliSdk): void {
    this.sdk = sdk;
  }

  /**
   * Register a plugin
   *
   * @param plugin - Plugin to register
   * @param options - Registration options
   */
  async register(plugin: Plugin, options: PluginRegistrationOptions = {}): Promise<void> {
    const { config = {}, override = false } = options;

    // Check if plugin already exists
    if (this.plugins.has(plugin.name) && !override) {
      throw new Error(`Plugin "${plugin.name}" is already registered`);
    }

    // Check dependencies
    if (plugin.dependencies) {
      for (const dep of plugin.dependencies) {
        if (!this.plugins.has(dep)) {
          throw new Error(`Plugin "${plugin.name}" depends on "${dep}" which is not registered`);
        }
      }
    }

    // Store plugin and config
    this.plugins.set(plugin.name, plugin);
    this.pluginConfigs.set(plugin.name, config);

    // Install if SDK is attached
    if (this.sdk) {
      await this.installPlugin(plugin);
    }
  }

  /**
   * Unregister a plugin
   *
   * @param name - Plugin name to unregister
   */
  async unregister(name: string): Promise<void> {
    const plugin = this.plugins.get(name);
    if (!plugin) {
      throw new Error(`Plugin "${name}" is not registered`);
    }

    // Check if other plugins depend on this one
    for (const [otherName, otherPlugin] of this.plugins) {
      if (otherName !== name && otherPlugin.dependencies?.includes(name)) {
        throw new Error(`Cannot unregister "${name}" because "${otherName}" depends on it`);
      }
    }

    // Uninstall if installed
    if (this.installedPlugins.has(name) && this.sdk) {
      await plugin.hooks?.onUninstall?.(this.sdk);
      await plugin.uninstall?.(this.sdk);
      this.installedPlugins.delete(name);
    }

    // Remove plugin
    this.plugins.delete(name);
    this.pluginConfigs.delete(name);
  }

  /**
   * Install a plugin (internal)
   */
  private async installPlugin(plugin: Plugin): Promise<void> {
    if (!this.sdk || this.installedPlugins.has(plugin.name)) {
      return;
    }

    const context = this.createContext(plugin.name);

    // Call install hook
    await plugin.install?.(this.sdk, context);
    await plugin.hooks?.onInstall?.(this.sdk);

    this.installedPlugins.add(plugin.name);
  }

  /**
   * Install all registered plugins
   */
  async installAll(): Promise<void> {
    if (!this.sdk) {
      throw new Error('SDK not attached. Call attach() first.');
    }

    for (const plugin of this.plugins.values()) {
      await this.installPlugin(plugin);
    }
  }

  /**
   * Create plugin context
   */
  private createContext(pluginName: string): PluginContext {
    return {
      config: this.pluginConfigs.get(pluginName) ?? {},
      state: this.sharedState,
      getPlugin: <T>(name: string): T | undefined => {
        return this.plugins.get(name) as T | undefined;
      },
      emit: (event: string, ...args: unknown[]) => {
        this.emit(event, ...args);
      },
      on: (event: string, handler: (...args: unknown[]) => void) => {
        return this.on(event, handler);
      },
    };
  }

  /**
   * Emit an event
   *
   * @param event - Event name
   * @param args - Event arguments
   */
  emit(event: string, ...args: unknown[]): void {
    const handlers = this.eventHandlers.get(event);
    if (handlers) {
      for (const handler of handlers) {
        try {
          handler(...args);
        } catch (error) {
          console.error(`Error in event handler for "${event}":`, error);
        }
      }
    }
  }

  /**
   * Subscribe to an event
   *
   * @param event - Event name
   * @param handler - Event handler
   * @returns Unsubscribe function
   */
  on(event: string, handler: (...args: unknown[]) => void): () => void {
    let set = this.eventHandlers.get(event);
    if (!set) {
      set = new Set();
      this.eventHandlers.set(event, set);
    }
    set.add(handler);

    return () => {
      this.eventHandlers.get(event)?.delete(handler);
    };
  }

  /**
   * Call beforeExecute hooks on all plugins
   */
  async callBeforeExecute(prompt: string, options: OpenCodeAgentOptions): Promise<void> {
    for (const plugin of this.plugins.values()) {
      if (this.installedPlugins.has(plugin.name) && plugin.hooks?.beforeExecute) {
        await plugin.hooks.beforeExecute(prompt, options);
      }
    }
  }

  /**
   * Call afterExecute hooks on all plugins
   */
  async callAfterExecute(
    prompt: string,
    options: OpenCodeAgentOptions,
    result: OpenCodeCliResult
  ): Promise<void> {
    for (const plugin of this.plugins.values()) {
      if (this.installedPlugins.has(plugin.name) && plugin.hooks?.afterExecute) {
        await plugin.hooks.afterExecute(prompt, options, result);
      }
    }
  }

  /**
   * Call onError hooks on all plugins
   */
  async callOnError(prompt: string, options: OpenCodeAgentOptions, error: Error): Promise<void> {
    for (const plugin of this.plugins.values()) {
      if (this.installedPlugins.has(plugin.name) && plugin.hooks?.onError) {
        await plugin.hooks.onError(prompt, options, error);
      }
    }
  }

  /**
   * Get a registered plugin
   *
   * @param name - Plugin name
   * @returns Plugin or undefined
   */
  get(name: string): Plugin | undefined {
    return this.plugins.get(name);
  }

  /**
   * Check if a plugin is registered
   *
   * @param name - Plugin name
   * @returns Whether plugin is registered
   */
  has(name: string): boolean {
    return this.plugins.has(name);
  }

  /**
   * Check if a plugin is installed
   *
   * @param name - Plugin name
   * @returns Whether plugin is installed
   */
  isInstalled(name: string): boolean {
    return this.installedPlugins.has(name);
  }

  /**
   * Get all registered plugin names
   *
   * @returns Array of plugin names
   */
  getPluginNames(): string[] {
    return Array.from(this.plugins.keys());
  }

  /**
   * Get plugin count
   */
  get size(): number {
    return this.plugins.size;
  }
}

// =============================================================================
// Helper Functions
// =============================================================================

/**
 * Create a plugin definition
 *
 * @param definition - Plugin definition
 * @returns Plugin object
 *
 * @example
 * const myPlugin = createPlugin({
 *   name: 'my-plugin',
 *   version: '1.0.0',
 *   hooks: {
 *     beforeExecute: (prompt) => console.log('Executing:', prompt),
 *   },
 * });
 */
export function createPlugin(definition: Plugin): Plugin {
  return definition;
}

// =============================================================================
// Built-in Plugins
// =============================================================================

/**
 * Logging plugin - logs all executions
 */
export const loggingPlugin: Plugin = createPlugin({
  name: 'logging',
  version: '1.0.0',
  description: 'Logs all SDK executions',
  hooks: {
    beforeExecute: (prompt, options) => {
      console.info('[SDK] Executing:', {
        promptLength: prompt.length,
        model: toOpenCodeModel(options.model),
        hasApiKey: !!options.apiKey,
      });
    },
    afterExecute: (prompt, options, result) => {
      console.info('[SDK] Completed:', {
        success: result.success,
        exitCode: result.exitCode,
        hasSession: !!result.sessionId,
      });
    },
    onError: (prompt, options, error) => {
      console.error('[SDK] Error:', error.message);
    },
  },
});

/**
 * Metrics plugin - collects execution metrics
 */
export function createMetricsPlugin(): Plugin & { getMetrics: () => MetricsData } {
  const metrics: MetricsData = {
    totalExecutions: 0,
    successfulExecutions: 0,
    failedExecutions: 0,
    averageDuration: 0,
    lastExecution: null,
  };

  let startTime = 0;
  let totalDuration = 0;

  const plugin = createPlugin({
    name: 'metrics',
    version: '1.0.0',
    description: 'Collects execution metrics',
    hooks: {
      beforeExecute: () => {
        startTime = Date.now();
        metrics.totalExecutions++;
      },
      afterExecute: () => {
        const duration = Date.now() - startTime;
        totalDuration += duration;
        metrics.successfulExecutions++;
        metrics.averageDuration = totalDuration / metrics.totalExecutions;
        metrics.lastExecution = new Date();
      },
      onError: () => {
        metrics.failedExecutions++;
        metrics.lastExecution = new Date();
      },
    },
  });

  return {
    ...plugin,
    getMetrics: () => ({ ...metrics }),
  };
}

interface MetricsData {
  totalExecutions: number;
  successfulExecutions: number;
  failedExecutions: number;
  averageDuration: number;
  lastExecution: Date | null;
}

/**
 * Retry configuration
 */
export interface RetryConfig {
  /** Maximum number of retry attempts */
  maxRetries?: number;
  /** Initial delay between retries (ms) */
  initialDelay?: number;
  /** Maximum delay between retries (ms) */
  maxDelay?: number;
  /** Backoff multiplier */
  backoffMultiplier?: number;
  /** Errors to retry on (by error message pattern) */
  retryOn?: (string | RegExp)[];
  /** Errors to not retry on */
  noRetryOn?: (string | RegExp)[];
}

/**
 * Retry plugin - automatically retries failed executions
 *
 * Note: This plugin provides the retry logic but does not directly
 * wrap the SDK execute method. Use it as a pattern for implementing
 * retry behavior in your application.
 */
export function createRetryPlugin(config: RetryConfig = {}): Plugin & {
  shouldRetry: (error: Error, attempt: number) => boolean;
  getDelay: (attempt: number) => number;
} {
  const {
    maxRetries = 3,
    initialDelay = 1000,
    maxDelay = 30000,
    backoffMultiplier = 2,
    retryOn = [/timeout/i, /network/i, /ECONNRESET/i, /ECONNREFUSED/i],
    noRetryOn = [/invalid.*key/i, /unauthorized/i, /forbidden/i],
  } = config;

  const retryState = new Map<string, number>();

  function matchesPattern(message: string, patterns: (string | RegExp)[]): boolean {
    return patterns.some((pattern) => {
      if (typeof pattern === 'string') {
        return message.toLowerCase().includes(pattern.toLowerCase());
      }
      return pattern.test(message);
    });
  }

  function shouldRetry(error: Error, attempt: number): boolean {
    if (attempt >= maxRetries) return false;

    const message = error.message || '';

    // Check if error matches no-retry patterns
    if (matchesPattern(message, noRetryOn)) {
      return false;
    }

    // Check if error matches retry patterns
    return matchesPattern(message, retryOn);
  }

  function getDelay(attempt: number): number {
    const delay = initialDelay * Math.pow(backoffMultiplier, attempt);
    return Math.min(delay, maxDelay);
  }

  const plugin = createPlugin({
    name: 'retry',
    version: '1.0.0',
    description: 'Provides retry logic for failed executions',
    hooks: {
      beforeExecute: (prompt) => {
        // Reset retry count for new execution
        retryState.set(prompt.substring(0, 100), 0);
      },
      onError: (prompt) => {
        const key = prompt.substring(0, 100);
        const current = retryState.get(key) || 0;
        retryState.set(key, current + 1);
      },
    },
    install: (_sdk, context) => {
      // Expose retry utilities through shared state
      context.state.set('retry:shouldRetry', shouldRetry);
      context.state.set('retry:getDelay', getDelay);
    },
  });

  return {
    ...plugin,
    shouldRetry,
    getDelay,
  };
}

/**
 * Caching plugin - caches execution results
 */
export function createCachingPlugin(
  config: {
    ttl?: number;
    maxSize?: number;
  } = {}
): Plugin & {
  get: (key: string) => OpenCodeCliResult | undefined;
  set: (key: string, result: OpenCodeCliResult) => void;
  clear: () => void;
} {
  const { ttl = 5 * 60 * 1000, maxSize = 100 } = config;

  interface CacheEntry {
    result: OpenCodeCliResult;
    expiresAt: number;
  }

  const cache = new Map<string, CacheEntry>();

  function generateKey(prompt: string, options: OpenCodeAgentOptions): string {
    return `${prompt}:${toOpenCodeModel(options.model)}:${options.cwd || ''}`;
  }

  function cleanup(): void {
    const now = Date.now();
    for (const [key, entry] of cache.entries()) {
      if (now > entry.expiresAt) {
        cache.delete(key);
      }
    }

    // Evict oldest if over max size
    if (cache.size > maxSize) {
      const sortedEntries = Array.from(cache.entries()).sort(
        (a, b) => a[1].expiresAt - b[1].expiresAt
      );

      while (cache.size > maxSize && sortedEntries.length > 0) {
        const oldest = sortedEntries.shift();
        if (oldest) cache.delete(oldest[0]);
      }
    }
  }

  const plugin = createPlugin({
    name: 'caching',
    version: '1.0.0',
    description: 'Caches execution results',
    hooks: {
      afterExecute: (prompt, options, result) => {
        if (result.success) {
          const key = generateKey(prompt, options);
          cache.set(key, {
            result,
            expiresAt: Date.now() + ttl,
          });
          cleanup();
        }
      },
    },
    install: (_sdk, context) => {
      context.state.set('cache:generateKey', generateKey);
    },
  });

  return {
    ...plugin,
    get: (key: string): OpenCodeCliResult | undefined => {
      const entry = cache.get(key);
      if (!entry) return undefined;
      if (Date.now() > entry.expiresAt) {
        cache.delete(key);
        return undefined;
      }
      return entry.result;
    },
    set: (key: string, result: OpenCodeCliResult): void => {
      cache.set(key, { result, expiresAt: Date.now() + ttl });
      cleanup();
    },
    clear: (): void => {
      cache.clear();
    },
  };
}

/**
 * Rate limiting plugin - limits execution rate
 */
export function createRateLimitPlugin(
  config: {
    maxRequests?: number;
    windowMs?: number;
  } = {}
): Plugin & {
  canExecute: () => boolean;
  getRemainingRequests: () => number;
  getResetTime: () => number;
} {
  const { maxRequests = 10, windowMs = 60000 } = config;

  const requests: number[] = [];

  function cleanup(): void {
    const cutoff = Date.now() - windowMs;
    while (requests.length > 0 && (requests[0] ?? 0) < cutoff) {
      requests.shift();
    }
  }

  function canExecute(): boolean {
    cleanup();
    return requests.length < maxRequests;
  }

  function getRemainingRequests(): number {
    cleanup();
    return Math.max(0, maxRequests - requests.length);
  }

  function getResetTime(): number {
    cleanup();
    if (requests.length === 0) return 0;
    return (requests[0] ?? Date.now()) + windowMs;
  }

  const plugin = createPlugin({
    name: 'rate-limit',
    version: '1.0.0',
    description: 'Limits execution rate',
    hooks: {
      beforeExecute: () => {
        cleanup();
        if (requests.length >= maxRequests) {
          throw new Error(
            `Rate limit exceeded. Maximum ${maxRequests} requests per ${windowMs / 1000}s.`
          );
        }
        requests.push(Date.now());
      },
    },
  });

  return {
    ...plugin,
    canExecute,
    getRemainingRequests,
    getResetTime,
  };
}

export default PluginManager;
