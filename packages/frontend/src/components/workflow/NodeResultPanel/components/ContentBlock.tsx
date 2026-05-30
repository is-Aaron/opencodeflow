/**
 * 通用代码内容块组件
 * 合并了 Output 和 Error 的公共逻辑：截断、复制、展开
 * 支持 autoScroll：流式输出时自动滚动到底部
 */
import React, { useCallback, useMemo, useState, useEffect, useRef } from 'react';

import { UI_ICONS } from '@workspace/shared';

import { useCopy } from '../hooks/useCopy';
import '../styles/Output.css';

interface ContentBlockProps {
  /** 要展示的文本内容 */
  content: string;
  /** 内容类型：决定样式风格 */
  variant: 'output' | 'error';
  /** 区块标题 */
  title: string;
  /** 标题图标 */
  icon: string;
  /** 是否自动滚动到底部（流式输出时启用） */
  autoScroll?: boolean;
}

const MAX_CONTENT_LENGTH = 100000; // 100KB 截断阈值

export const ContentBlock: React.FC<ContentBlockProps> = ({
  content,
  variant,
  title,
  icon,
  autoScroll = false,
}) => {
  const { copy, copySuccess } = useCopy();
  const [showFull, setShowFull] = useState(false);
  const [followOutput, setFollowOutput] = useState(true); // 用户可切换是否跟随
  const preRef = useRef<HTMLPreElement>(null);
  const copyKey = `content-${variant}`;

  const isTruncated = content.length > MAX_CONTENT_LENGTH;

  const displayContent = useMemo(() => {
    if (showFull || !isTruncated) return content;
    const half = MAX_CONTENT_LENGTH / 2;
    const head = content.substring(0, half);
    const tail = content.substring(content.length - half);
    const omitted = content.length - MAX_CONTENT_LENGTH;
    return `${head}\n\n... [truncated ${omitted.toLocaleString()} chars] ...\n\n${tail}`;
  }, [content, showFull, isTruncated]);

  // 自动滚动到底部
  useEffect(() => {
    if (autoScroll && followOutput && preRef.current) {
      const el = preRef.current;
      // requestAnimationFrame 确保在 DOM 更新后滚动
      requestAnimationFrame(() => {
        el.scrollTop = el.scrollHeight;
      });
    }
  }, [displayContent, autoScroll, followOutput]);

  // 检测用户是否手动向上滚动（自动暂停跟随）
  const handleScroll = useCallback(() => {
    if (!autoScroll || !preRef.current) return;
    const el = preRef.current;
    const isAtBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 30;
    setFollowOutput(isAtBottom);
  }, [autoScroll]);

  const handleCopy = useCallback(() => {
    copy(content, copyKey);
  }, [copy, content, copyKey]);

  const handleScrollToBottom = useCallback(() => {
    if (preRef.current) {
      preRef.current.scrollTop = preRef.current.scrollHeight;
      setFollowOutput(true);
    }
  }, []);

  const isCopied = copySuccess === copyKey;

  return (
    <div
      className="content-section"
      role={variant === 'error' ? 'alert' : 'region'}
      aria-label={title}
    >
      <div className="section-header">
        <div className="section-title">
          <span className="section-icon" aria-hidden="true">
            {icon}
          </span>
          <h3>{title}</h3>
          {/* 流式指示器 */}
          {autoScroll && (
            <span className="streaming-indicator" aria-label="Live updating">
              <span className="streaming-dot" />
              Live
            </span>
          )}
          {isTruncated && (
            <span
              className="section-badge"
              aria-label={`Original length: ${content.length.toLocaleString()} chars`}
            >
              {content.length.toLocaleString()} chars
            </span>
          )}
        </div>
        <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
          {isTruncated && !showFull && (
            <button
              className="btn-show-all"
              onClick={() => setShowFull(true)}
              type="button"
              aria-label="Show full content"
            >
              Show all
            </button>
          )}
          <button
            className={`btn-copy ${isCopied ? 'copied' : ''}`}
            onClick={handleCopy}
            type="button"
            aria-label={isCopied ? 'Copied to clipboard' : `Copy ${title}`}
          >
            {isCopied ? `${UI_ICONS.copied} Copied` : `${UI_ICONS.copy} Copy`}
          </button>
        </div>
      </div>
      <div className="code-container">
        <pre
          ref={preRef}
          className={variant === 'error' ? 'content-error' : 'content-output'}
          role="textbox"
          aria-readonly="true"
          aria-label={`${title} content`}
          onScroll={autoScroll ? handleScroll : undefined}
        >
          {displayContent}
        </pre>
        {/* 回到底部按钮：流式输出且用户滚动离开底部时显示 */}
        {autoScroll && !followOutput && (
          <button
            className="btn-scroll-bottom"
            onClick={handleScrollToBottom}
            type="button"
            aria-label="Scroll to bottom"
          >
            ↓ Follow latest output
          </button>
        )}
      </div>
    </div>
  );
};
