/**
 * OpenCode CLI 格式化输出视图
 *
 * 将 OpenCode CLI 的原始 JSON 流式输出解析并以人类可读的方式展示：
 * - 主区域：AI 回复文本（清晰排版）
 * - 状态指示：思考中 / 回复中 / 已完成
 * - 元数据：模型、耗时、Session ID
 * - 原始数据：可展开查看原始 JSON
 */

import React, { useMemo, useState, useCallback, useEffect, useRef } from 'react';

import ReactMarkdown from 'react-markdown';

import {
  CLI_OUTPUT_ICONS,
  META_FIELD_ICONS,
  NODE_TYPE_ICONS,
  NODE_TYPES,
  UI_ICONS,
} from '@workspace/shared';
import remarkGfm from 'remark-gfm';

import { useCopy } from '../hooks/useCopy';
import {
  parseOpenCodeOutput,
  type ParsedOpenCodeOutput,
  type ParsedMessage,
  type ToolCallDetails,
} from '../utils';
import '../styles/OpenCodeCliOutput.css';

const CONTENT_PREVIEW_LEN = 200;

function formatToolCallSummary(details: ToolCallDetails): React.ReactNode {
  if (details.command) {
    const display =
      details.command.length > 80 ? `${details.command.slice(0, 80)}…` : details.command;
    return <code className="cli-tool-call-command">{display}</code>;
  }
  if (details.path) {
    const display = details.path.length > 60 ? `${details.path.slice(0, 60)}…` : details.path;
    return <span className="cli-tool-call-path">{display}</span>;
  }
  if (details.files?.length) {
    const list = details.files.length > 5 ? [...details.files.slice(0, 5), '…'] : details.files;
    return <span className="cli-tool-call-files">{list.join(', ')}</span>;
  }
  if (details.targetDirectory) {
    const text = details.globPattern
      ? `${details.targetDirectory} (${details.globPattern})`
      : details.targetDirectory;
    return <span className="cli-tool-call-path">{text}</span>;
  }
  if (details.description) {
    return <span className="cli-tool-call-desc">{details.description}</span>;
  }
  return null;
}

interface ToolCallItemProps {
  message: ParsedMessage;
}

function ToolCallItem({ message }: ToolCallItemProps) {
  const d = message.toolCallDetails;
  const displayName = message.toolName || message.subtype || 'tool';
  const showSubtype = message.subtype && message.subtype !== displayName;
  const isCompleted = message.subtype === 'completed';

  return (
    <li className="cli-tool-call-item">
      <div className="cli-tool-call-header">
        <span className="cli-tool-call-name">{displayName}</span>
        {showSubtype && <span className="cli-tool-call-subtype">({message.subtype})</span>}
        {isCompleted && d?.success !== undefined && (
          <span className={`cli-tool-result-badge ${d.success ? 'success' : 'failure'}`}>
            {d.success ? '✓' : '✗'}
          </span>
        )}
      </div>
      {d && (
        <div className="cli-tool-call-details">
          {formatToolCallSummary(d)}
          {d.exitCode !== undefined && (
            <span className="cli-tool-call-meta">exit {d.exitCode}</span>
          )}
          {d.stdout && <pre className="cli-tool-call-stdout">{d.stdout}</pre>}
          {d.stderr && <pre className="cli-tool-call-stderr">{d.stderr}</pre>}
          {d.interleavedOutput && !d.stdout && !d.stderr && (
            <pre className="cli-tool-call-stdout">{d.interleavedOutput}</pre>
          )}
          {d.content && (
            <pre className="cli-tool-call-content">
              {d.content.length > CONTENT_PREVIEW_LEN
                ? `${d.content.slice(0, CONTENT_PREVIEW_LEN)}…`
                : d.content}
            </pre>
          )}
        </div>
      )}
    </li>
  );
}

interface OpenCodeCliOutputViewProps {
  content: string;
  /** 是否正在执行中（用于流式更新） */
  isStreaming?: boolean;
  /** 是否展示 Raw output 可折叠区块，默认 true */
  showRawOutput?: boolean;
  /** 是否展示 Thinking process 可折叠区块，默认 true。在 Raccoon 对话中可设为 false 以聚焦 AI 回复 */
  showThinkingProcess?: boolean;
  /** 是否展示 Tool calls 可折叠区块，默认 true */
  showToolCalls?: boolean;
  /** 是否展示元数据（模型、耗时、Session），默认 true */
  showMeta?: boolean;
}

export const OpenCodeCliOutputView: React.FC<OpenCodeCliOutputViewProps> = ({
  content,
  isStreaming = false,
  showRawOutput = true,
  showThinkingProcess = true,
  showToolCalls: showToolCallsProp = true,
  showMeta = true,
}) => {
  const { copy, copySuccess } = useCopy();
  const [showRaw, setShowRaw] = useState(false);
  const [showThinking, setShowThinking] = useState(false);
  const [showToolCalls, setShowToolCalls] = useState(false);
  const responseRef = useRef<HTMLDivElement>(null);
  const [followOutput, setFollowOutput] = useState(true);

  const parsed: ParsedOpenCodeOutput = useMemo(() => parseOpenCodeOutput(content), [content]);

  // 自动滚动到底部（流式模式）
  useEffect(() => {
    if (isStreaming && followOutput && responseRef.current) {
      const el = responseRef.current;
      requestAnimationFrame(() => {
        el.scrollTop = el.scrollHeight;
      });
    }
  }, [parsed.responseText, isStreaming, followOutput]);

  const handleScroll = useCallback(() => {
    if (!isStreaming || !responseRef.current) return;
    const el = responseRef.current;
    const isAtBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 30;
    setFollowOutput(isAtBottom);
  }, [isStreaming]);

  const handleCopyResponse = useCallback(() => {
    copy(parsed.responseText, 'response');
  }, [copy, parsed.responseText]);

  const handleCopyRaw = useCallback(() => {
    copy(content, 'raw');
  }, [copy, content]);

  // 流式阶段文案
  const phaseLabel = useMemo(() => {
    if (!isStreaming) return null;
    switch (parsed.streamingPhase) {
      case 'init':
        return 'Initializing...';
      case 'thinking':
        return 'Thinking...';
      case 'responding':
        return 'Responding...';
      default:
        return null;
    }
  }, [isStreaming, parsed.streamingPhase]);

  const hasResponse = parsed.responseText.trim().length > 0;

  return (
    <div className="cli-output-view" role="region" aria-label="OpenCode CLI output">
      {/* 回复区域 */}
      <div className="cli-response-section">
        <div className="cli-section-header">
          <div className="cli-section-title">
            <span className="cli-icon" aria-hidden="true">
              {CLI_OUTPUT_ICONS.response}
            </span>
            <h3>AI response</h3>
            {phaseLabel && (
              <span className="cli-phase-badge">
                <span className="cli-phase-dot" />
                {phaseLabel}
              </span>
            )}
            {!isStreaming && parsed.streamingPhase === 'completed' && (
              <span className={`cli-status-badge ${parsed.isSuccess ? 'success' : 'error'}`}>
                {parsed.isSuccess ? 'Success' : 'Failed'}
              </span>
            )}
          </div>
          <div className="cli-header-actions">
            {hasResponse && (
              <button
                className={`btn-copy ${copySuccess === 'response' ? 'copied' : ''}`}
                onClick={handleCopyResponse}
                type="button"
                aria-label="Copy response"
              >
                {copySuccess === 'response' ? `${UI_ICONS.copied} Copied` : `${UI_ICONS.copy} Copy`}
              </button>
            )}
          </div>
        </div>

        {hasResponse ? (
          <div
            ref={responseRef}
            className="cli-response-content"
            onScroll={isStreaming ? handleScroll : undefined}
          >
            <div className="cli-response-text cli-response-markdown">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{parsed.responseText}</ReactMarkdown>
            </div>
            {isStreaming && !followOutput && (
              <button
                className="btn-scroll-bottom"
                onClick={() => {
                  if (responseRef.current) {
                    responseRef.current.scrollTop = responseRef.current.scrollHeight;
                    setFollowOutput(true);
                  }
                }}
                type="button"
              >
                ↓ Follow latest output
              </button>
            )}
          </div>
        ) : isStreaming ? (
          <div className="cli-response-placeholder">
            <div className="cli-typing-indicator">
              <span />
              <span />
              <span />
            </div>
            <p>Waiting for AI response...</p>
          </div>
        ) : parsed.infoText ? (
          <div className="cli-response-placeholder cli-response-info">
            <p className="cli-info-text">{parsed.infoText}</p>
          </div>
        ) : parsed.isError && parsed.errorText ? (
          <div className="cli-response-placeholder cli-response-error">
            <p className="cli-error-text">{parsed.errorText}</p>
          </div>
        ) : (
          <div className="cli-response-placeholder">
            <p>
              {parsed.messages.some((m) => m.type === 'tool_call') && parsed.isSuccess
                ? 'No text response (see Tool calls below)'
                : 'No response'}
            </p>
          </div>
        )}
      </div>

      {/* 思考过程（可折叠），可通过 showThinkingProcess 关闭 */}
      {showThinkingProcess && parsed.hasThinking && parsed.thinkingText && (
        <div className="cli-thinking-section">
          <button
            className="cli-collapsible-header"
            onClick={() => setShowThinking(!showThinking)}
            type="button"
            aria-expanded={showThinking}
          >
            <span className="cli-expand-icon">
              {showThinking ? UI_ICONS.expandDown : UI_ICONS.expandRight}
            </span>
            <span className="cli-icon" aria-hidden="true">
              {CLI_OUTPUT_ICONS.thinking}
            </span>
            <span>Thinking process</span>
          </button>
          {showThinking && <pre className="cli-thinking-content">{parsed.thinkingText}</pre>}
        </div>
      )}

      {/* 工具调用（可折叠），可通过 showToolCalls 关闭 */}
      {showToolCallsProp &&
        (() => {
          const toolCalls = parsed.messages.filter((m) => m.type === 'tool_call');
          if (toolCalls.length === 0) return null;
          return (
            <div className="cli-tool-calls-section">
              <button
                className="cli-collapsible-header"
                onClick={() => setShowToolCalls(!showToolCalls)}
                type="button"
                aria-expanded={showToolCalls}
              >
                <span className="cli-expand-icon">
                  {showToolCalls ? UI_ICONS.expandDown : UI_ICONS.expandRight}
                </span>
                <span className="cli-icon" aria-hidden="true">
                  {CLI_OUTPUT_ICONS.toolCall}
                </span>
                <span>Tool calls</span>
                <span className="cli-raw-badge">{toolCalls.length}</span>
              </button>
              {showToolCalls && (
                <ul className="cli-tool-calls-list">
                  {toolCalls.map((msg, i) => (
                    <ToolCallItem key={`tool-${i}`} message={msg} />
                  ))}
                </ul>
              )}
            </div>
          );
        })()}

      {/* 执行信息，可通过 showMeta 关闭 */}
      {showMeta && (
        <div className="cli-meta-section">
          <div className="cli-meta-items">
            {parsed.model && (
              <span className="cli-meta-item" title="AI model">
                {NODE_TYPE_ICONS[NODE_TYPES.OPENCODE_CLI]} {parsed.model}
              </span>
            )}
            {parsed.durationMs != null && (
              <span className="cli-meta-item" title="Execution time">
                {META_FIELD_ICONS.executionTime} {(parsed.durationMs / 1000).toFixed(1)}s
              </span>
            )}
            {parsed.sessionId && (
              <span
                className="cli-meta-item cli-meta-session"
                title={`Session: ${parsed.sessionId}`}
              >
                {META_FIELD_ICONS.session} {parsed.sessionId.substring(0, 8)}...
              </span>
            )}
          </div>
        </div>
      )}

      {/* 原始输出（可折叠），可通过 showRawOutput 关闭 */}
      {showRawOutput && (
        <div className="cli-raw-section">
          <button
            className="cli-collapsible-header"
            onClick={() => setShowRaw(!showRaw)}
            type="button"
            aria-expanded={showRaw}
          >
            <span className="cli-expand-icon">
              {showRaw ? UI_ICONS.expandDown : UI_ICONS.expandRight}
            </span>
            <span className="cli-icon" aria-hidden="true">
              {CLI_OUTPUT_ICONS.raw}
            </span>
            <span>Raw output</span>
            <span className="cli-raw-badge">{content.length.toLocaleString()} chars</span>
          </button>
          {showRaw && (
            <div className="cli-raw-content-wrapper">
              <div className="cli-raw-toolbar">
                <button
                  className={`btn-copy ${copySuccess === 'raw' ? 'copied' : ''}`}
                  onClick={handleCopyRaw}
                  type="button"
                >
                  {copySuccess === 'raw'
                    ? `${UI_ICONS.copied} Copied`
                    : `${UI_ICONS.copy} Copy raw`}
                </button>
              </div>
              <pre className="cli-raw-content">{content}</pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
