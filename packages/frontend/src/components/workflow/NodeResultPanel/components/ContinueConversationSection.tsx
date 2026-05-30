/**
 * 继续对话区块
 *
 * 当 OpenCode CLI 节点执行完成且返回 sessionId 时显示。
 * 用户可输入跟进提示词，在面板内直接继续对话，无需新建节点。
 *
 * 流式逻辑由父组件（WorkflowEditor）持有，关闭面板后请求继续在后台执行，
 * 与 Raccoon 一样实现「关闭再打开仍能持续接收」的能力。
 */

import React, { useState, useCallback } from 'react';

import { CLI_OUTPUT_ICONS } from '@workspace/shared';

import { IMEAwareTextarea } from '../../../IMEAwareFields';
import { looksLikeOpenCodeOutput } from '../utils';

import { ContentBlock } from './ContentBlock';
import { OpenCodeCliOutputView } from './OpenCodeCliOutputView';

import '../styles/ContinueConversation.css';

export interface FollowUpResult {
  prompt: string;
  stdout: string;
  success: boolean;
  sessionId?: string;
}

/** 正在流式输出的单条跟进（由父组件持久化，面板关闭后仍持续更新） */
export interface StreamingFollowUp {
  prompt: string;
  output: string;
}

interface ContinueConversationSectionProps {
  /** 跟进结果列表（用户多次跟进时追加） */
  followUpResults: FollowUpResult[];
  /** 当前正在流式输出的跟进（由父组件管理，面板关闭后仍持续接收） */
  streamingFollowUp: StreamingFollowUp | null;
  /** 发起跟进请求，父组件负责执行流式请求 */
  onStartFollowUp: (prompt: string) => void;
  /** 节点执行结果（stdout/stderr 等），嵌入到继续对话区域内以增加空间 */
  nodeOutput?: React.ReactNode;
}

export const ContinueConversationSection: React.FC<ContinueConversationSectionProps> = ({
  followUpResults,
  streamingFollowUp,
  onStartFollowUp,
  nodeOutput,
}) => {
  const [prompt, setPrompt] = useState('');
  const isSubmitting = Boolean(streamingFollowUp);

  const handleSubmit = useCallback(() => {
    const trimmed = prompt.trim();
    if (!trimmed || isSubmitting) return;
    setPrompt('');
    onStartFollowUp(trimmed);
  }, [prompt, isSubmitting, onStartFollowUp]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        if (isSubmitting) return; // 响应中不可发送，Enter 插入换行
        e.preventDefault();
        handleSubmit();
      }
    },
    [handleSubmit, isSubmitting]
  );

  return (
    <div className="continue-conversation-section" role="region" aria-label="Continue conversation">
      <div className="continue-conversation-body">
        {nodeOutput && <div className="continue-conversation-node-output">{nodeOutput}</div>}
        {(followUpResults.length > 0 || streamingFollowUp) && (
          <div className="continue-conversation-results">
            {followUpResults.map((fr, idx) => (
              <div key={idx} className="follow-up-result-item">
                <div className="follow-up-prompt-bubble">
                  <strong>You:</strong> {fr.prompt}
                </div>
                <div className="follow-up-response">
                  {fr.stdout ? (
                    looksLikeOpenCodeOutput(fr.stdout) ? (
                      <OpenCodeCliOutputView content={fr.stdout} isStreaming={false} />
                    ) : (
                      <ContentBlock
                        content={fr.stdout}
                        variant={fr.success ? 'output' : 'error'}
                        title="AI response"
                        icon={CLI_OUTPUT_ICONS.response}
                      />
                    )
                  ) : (
                    <div className="follow-up-error">No response</div>
                  )}
                </div>
              </div>
            ))}
            {streamingFollowUp && (
              <div className="follow-up-result-item">
                <div className="follow-up-prompt-bubble">
                  <strong>You:</strong> {streamingFollowUp.prompt}
                </div>
                <div
                  className="follow-up-response"
                  role="region"
                  aria-live="polite"
                  aria-label="AI response stream"
                >
                  {streamingFollowUp.output ? (
                    looksLikeOpenCodeOutput(streamingFollowUp.output) ? (
                      <OpenCodeCliOutputView content={streamingFollowUp.output} isStreaming />
                    ) : (
                      <ContentBlock
                        content={streamingFollowUp.output}
                        variant="output"
                        title="AI response"
                        icon={CLI_OUTPUT_ICONS.response}
                        autoScroll
                      />
                    )
                  ) : (
                    <div className="follow-up-response-placeholder">
                      <div className="follow-up-typing-indicator">
                        <span />
                        <span />
                        <span />
                      </div>
                      <span>Waiting for AI response...</span>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="continue-conversation-input-row">
        <div className="continue-conversation-header">
          <span className="continue-conversation-icon" aria-hidden="true">
            {CLI_OUTPUT_ICONS.response}
          </span>
          <h3>Continue conversation</h3>
          <p className="continue-conversation-hint-inline">
            AI will remember prior context. Enter a follow-up below.
          </p>
        </div>
        <IMEAwareTextarea
          className="continue-conversation-input"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="e.g. Explain the changes you made, or add unit tests"
          rows={2}
          aria-label={
            isSubmitting
              ? 'Follow-up prompt (can type, cannot send while AI responds)'
              : 'Follow-up prompt'
          }
        />
        <button
          type="button"
          className="continue-conversation-send"
          onClick={handleSubmit}
          disabled={!prompt.trim() || isSubmitting}
          aria-label={isSubmitting ? 'Sending...' : 'Send follow-up'}
        >
          {isSubmitting ? 'Sending...' : 'Send'}
        </button>
      </div>
    </div>
  );
};
