/**
 * 节点结果面板头部组件
 * 优化：使用 React.memo 和 useCallback 优化性能
 */
import React, { useCallback } from 'react';

import { SECTION_ICONS } from '@workspace/shared';
import '../styles/Header.css';
import '../styles/NodeResultPanel.css';

interface NodeResultPanelHeaderProps {
  nodeName: string;
  onClose: () => void;
}

export const NodeResultPanelHeader: React.FC<NodeResultPanelHeaderProps> = ({
  nodeName,
  onClose,
}) => {
  const handleClose = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      onClose();
    },
    [onClose]
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onClose();
      }
    },
    [onClose]
  );

  return (
    <div className="node-result-panel-header">
      <div className="header-left">
        <div className="header-icon" aria-hidden="true">
          {SECTION_ICONS.header}
        </div>
        <div>
          <h2 id="panel-title">{nodeName}</h2>
          <p className="header-subtitle">Execution result details</p>
        </div>
      </div>
      <button
        className="btn-close"
        onClick={handleClose}
        onKeyDown={handleKeyDown}
        aria-label="Close panel"
        type="button"
      >
        <svg width="16" height="16" viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path
            d="M15 5L5 15M5 5l10 10"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      </button>
    </div>
  );
};
