/**
 * OpenCode CLI SDK Types
 * 类型定义文件，包含所有 SDK 使用的类型和接口
 */

/**
 * Agent 执行模式（OpenCode run）
 * - plan: 只读/规划模式，分析并提出计划但不进行编辑
 * - ask: 问答模式，用于解释和回答问题（只读）
 */
export type AgentMode = 'plan' | 'ask';

/**
 * 沙箱模式
 * - enabled: 启用沙箱
 * - disabled: 禁用沙箱
 */
export type SandboxMode = 'enabled' | 'disabled';

/**
 * 会话状态
 */
export type SessionStatus = 'active' | 'completed' | 'failed' | 'timeout';

/**
 * CLI 基础选项
 */
export interface OpenCodeCliBaseOptions {
  /** API 密钥 */
  apiKey?: string;

  /** 工作目录 */
  cwd?: string;

  /** 超时时间（毫秒），默认见 OPENCODE_CLI_TIMEOUT.DEFAULT_MS */
  timeout?: number;

  /** 额外的环境变量 */
  env?: Record<string, string>;

  /** 是否启用详细日志 */
  verbose?: boolean;
}

/**
 * Agent 执行选项
 */
export interface OpenCodeAgentOptions extends OpenCodeCliBaseOptions {
  /** 使用的模型（当前仅支持 minimax/MiniMax-M2.7，传入其它值也会被规范为该模型） */
  model?: string;

  /** 是否启用打印模式（非交互式）*/
  print?: boolean;

  /** 是否强制修改文件 */
  force?: boolean;

  /** 是否启用流式部分输出 */
  streamPartialOutput?: boolean;

  /** 恢复指定会话 ID（或使用 sessionId） */
  resumeSessionId?: string;

  /** 会话 ID（用于恢复会话，与 resumeSessionId 相同） */
  sessionId?: string;

  /** 是否恢复最新会话 */
  resumeLatest?: boolean;

  // ===== 新增选项 (v2026.01+) =====

  /**
   * 自定义请求头，格式: 'Name: Value'
   * 可添加多个 header
   */
  headers?: string[];

  /**
   * 执行模式
   * - plan: 只读/规划模式，分析并提出计划但不进行编辑
   * - ask: 问答模式，用于解释和回答问题（只读）
   */
  mode?: AgentMode;

  /**
   * 沙箱模式，显式启用或禁用（覆盖配置）
   */
  sandbox?: SandboxMode;

  /**
   * 自动批准所有 MCP 服务器
   * 仅在 --print/headless 模式下有效
   * @default false
   */
  approveMcps?: boolean;

  /**
   * 工作区目录路径
   * 与 cwd 不同：cwd 是进程工作目录，workspace 是 opencode 使用的工作区
   */
  workspace?: string;
}

/**
 * CLI 执行结果
 */
export interface OpenCodeCliResult {
  /** 是否执行成功 */
  success: boolean;

  /** 标准输出内容 */
  stdout: string;

  /** 标准错误输出 */
  stderr: string;

  /** 退出码 */
  exitCode: number;

  /** 错误信息（如果有） */
  error?: string;

  /** 修改的文件列表 */
  modifiedFiles?: string[];

  /** 执行耗时（毫秒） */
  duration?: number;

  /** 会话 ID（用于后续复用） */
  sessionId?: string;
}

/**
 * 文件引用
 */
export interface FileReference {
  /** 文件路径 */
  path: string;

  /** 文件描述（可选，用于提示词中引用） */
  description?: string;

  /** 是否是图像或媒体文件 */
  isMedia?: boolean;
}

/**
 * Skill 引用（独立于文件引用）
 * 用于引用 OpenCode Skill 文件夹，opencode 会自动读取 SKILL.md
 */
export interface SkillReference {
  /** Skill 文件夹路径（Docker: /app/resources/skills/{id}） */
  path: string;

  /** 可选描述，说明此 Skill 的用途 */
  description?: string;
}

/**
 * 自定义字段对
 * 用于在提示词中注入结构化的 key-value 信息
 */
export interface CustomField {
  /** 字段名称 */
  key: string;
  /** 字段值 */
  value: string;
}

/**
 * 提示词构建器配置
 */
export interface PromptBuilderConfig {
  /** 主要指令 */
  instruction: string;

  /** 引用的文件列表 */
  files?: FileReference[];

  /** 引用的 Skill 列表 */
  skills?: SkillReference[];

  /** 用户自定义字段对 */
  customFields?: CustomField[];

  /** 附加上下文 */
  context?: string;

  /** 期望的输出格式描述 */
  expectedOutput?: string;

  /** 约束条件 */
  constraints?: string[];
}

/**
 * 会话信息
 */
export interface SessionInfo {
  /** 会话 ID */
  id: string;

  /** 会话标题/描述 */
  title?: string;

  /** 创建时间 */
  createdAt: Date;

  /** 最后更新时间 */
  updatedAt: Date;

  /** 会话状态 */
  status: SessionStatus;

  /** 消息数量 */
  messageCount?: number;
}

/**
 * 批量处理结果
 */
export interface BatchProcessResult {
  /** 处理的文件路径 */
  file: string;

  /** 处理结果 */
  result: OpenCodeCliResult;

  /** 处理索引 */
  index: number;

  /** 开始时间 */
  startTime: Date;

  /** 结束时间 */
  endTime: Date;
}

/**
 * 批量处理选项
 */
export interface BatchProcessOptions extends OpenCodeAgentOptions {
  /** 并发数量，默认 1（串行） */
  concurrency?: number;

  /** 每个任务之间的延迟（毫秒） */
  delayBetweenTasks?: number;

  /** 失败后是否继续处理 */
  continueOnError?: boolean;

  /** 进度回调 */
  onProgress?: (completed: number, total: number, current: BatchProcessResult) => void;
}

/**
 * 图像分析选项
 */
export interface ImageAnalysisOptions extends OpenCodeAgentOptions {
  /** 分析类型 */
  analysisType?: 'describe' | 'compare' | 'extract-text' | 'custom';

  /** 自定义分析指令（当 analysisType 为 'custom' 时使用） */
  customInstruction?: string;
}

/**
 * 代码重构选项
 */
export interface RefactorOptions extends OpenCodeAgentOptions {
  /** 重构类型 */
  refactorType?: 'modernize' | 'optimize' | 'simplify' | 'extract' | 'custom';

  /** 目标语法或框架版本 */
  targetVersion?: string;

  /** 保留注释 */
  preserveComments?: boolean;
}

/**
 * 流式输出事件
 */
export interface StreamEvent {
  /** 事件类型 */
  type: 'start' | 'chunk' | 'end' | 'error' | 'tool-call';

  /** 事件数据 */
  data?: unknown;

  /** 时间戳 */
  timestamp: Date;
}

/**
 * 流式输出处理器（简化版，接受字符串）
 */
export type SimpleStreamHandler = (chunk: string) => void | Promise<void>;

/**
 * 流式输出处理器（完整版，接收事件）
 */
export type FullStreamHandler = (event: StreamEvent) => void | Promise<void>;

/**
 * 流式输出处理器（支持两种方式）
 */
export type StreamHandler = SimpleStreamHandler | FullStreamHandler;

/**
 * CLI 可用性检查结果
 */
export interface CliAvailability {
  /** CLI 是否可用 */
  available: boolean;

  /** CLI 版本 */
  version?: string;

  /** CLI 路径 */
  path?: string;

  /** 错误信息（如果不可用） */
  error?: string;
}
