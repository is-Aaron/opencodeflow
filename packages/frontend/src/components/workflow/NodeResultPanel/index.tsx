/**
 * 节点执行结果侧边栏 - 主组件
 *
 * 优化内容：
 * - 从全屏模态改为右侧侧边栏，不阻断画布交互
 * - 使用通用 ContentBlock 替代独立的 Output/Error 组件
 * - 新增 Variables 区块展示执行变量
 * - OpenCode CLI JSON 输出自动识别并格式化展示
 * - 日志仅在有内容时渲染
 * - OpenCode CLI 结果支持在面板内继续对话
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';

import { CONTENT_BLOCK_ICONS, EMPTY_STATE_ICONS } from '@workspace/shared';

import { ContentBlock } from './components/ContentBlock';
import {
  ContinueConversationSection,
  type FollowUpResult,
  type StreamingFollowUp,
} from './components/ContinueConversationSection';
import { NodeResultPanelFiles } from './components/NodeResultPanelFiles';
import { NodeResultPanelHeader } from './components/NodeResultPanelHeader';
import { NodeResultPanelLogs } from './components/NodeResultPanelLogs';
import { NodeResultPanelMeta } from './components/NodeResultPanelMeta';
import { NodeResultPanelVariables } from './components/NodeResultPanelVariables';
import { OpenCodeCliOutputView } from './components/OpenCodeCliOutputView';
import { looksLikeOpenCodeOutput, parseOpenCodeOutput } from './utils';

import type { NodeExecutionResult } from '../../../types/workflow';
import './styles/NodeResultPanel.css';

interface NodeResultPanelProps {
  nodeName: string;
  result: NodeExecutionResult;
  status?: 'idle' | 'running' | 'success' | 'error' | 'skipped';
  /** 节点开始执行的时间戳（毫秒），用于运行中显示实际已耗时 */
  startedAt?: number;
  /**
   * 嵌入模式：用于弹窗/历史快照内，相对定位填满容器，不占满视口右侧。
   */
  embedded?: boolean;
  onClose: () => void;
  /** 跟进对话结果列表（由父组件持久化，避免关闭面板后丢失） */
  followUpResults?: FollowUpResult[];
  /** 当前正在流式输出的跟进（由父组件管理，关闭面板后仍持续接收，与 Raccoon 一致） */
  streamingFollowUp?: StreamingFollowUp | null;
  /** 发起跟进请求，父组件负责执行流式请求（不 abort，关闭后继续） */
  onStartFollowUp?: (prompt: string) => void;
}

const NodeResultPanel: React.FC<NodeResultPanelProps> = (props) => {
  const {
    nodeName,
    result,
    status,
    startedAt,
    embedded = false,
    onClose,
    followUpResults: followUpResultsProp = [],
    streamingFollowUp: streamingFollowUpProp = null,
    onStartFollowUp,
  } = props;
  const [isClosing, setIsClosing] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const previousActiveElementRef = useRef<HTMLElement | null>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const followUpResults = followUpResultsProp ?? [];
  const streamingFollowUp = onStartFollowUp != null ? streamingFollowUpProp : null;

  // 处理关闭（带动画）— 必须在早期 return 之前调用，遵守 React Hooks 规则
  const handleClose = useCallback(() => {
    setIsClosing(true);
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    closeTimerRef.current = setTimeout(() => {
      closeTimerRef.current = null;
      onClose();
      if (previousActiveElementRef.current) {
        previousActiveElementRef.current.focus();
      }
    }, 200);
  }, [onClose]);

  // 卸载时取消未执行的关闭定时器，避免切换节点后误关闭新面板
  useEffect(() => {
    return () => {
      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
    };
  }, []);

  // 打开时聚焦关闭按钮（仅挂载时执行一次，与 onClose 解耦，避免父组件重渲染导致重复聚焦）
  useEffect(() => {
    const timer = setTimeout(() => {
      const closeButton = panelRef.current?.querySelector('.btn-close') as HTMLElement;
      closeButton?.focus();
    }, 80);
    return () => clearTimeout(timer);
  }, []);

  // 键盘快捷键：ESC 关闭面板
  useEffect(() => {
    // 仅在打开时记录焦点来源，关闭时不再覆盖，以便 handleClose 能正确恢复
    if (!isClosing) {
      previousActiveElementRef.current = document.activeElement as HTMLElement;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isClosing) {
        // 避免外层（执行详情弹窗、WorkflowEditor 等）同一颗 Esc 再关一层
        event.stopPropagation();
        handleClose();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [handleClose, isClosing]);

  // 防御性检查（所有 Hooks 之后，确保每次渲染 Hook 调用顺序一致）
  if (!result && !status) {
    return null;
  }

  const displayResult = result || {
    success: undefined,
    stdout: '',
    stderr: '',
    exitCode: undefined,
    duration: undefined,
    logs: [],
  };

  const safeResult = {
    ...displayResult,
    logs: displayResult.logs || [],
  };

  // 判断各区块是否有内容
  const hasStdout = Boolean(safeResult.stdout?.trim());
  const hasStderr = Boolean(safeResult.stderr?.trim());
  const hasFiles = Boolean(safeResult.modifiedFiles && safeResult.modifiedFiles.length > 0);
  const hasLogs = Boolean(safeResult.logs && safeResult.logs.length > 0);
  const hasVariables = Boolean(
    safeResult.variables && Object.keys(safeResult.variables).length > 0
  );
  const hasContent = hasStdout || hasStderr || hasFiles || hasLogs || hasVariables;

  // 检测是否为 OpenCode CLI 格式输出（JSON 流式）
  const isOpenCodeCli = hasStdout && looksLikeOpenCodeOutput(safeResult.stdout);

  // Session ID：优先用 result.sessionId（后端提取），否则从 stdout 解析（兜底）
  const effectiveSessionId =
    safeResult.sessionId ??
    (isOpenCodeCli ? parseOpenCodeOutput(safeResult.stdout).sessionId : undefined);

  const showContinueConversation = Boolean(effectiveSessionId) && status !== 'running';

  const nodeOutputContent = (
    <>
      {hasStdout && isOpenCodeCli && (
        <OpenCodeCliOutputView content={safeResult.stdout} isStreaming={status === 'running'} />
      )}
      {hasStdout && !isOpenCodeCli && (
        <ContentBlock
          content={safeResult.stdout}
          variant="output"
          title="Stdout"
          icon={CONTENT_BLOCK_ICONS.output}
          autoScroll={status === 'running'}
        />
      )}
      {hasStderr && (
        <ContentBlock
          content={safeResult.stderr}
          variant="error"
          title="Stderr"
          icon={CONTENT_BLOCK_ICONS.error}
          autoScroll={status === 'running'}
        />
      )}
      {hasVariables && safeResult.variables && (
        <NodeResultPanelVariables variables={safeResult.variables} />
      )}
      {hasFiles && safeResult.modifiedFiles && (
        <NodeResultPanelFiles files={safeResult.modifiedFiles} />
      )}
      {hasLogs && <NodeResultPanelLogs logs={safeResult.logs} />}
    </>
  );

  return (
    <div
      ref={panelRef}
      className={`node-result-panel ${embedded ? 'node-result-panel--embedded' : ''} ${isClosing ? 'closing' : ''}`}
      role="complementary"
      aria-labelledby="panel-title"
    >
      <NodeResultPanelHeader nodeName={nodeName} onClose={handleClose} />
      <NodeResultPanelMeta
        result={{ ...safeResult, sessionId: effectiveSessionId ?? safeResult.sessionId }}
        status={status}
        startedAt={startedAt}
      />

      {showContinueConversation && effectiveSessionId && onStartFollowUp ? (
        /* 有继续对话时：节点输出 + 跟进对话 合并到同一区域，流式逻辑由父组件持有，关闭后面板仍持续接收 */
        <div className="continue-conversation-panel">
          <ContinueConversationSection
            followUpResults={followUpResults}
            streamingFollowUp={streamingFollowUp}
            onStartFollowUp={onStartFollowUp}
            nodeOutput={hasContent ? nodeOutputContent : undefined}
          />
        </div>
      ) : (
        <div className="panel-body">
          {hasStdout && isOpenCodeCli && (
            <OpenCodeCliOutputView content={safeResult.stdout} isStreaming={status === 'running'} />
          )}
          {hasStdout && !isOpenCodeCli && (
            <ContentBlock
              content={safeResult.stdout}
              variant="output"
              title="Stdout"
              icon={CONTENT_BLOCK_ICONS.output}
              autoScroll={status === 'running'}
            />
          )}
          {hasStderr && (
            <ContentBlock
              content={safeResult.stderr}
              variant="error"
              title="Stderr"
              icon={CONTENT_BLOCK_ICONS.error}
              autoScroll={status === 'running'}
            />
          )}
          {hasVariables && safeResult.variables && (
            <NodeResultPanelVariables variables={safeResult.variables} />
          )}
          {hasFiles && safeResult.modifiedFiles && (
            <NodeResultPanelFiles files={safeResult.modifiedFiles} />
          )}
          {hasLogs && <NodeResultPanelLogs logs={safeResult.logs} />}

          {status === 'running' && !hasContent && (
            <div className="running-waiting-state" role="status" aria-live="polite">
              <div className="waiting-animation">
                <span className="waiting-dot" />
                <span className="waiting-dot" />
                <span className="waiting-dot" />
              </div>
              <p className="waiting-title">Waiting for output...</p>
              <p className="waiting-description">
                Command running. Output will appear here in real time.
              </p>
            </div>
          )}

          {status !== 'running' && !hasContent && (
            <div className="empty-state" role="status" aria-live="polite">
              <div className="empty-icon" aria-hidden="true">
                {EMPTY_STATE_ICONS.noOutput}
              </div>
              <p className="empty-title">No output</p>
              <p className="empty-description">Node finished with no output.</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default React.memo(NodeResultPanel);
