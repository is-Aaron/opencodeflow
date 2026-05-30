/**
 * OpenCode CLI 流式输出解析器
 *
 * 将 CLI 的原始 JSON 流式输出解析为结构化数据，
 * 以便前端以人类可读的格式展示。
 *
 * 输出格式（NDJSON）：
 * - Legacy/OpenCode: system, user, thinking, assistant, result, tool_call
 * - OpenCode: step_start, text, tool_use, step_finish, error
 * - 后端额外添加 [LOG] 前缀的行和 [Session ID: ...] 行
 */

import {
  extractToolCallDetails,
  extractToolUsePartDetails,
  findToolCallKey,
  getToolName,
  type ToolCallDetails,
} from './opencodeToolCallParser';

export type { ToolCallDetails } from './opencodeToolCallParser';

/** 解析后的单条消息 */
export interface ParsedMessage {
  type:
    | 'system'
    | 'user'
    | 'thinking'
    | 'assistant'
    | 'result'
    | 'tool_call'
    | 'log'
    | 'text'
    | 'unknown';
  subtype?: string;
  text?: string;
  /** tool_call 类型时的工具名称，如 shell / read / edit / grep / ls */
  toolName?: string;
  /** 工具调用详情（subtype=completed 时才有完整数据） */
  toolCallDetails?: ToolCallDetails;
  raw: string;
  timestamp?: number;
  sessionId?: string;
}

/** 完整解析结果 */
export interface ParsedOpenCodeOutput {
  /** AI 最终回复文本（从 result 或最后一个完整 assistant 消息提取） */
  responseText: string;
  /** 是否有思考过程 */
  hasThinking: boolean;
  /** 思考内容（如果有） */
  thinkingText: string;
  /** AI 模型 */
  model?: string;
  /** 会话 ID */
  sessionId?: string;
  /** 执行耗时（毫秒） */
  durationMs?: number;
  /** API 耗时（毫秒） */
  durationApiMs?: number;
  /** 是否成功 */
  isSuccess: boolean;
  /** 是否为错误结果 */
  isError: boolean;
  /** 错误信息 */
  errorText?: string;
  /** 提示信息（如首次迁移提示，非错误） */
  infoText?: string;
  /** 后端日志消息 */
  backendLogs: Array<{ level: string; message: string; timestamp?: string }>;
  /** 是否是 CLI 格式的输出（OpenCode，用于判断是否使用格式化视图） */
  isOpenCodeOutput: boolean;
  /** 当前流式状态（用于运行中的实时判断） */
  streamingPhase: 'init' | 'thinking' | 'responding' | 'completed' | 'unknown';
  /** 所有解析出的消息 */
  messages: ParsedMessage[];
}

/**
 * 尝试解析一行 JSON
 */
function tryParseJson(line: string): Record<string, unknown> | null {
  try {
    const parsed = JSON.parse(line);
    return typeof parsed === 'object' && parsed !== null ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * 从 [LOG] 行中提取 JSON 内容
 */
function extractLogJson(line: string): Record<string, unknown> | null {
  const match = line.match(/^\[LOG\]\s*(.+)$/);
  if (match?.[1]) {
    return tryParseJson(match[1]);
  }
  return null;
}

/**
 * 解析 OpenCode CLI 的原始流式输出
 */
export function parseOpenCodeOutput(rawOutput: string): ParsedOpenCodeOutput {
  const result: ParsedOpenCodeOutput = {
    responseText: '',
    hasThinking: false,
    thinkingText: '',
    isSuccess: false,
    isError: false,
    backendLogs: [],
    isOpenCodeOutput: false,
    streamingPhase: 'unknown',
    messages: [],
  };

  if (!rawOutput?.trim()) {
    return result;
  }

  const lines = rawOutput.split('\n');
  let cliMessageCount = 0;
  let lastAssistantFullText = '';
  let lastAppendedDelta = ''; // 上次拼接的 delta，用于检测重复发送
  const thinkingParts: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    if (rawLine === undefined) continue;
    const line = rawLine.trim();
    if (!line) continue;

    // 1. 检查 [Session ID: ...] 行
    const sessionMatch = line.match(/^\[Session ID:\s*([^\]]+)\]$/);
    if (sessionMatch?.[1]) {
      result.sessionId = sessionMatch[1];
      continue;
    }

    // 2. 检查 [LOG] 行（后端日志）
    const logJson = extractLogJson(line);
    if (logJson) {
      result.backendLogs.push({
        level: String(logJson.level || 'info'),
        message: String(logJson.message || ''),
        timestamp: logJson.timestamp as string | undefined,
      });
      result.messages.push({
        type: 'log',
        text: String(logJson.message || ''),
        raw: line,
      });
      continue;
    }

    // 3. Check [Error] line (backend error prefix)
    if (line.startsWith('[Error]') || line.startsWith('[错误]')) {
      result.isError = true;
      result.errorText = line.replace(/^\[(?:Error|错误)\]\s*/, '').trim();
      continue;
    }

    // 3a. 检查 [Info] 行（后端友好提示，如 SQLite 迁移提示，非错误）
    const infoMatch = line.match(/^\[Info\]\s*(.+)$/);
    if (infoMatch?.[1]) {
      result.infoText = infoMatch[1].trim();
      continue;
    }

    // 3b. 检查 [No response; stderr from OpenCode CLI]（后端在 stdout 为空时追加）
    const noResponseMatch = line.match(/^\[No response; stderr from OpenCode CLI\]$/);
    if (noResponseMatch) {
      result.isError = true;
      // 收集该行之后的所有非空行作为 stderr 内容
      const remainingLines = lines.slice(i + 1);
      const stderrLines = remainingLines
        .map((l) => l.trim())
        .filter((l) => l && !l.match(/^\[Session ID:/) && !l.startsWith('[LOG]'));
      result.errorText = stderrLines.length
        ? `OpenCode CLI 未产生输出。stderr:\n${stderrLines.join('\n')}`
        : 'OpenCode CLI 未产生任何输出，请检查 Robot 镜像、API Key 及网络连接。';
      break; // 后续行已处理，跳出循环
    }

    // 4. 尝试解析为 CLI JSON 消息
    const json = tryParseJson(line);
    if (!json?.type) continue;

    cliMessageCount++;
    const msgType = String(json.type);
    const msgSubtype = json.subtype ? String(json.subtype) : undefined;

    switch (msgType) {
      case 'system': {
        result.messages.push({ type: 'system', subtype: msgSubtype, raw: line });
        if (json.model) result.model = String(json.model);
        if (json.session_id) result.sessionId = String(json.session_id);
        if (json.sessionID) result.sessionId = String(json.sessionID);
        result.streamingPhase = 'init';
        break;
      }

      case 'user': {
        result.messages.push({ type: 'user', raw: line });
        break;
      }

      case 'thinking': {
        result.hasThinking = true;
        if (msgSubtype === 'delta' && json.text) {
          thinkingParts.push(String(json.text));
        }
        result.messages.push({
          type: 'thinking',
          subtype: msgSubtype,
          text: json.text ? String(json.text) : undefined,
          raw: line,
          timestamp: json.timestamp_ms as number | undefined,
        });
        if (msgSubtype === 'completed') {
          result.streamingPhase = 'responding';
        } else {
          result.streamingPhase = 'thinking';
        }
        break;
      }

      case 'assistant': {
        const message = json.message as Record<string, unknown> | undefined;
        const content = message?.content as Array<Record<string, unknown>> | undefined;
        let text = '';
        if (content && Array.isArray(content)) {
          text = content
            .filter((c) => c.type === 'text' && c.text)
            .map((c) => String(c.text))
            .join('');
        }

        // 相同则不拼接；不同则：新内容是已累积的扩展则覆盖，否则拼接
        // 去重场景：1) 全量重复 2) 快照扩展 3) 重复的 delta（与上次拼接的相同）
        if (text === lastAssistantFullText) {
          // 相同，跳过（如 W() flush 与已累积内容重复）
        } else if (lastAssistantFullText && text.startsWith(lastAssistantFullText)) {
          // 新内容是已累积的扩展（前缀匹配）→ 完整覆盖
          lastAssistantFullText = text;
          lastAppendedDelta = ''; // 快照模式，无单次 delta
        } else if (text && text === lastAppendedDelta) {
          // 与上次拼接的 delta 相同 → 重复发送，跳过
        } else if (text) {
          // 不同且非扩展 → delta 拼接
          // CLI 可能单独发送多个纯换行 delta（如 {"type":"assistant","message":{"content":[{"type":"text","text":"\n"}]}}），
          // 导致空行堆积。若 delta 仅为空白且已有结尾换行，则忽略
          const isOnlyWhitespace = /^\s*$/.test(text);
          if (isOnlyWhitespace && lastAssistantFullText.endsWith('\n')) {
            // 忽略纯换行 delta
          } else {
            lastAssistantFullText += text;
            lastAppendedDelta = text;
          }
        }

        result.messages.push({
          type: 'assistant',
          text,
          raw: line,
          sessionId: json.session_id as string | undefined,
          timestamp: json.timestamp_ms as number | undefined,
        });
        result.streamingPhase = 'responding';
        break;
      }

      case 'result': {
        result.isSuccess = msgSubtype === 'success';
        result.isError = Boolean(json.is_error);
        if (json.result) {
          result.responseText = String(json.result);
        }
        if (json.duration_ms) result.durationMs = Number(json.duration_ms);
        if (json.duration_api_ms) result.durationApiMs = Number(json.duration_api_ms);
        if (json.session_id) result.sessionId = String(json.session_id);
        if (json.sessionID) result.sessionId = String(json.sessionID);

        result.messages.push({
          type: 'result',
          subtype: msgSubtype,
          text: json.result ? String(json.result) : undefined,
          raw: line,
          sessionId: (json.session_id || json.sessionID) as string | undefined,
        });
        result.streamingPhase = 'completed';
        break;
      }

      case 'tool_call': {
        const toolCallObj = json.tool_call as Record<string, unknown> | undefined;
        const key = toolCallObj ? findToolCallKey(toolCallObj) : undefined;
        const toolName = key ? getToolName(key) : undefined;
        const toolCallDetails =
          key && toolCallObj ? extractToolCallDetails(toolCallObj, key) : undefined;
        result.messages.push({
          type: 'tool_call',
          subtype: msgSubtype,
          toolName: toolName || (msgSubtype ? String(msgSubtype) : undefined),
          toolCallDetails,
          raw: line,
          timestamp: json.timestamp_ms as number | undefined,
        });
        result.streamingPhase = 'responding';
        break;
      }

      // OpenCode --format json 格式
      case 'step_start': {
        if (json.sessionID) result.sessionId = String(json.sessionID);
        result.streamingPhase = 'init';
        result.messages.push({ type: 'system', raw: line });
        break;
      }

      case 'text': {
        if (json.sessionID) result.sessionId = String(json.sessionID);
        const part = json.part as Record<string, unknown> | undefined;
        const text = part?.text ? String(part.text) : '';
        if (text) {
          lastAssistantFullText += text;
          lastAppendedDelta = text;
        }
        result.messages.push({
          type: 'text',
          text,
          raw: line,
          sessionId: json.sessionID as string | undefined,
          timestamp: json.timestamp as number | undefined,
        });
        result.streamingPhase = 'responding';
        break;
      }

      case 'tool_use': {
        if (json.sessionID) result.sessionId = String(json.sessionID);
        const part = json.part as Record<string, unknown> | undefined;
        const toolName = part?.tool ? String(part.tool) : undefined;
        const toolCallDetails = part ? extractToolUsePartDetails(part) : undefined;
        result.messages.push({
          type: 'tool_call',
          subtype: 'completed',
          toolName,
          toolCallDetails,
          raw: line,
          timestamp: json.timestamp as number | undefined,
        });
        result.streamingPhase = 'responding';
        break;
      }

      case 'step_finish': {
        if (json.sessionID) result.sessionId = String(json.sessionID);
        const part = json.part as Record<string, unknown> | undefined;
        const reason = part?.reason as string | undefined;
        // reason === 'stop' 表示最终完成；无 reason 时视为 clean exit 也成功（见 takopi cheatsheet）
        if (reason === 'stop' || reason === undefined) {
          result.isSuccess = true;
          result.streamingPhase = 'completed';
          const tokens = part?.tokens as Record<string, unknown> | undefined;
          if (tokens?.output != null) result.durationApiMs = Number(tokens.output) * 2; // 粗略估算
        }
        result.messages.push({ type: 'result', subtype: reason, raw: line });
        break;
      }

      case 'error': {
        if (json.sessionID) result.sessionId = String(json.sessionID);
        result.isError = true;
        const err = json.error as Record<string, unknown> | undefined;
        const data = err?.data as Record<string, unknown> | undefined;
        result.errorText = (data?.message as string) || (err?.name as string) || 'Unknown error';
        result.messages.push({ type: 'unknown', text: result.errorText, raw: line });
        result.streamingPhase = 'completed';
        break;
      }

      case 'message': {
        // OpenCode 部分版本可能使用 message 类型（结构与 assistant 相似）
        const message = json.message as Record<string, unknown> | undefined;
        const content = message?.content as Array<Record<string, unknown>> | undefined;
        let text = '';
        if (content && Array.isArray(content)) {
          text = content
            .filter((c) => c.type === 'text' && c.text)
            .map((c) => String(c.text))
            .join('');
        } else if ((json as Record<string, unknown>).text) {
          text = String((json as Record<string, unknown>).text);
        }
        if (text) {
          lastAssistantFullText += text;
          lastAppendedDelta = text;
        }
        result.messages.push({
          type: 'assistant',
          text,
          raw: line,
          sessionId: (json.session_id || json.sessionID) as string | undefined,
        });
        result.streamingPhase = 'responding';
        break;
      }

      default: {
        result.messages.push({ type: 'unknown', raw: line });
        break;
      }
    }
  }

  // 如果没有从 result 提取到 responseText，使用最后的 assistant 消息
  if (!result.responseText && lastAssistantFullText) {
    result.responseText = lastAssistantFullText;
  }

  // 规范化 responseText：压缩多余换行，避免 Markdown 渲染出大量空行
  // - \n\s*\n：换行间仅有空白（含 \n  \n）→ 合并为 \n\n
  // - 3+ 连续换行 → \n\n（段落间隔）
  // - 首尾空白 trim
  if (result.responseText) {
    result.responseText = result.responseText
      .trim()
      .replace(/\n\s*\n/g, '\n\n')
      .replace(/\n{3,}/g, '\n\n');
  }

  // 合并 thinking 文本
  if (thinkingParts.length > 0) {
    result.thinkingText = thinkingParts.join('');
  }

  // 判断是否为 CLI 格式输出（至少有 2 个 CLI 类型的 JSON 消息）
  result.isOpenCodeOutput = cliMessageCount >= 2;

  return result;
}

/**
 * 快速检查输出是否可能是 CLI 格式（OpenCode）
 * 用于在不完整解析的情况下快速判断
 */
export function looksLikeOpenCodeOutput(rawOutput: string): boolean {
  if (!rawOutput) return false;
  return (
    rawOutput.includes('[LOG] {"type":"log"') ||
    rawOutput.includes('"type":"system"') ||
    rawOutput.includes('"type":"assistant"') ||
    rawOutput.includes('"type":"result"') ||
    rawOutput.includes('"type":"tool_call"') ||
    rawOutput.includes('"type":"message"') ||
    rawOutput.includes('"type":"thinking"') ||
    rawOutput.includes('"type":"text"') ||
    rawOutput.includes('"type":"step_start"') ||
    rawOutput.includes('"type":"step_finish"') ||
    rawOutput.includes('"type":"tool_use"') ||
    rawOutput.includes('"type":"error"')
  );
}
