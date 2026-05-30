/**
 * OpenCode CLI Tool Call 解析器
 *
 * 将 OpenCode CLI tool_call 的原始 JSON 解析为结构化数据，
 * 支持 shell / read / glob / grep / edit 等工具，便于 UI 展示命令与执行结果。
 */

/** 工具调用详情（从 tool_call JSON 中提取） */
export interface ToolCallDetails {
  /** 执行的命令（shell 专用） */
  command?: string;
  /** 工作目录（shell 专用） */
  workingDirectory?: string;
  /** 退出码（shell 专用） */
  exitCode?: number;
  /** 标准输出 */
  stdout?: string;
  /** 标准错误 */
  stderr?: string;
  /** 是否成功 */
  success?: boolean;
  /** 执行耗时（毫秒） */
  executionTime?: number;
  /** 混合输出 stdout+stderr（shell 专用） */
  interleavedOutput?: string;
  /** 工具描述/意图 */
  description?: string;
  /** 读取/编辑的文件路径（read/edit 专用） */
  path?: string;
  /** 文件内容（read 专用，可能很长会截断） */
  content?: string;
  /** 文件总行数（read 专用） */
  totalLines?: number;
  /** 匹配到的文件列表（glob 专用） */
  files?: string[];
  /** 目标目录（glob 专用） */
  targetDirectory?: string;
  /** glob 模式 */
  globPattern?: string;
}

/** 从 tool_call 对象中识别出的工具 key，如 shellToolCall / readToolCall */
export function findToolCallKey(toolCallObj: Record<string, unknown>): string | undefined {
  return Object.keys(toolCallObj).find((k) => k.endsWith('ToolCall'));
}

/** 从工具 key 中提取工具名，如 shellToolCall → shell */
export function getToolName(toolKey: string): string {
  return toolKey.replace(/ToolCall$/i, '');
}

/**
 * 从 tool_call 对象中提取可展示的详情
 * 支持 shell / read / glob / grep / edit 等工具
 */
export function extractToolCallDetails(
  toolCallObj: Record<string, unknown>,
  toolKey: string
): ToolCallDetails | undefined {
  const inner = toolCallObj[toolKey] as Record<string, unknown> | undefined;
  if (!inner || typeof inner !== 'object') return undefined;

  const args = (inner.args as Record<string, unknown>) || {};
  const resultObj = inner.result as Record<string, unknown> | undefined;
  const details: ToolCallDetails = {};

  // 通用：description 多在 args 中
  if (args.description && typeof args.description === 'string') {
    details.description = args.description;
  }

  switch (toolKey.toLowerCase()) {
    case 'shelltoolcall': {
      if (args.command != null) details.command = String(args.command);
      if (args.workingDirectory != null) details.workingDirectory = String(args.workingDirectory);
      const success = resultObj?.success as Record<string, unknown> | undefined;
      const failure = resultObj?.failure as Record<string, unknown> | undefined;
      const data = success ?? failure;
      if (data && typeof data === 'object') {
        details.success = !!success;
        if (data.command != null) details.command = String(data.command);
        if (data.workingDirectory != null) details.workingDirectory = String(data.workingDirectory);
        if (typeof data.exitCode === 'number') details.exitCode = data.exitCode;
        if (data.stdout != null) details.stdout = String(data.stdout);
        if (data.stderr != null) details.stderr = String(data.stderr);
        if (typeof data.executionTime === 'number') details.executionTime = data.executionTime;
        if (data.interleavedOutput != null)
          details.interleavedOutput = String(data.interleavedOutput);
      }
      break;
    }
    case 'readtoolcall': {
      if (args.path != null) details.path = String(args.path);
      const success = resultObj?.success as Record<string, unknown> | undefined;
      if (success && typeof success === 'object') {
        details.success = true;
        if (success.path != null) details.path = String(success.path);
        if (success.content != null) details.content = String(success.content);
        if (typeof success.totalLines === 'number') details.totalLines = success.totalLines;
      }
      break;
    }
    case 'globtoolcall': {
      if (args.targetDirectory != null) details.targetDirectory = String(args.targetDirectory);
      if (args.globPattern != null) details.globPattern = String(args.globPattern);
      const success = resultObj?.success as Record<string, unknown> | undefined;
      if (success && typeof success === 'object') {
        details.success = true;
        if (Array.isArray(success.files)) details.files = success.files.map(String);
        if (success.path != null) details.targetDirectory = String(success.path);
      }
      break;
    }
    case 'edittoolcall':
    case 'greptoolcall': {
      if (args.path != null) details.path = String(args.path);
      break;
    }
    default:
      break;
  }

  return Object.keys(details).length > 0 ? details : undefined;
}

/**
 * 从 OpenCode stream 格式的 tool_use 事件的 part 提取详情
 * 结构：part.tool, part.state.input, part.state.output, part.state.metadata
 * @see https://takopi.dev/reference/runners/opencode/stream-json-cheatsheet/
 */
export function extractToolUsePartDetails(
  part: Record<string, unknown>
): ToolCallDetails | undefined {
  if (!part || typeof part !== 'object') return undefined;

  const state = part.state as Record<string, unknown> | undefined;
  const input = (state?.input as Record<string, unknown>) || {};
  const output = state?.output;
  const metadata = (state?.metadata as Record<string, unknown>) || {};
  const time = state?.time as Record<string, unknown> | undefined;
  const tool = String(part.tool || '').toLowerCase();
  const details: ToolCallDetails = {};

  if (input.description && typeof input.description === 'string') {
    details.description = input.description;
  }

  switch (tool) {
    case 'bash': {
      if (input.command != null) details.command = String(input.command);
      if (input.workingDirectory != null) details.workingDirectory = String(input.workingDirectory);
      details.success = metadata.exit === 0;
      if (typeof metadata.exit === 'number') details.exitCode = metadata.exit;
      // state.output 或 metadata.output 为命令输出
      if (output != null) details.stdout = String(output);
      else if (metadata.output != null) details.stdout = String(metadata.output);
      if (metadata.stderr != null) details.stderr = String(metadata.stderr);
      if (metadata.interleavedOutput != null)
        details.interleavedOutput = String(metadata.interleavedOutput);
      if (time?.start != null && time?.end != null) {
        details.executionTime = Number(time.end) - Number(time.start);
      }
      break;
    }
    case 'read': {
      if (input.path != null) details.path = String(input.path);
      if (output != null) details.content = String(output);
      details.success = true;
      break;
    }
    case 'glob': {
      if (input.targetDirectory != null) details.targetDirectory = String(input.targetDirectory);
      if (input.globPattern != null) details.globPattern = String(input.globPattern);
      const out = Array.isArray(output)
        ? output
        : Array.isArray(metadata.files)
          ? metadata.files
          : [];
      if (out.length) details.files = out.map(String);
      details.success = true;
      break;
    }
    case 'edit':
    case 'grep':
    case 'write': {
      if (input.path != null) details.path = String(input.path);
      if (output != null) details.stdout = String(output);
      details.success = metadata.exit !== 1;
      break;
    }
    default:
      if (output != null) details.stdout = String(output);
      if (input.description) details.description = String(input.description);
      break;
  }

  return Object.keys(details).length > 0 ? details : undefined;
}
