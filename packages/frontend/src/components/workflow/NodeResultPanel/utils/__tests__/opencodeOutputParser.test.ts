/**
 * OpenCode 输出解析器验证测试
 * 基于 takopi.dev 和官方文档的 JSON 示例
 */

import { describe, it, expect } from 'vitest';

import { parseOpenCodeOutput, looksLikeOpenCodeOutput } from '../opencodeOutputParser';

describe('opencodeOutputParser', () => {
  describe('OpenCode stream format (sessionID)', () => {
    const stepStart = {
      type: 'step_start',
      timestamp: 1767036059338,
      sessionID: 'ses_494719016ffe85dkDMj0FPRbHK',
      part: {
        id: 'prt_b6b8e7ec7001qAZUB7eTENxPpI',
        sessionID: 'ses_494719016ffe85dkDMj0FPRbHK',
        messageID: 'msg_b6b8e702b0012XuEC4bGe0XhKa',
        type: 'step-start',
        snapshot: '71db24a798b347669c0ebadb2dfad238f991753d',
      },
    };

    const textEvent = {
      type: 'text',
      timestamp: 1767036064268,
      sessionID: 'ses_494719016ffe85dkDMj0FPRbHK',
      part: {
        id: 'prt_b6b8e8ff2002mxSx9LtvAlf8Ng',
        type: 'text',
        text: 'Hello, here is the response.',
        time: { start: 1767036064265, end: 1767036064265 },
      },
    };

    const stepFinish = {
      type: 'step_finish',
      timestamp: 1767036064273,
      sessionID: 'ses_494719016ffe85dkDMj0FPRbHK',
      part: {
        id: 'prt_b6b8e9209001ojZ4ECN1geZISm',
        type: 'step-finish',
        reason: 'stop',
        snapshot: '09dd05d11a4ac013136c1df10932efc0ad9116e8',
        cost: 0.001,
        tokens: { input: 671, output: 8, reasoning: 0, cache: { read: 21415, write: 0 } },
      },
    };

    const toolUseEvent = {
      type: 'tool_use',
      timestamp: 1767036061199,
      sessionID: 'ses_494719016ffe85dkDMj0FPRbHK',
      part: {
        id: 'prt_b6b8e85bb001CzBoN2dDlEZJnP',
        tool: 'bash',
        state: {
          status: 'completed',
          input: { command: 'echo hello', description: 'Print hello to stdout' },
          output: 'hello\n',
          metadata: { output: 'hello\n', exit: 0, description: 'Print hello to stdout' },
          time: { start: 1767036061123, end: 1767036061173 },
        },
      },
    };

    const errorEvent = {
      type: 'error',
      timestamp: 1767036065000,
      sessionID: 'ses_494719016ffe85dkDMj0FPRbHK',
      error: {
        name: 'APIError',
        data: { message: 'Rate limit exceeded', statusCode: 429, isRetryable: true },
      },
    };

    it('parses step_start and extracts sessionID', () => {
      const output = JSON.stringify(stepStart);
      const result = parseOpenCodeOutput(output);
      expect(result.sessionId).toBe('ses_494719016ffe85dkDMj0FPRbHK');
      expect(result.streamingPhase).toBe('init');
    });

    it('parses text event and extracts content', () => {
      const output = JSON.stringify(textEvent);
      const result = parseOpenCodeOutput(output);
      expect(result.responseText).toBe('Hello, here is the response.');
      expect(result.sessionId).toBe('ses_494719016ffe85dkDMj0FPRbHK');
    });

    it('parses step_finish reason=stop as success', () => {
      const output = JSON.stringify(stepFinish);
      const result = parseOpenCodeOutput(output);
      expect(result.isSuccess).toBe(true);
      expect(result.streamingPhase).toBe('completed');
      expect(result.sessionId).toBe('ses_494719016ffe85dkDMj0FPRbHK');
    });

    it('parses step_finish without reason as success (clean exit per takopi)', () => {
      const stepFinishNoReason = {
        ...stepFinish,
        part: { ...stepFinish.part, reason: undefined },
      };
      delete (stepFinishNoReason.part as Record<string, unknown>).reason;
      const output = JSON.stringify(stepFinishNoReason);
      const result = parseOpenCodeOutput(output);
      expect(result.isSuccess).toBe(true);
      expect(result.streamingPhase).toBe('completed');
    });

    it('parses step_finish reason=tool-calls as not final (continuing)', () => {
      const stepFinishToolCalls = {
        type: 'step_finish',
        sessionID: 'ses_xxx',
        part: { reason: 'tool-calls', tokens: { input: 100, output: 50 } },
      };
      const output = JSON.stringify(stepFinishToolCalls);
      const result = parseOpenCodeOutput(output);
      expect(result.isSuccess).toBe(false); // 非最终完成
    });

    it('parses tool_use and extracts tool name + toolCallDetails', () => {
      const output = JSON.stringify(toolUseEvent);
      const result = parseOpenCodeOutput(output);
      const toolMsg = result.messages.find((m) => m.type === 'tool_call');
      expect(toolMsg?.toolName).toBe('bash');
      expect(toolMsg?.toolCallDetails?.command).toBe('echo hello');
      expect(toolMsg?.toolCallDetails?.stdout).toBe('hello\n');
      expect(toolMsg?.toolCallDetails?.exitCode).toBe(0);
    });

    it('parses error event', () => {
      const output = JSON.stringify(errorEvent);
      const result = parseOpenCodeOutput(output);
      expect(result.isError).toBe(true);
      expect(result.errorText).toBe('Rate limit exceeded');
    });

    it('parses tool_use read and extracts path + content', () => {
      const readToolUse = {
        type: 'tool_use',
        sessionID: 'ses_xxx',
        part: {
          tool: 'read',
          state: {
            input: { path: '/src/index.ts' },
            output: 'export default {};\n',
          },
        },
      };
      const result = parseOpenCodeOutput(JSON.stringify(readToolUse));
      const toolMsg = result.messages.find((m) => m.type === 'tool_call');
      expect(toolMsg?.toolName).toBe('read');
      expect(toolMsg?.toolCallDetails?.path).toBe('/src/index.ts');
      expect(toolMsg?.toolCallDetails?.content).toBe('export default {};\n');
    });

    it('parses tool_use webfetch (default case)', () => {
      const webfetchToolUse = {
        type: 'tool_use',
        sessionID: 'ses_xxx',
        part: {
          tool: 'webfetch',
          state: {
            input: { url: 'https://example.com', description: 'Fetch page' },
            output: '<html>...</html>',
          },
        },
      };
      const result = parseOpenCodeOutput(JSON.stringify(webfetchToolUse));
      const toolMsg = result.messages.find((m) => m.type === 'tool_call');
      expect(toolMsg?.toolName).toBe('webfetch');
      expect(toolMsg?.toolCallDetails?.stdout).toBe('<html>...</html>');
      expect(toolMsg?.toolCallDetails?.description).toBe('Fetch page');
    });

    it('parses full stream sequence', () => {
      const lines = [
        JSON.stringify(stepStart),
        JSON.stringify(textEvent),
        JSON.stringify(stepFinish),
      ].join('\n');
      const result = parseOpenCodeOutput(lines);
      expect(result.sessionId).toBe('ses_494719016ffe85dkDMj0FPRbHK');
      expect(result.responseText).toBe('Hello, here is the response.');
      expect(result.isSuccess).toBe(true);
      expect(result.isOpenCodeOutput).toBe(true);
    });
  });

  describe('Legacy format (session_id)', () => {
    it('parses result type with session_id', () => {
      const resultEvent = {
        type: 'result',
        subtype: 'success',
        is_error: false,
        duration_ms: 2231,
        duration_api_ms: 2227,
        result: 'The answer is 4',
        session_id: 'ses_844cdda80ffeaNCnvw65ycUC6k',
      };
      const output = JSON.stringify(resultEvent);
      const result = parseOpenCodeOutput(output);
      expect(result.sessionId).toBe('ses_844cdda80ffeaNCnvw65ycUC6k');
      expect(result.responseText).toBe('The answer is 4');
      expect(result.isSuccess).toBe(true);
      expect(result.durationMs).toBe(2231);
    });
  });

  describe('Backend extensions', () => {
    it('parses [Session ID: ...] line', () => {
      const output = '[Session ID: ses_abc123xyz]';
      const result = parseOpenCodeOutput(output);
      expect(result.sessionId).toBe('ses_abc123xyz');
    });

    it('parses [LOG] line', () => {
      const output =
        '[LOG] {"type":"log","level":"info","message":"开始执行","timestamp":"2025-03-13T08:00:00.000Z"}';
      const result = parseOpenCodeOutput(output);
      expect(result.backendLogs).toHaveLength(1);
      expect(result.backendLogs[0]!.level).toBe('info');
      expect(result.backendLogs[0]!.message).toBe('开始执行');
    });

    it('parses [Error] line', () => {
      const output = '[Error] Request timeout';
      const result = parseOpenCodeOutput(output);
      expect(result.isError).toBe(true);
      expect(result.errorText).toBe('Request timeout');
    });

    it('parses [Info] line (friendly migration hint, not error)', () => {
      const output =
        '\n\n[Info] OpenCode CLI 首次运行需迁移数据库，本次未产生回复。请稍候几秒后重试。';
      const result = parseOpenCodeOutput(output);
      expect(result.isError).toBe(false);
      expect(result.infoText).toBe(
        'OpenCode CLI 首次运行需迁移数据库，本次未产生回复。请稍候几秒后重试。'
      );
    });
  });

  describe('looksLikeOpenCodeOutput', () => {
    it('returns true for stream format', () => {
      expect(looksLikeOpenCodeOutput('{"type":"step_start","sessionID":"ses_xxx"}')).toBe(true);
      expect(looksLikeOpenCodeOutput('{"type":"text","part":{"text":"hi"}}')).toBe(true);
    });

    it('returns true for legacy format', () => {
      expect(looksLikeOpenCodeOutput('{"type":"result","session_id":"ses_xxx"}')).toBe(true);
    });

    it('returns false for plain text', () => {
      expect(looksLikeOpenCodeOutput('Hello world')).toBe(false);
    });
  });
});
