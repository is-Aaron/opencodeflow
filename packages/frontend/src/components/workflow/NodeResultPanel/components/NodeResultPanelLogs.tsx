/**
 * 节点结果面板日志组件
 * 优化：使用 useMemo 缓存计算结果，使用稳定的 key
 */
import React, { useMemo, useState } from 'react';

import { CONTENT_BLOCK_ICONS, LOG_LEVEL_ICONS } from '@workspace/shared';

import { formatTime } from '../utils';

import type { NodeExecutionResult } from '../../../../types/workflow';
import '../styles/Logs.css';
import '../styles/NodeResultPanel.css';

/**
 * 日志条目类型
 */
interface LogEntry {
  level: string;
  message: string;
  timestamp: string;
  data?: Record<string, unknown>;
}

interface NodeResultPanelLogsProps {
  logs: NonNullable<NodeExecutionResult['logs']> | LogEntry[];
}

const getLevelIcon = (level: string): string => {
  return LOG_LEVEL_ICONS[level as keyof typeof LOG_LEVEL_ICONS] ?? LOG_LEVEL_ICONS.info;
};

const MAX_VISIBLE_LOGS = 100; // 最多显示100条日志，超过则显示"查看更多"

export const NodeResultPanelLogs: React.FC<NodeResultPanelLogsProps> = ({ logs }) => {
  const [showAll, setShowAll] = useState(false);

  // 使用 useMemo 缓存格式化后的日志列表
  const formattedLogs = useMemo(
    () =>
      logs.map((log: LogEntry, index: number) => ({
        ...log,
        formattedTime: formatTime(log.timestamp),
        levelClass: `log-level-${log.level}`,
        levelIcon: getLevelIcon(log.level),
        hasData: Boolean(log.data && Object.keys(log.data).length > 0),
        // 使用 timestamp + index 作为稳定的 key
        key: `${log.timestamp}-${index}`,
      })),
    [logs]
  );

  // 如果日志数量超过阈值，只显示部分
  const visibleLogs = useMemo(() => {
    if (showAll || logs.length <= MAX_VISIBLE_LOGS) {
      return formattedLogs;
    }
    return formattedLogs.slice(-MAX_VISIBLE_LOGS); // 显示最近100条
  }, [formattedLogs, showAll, logs.length]);

  const hasMoreLogs = logs.length > MAX_VISIBLE_LOGS && !showAll;

  return (
    <div className="content-section" role="region" aria-label="Execution logs">
      <div className="section-header">
        <div className="section-title">
          <span className="section-icon" aria-hidden="true">
            {CONTENT_BLOCK_ICONS.logs}
          </span>
          <h3>Execution logs</h3>
          <span className="section-badge" aria-label={`${logs.length} log entries`}>
            {logs.length}
          </span>
        </div>
      </div>
      {hasMoreLogs && (
        <div className="log-warning" role="alert">
          <span>
            {CONTENT_BLOCK_ICONS.warning} Many logs ({logs.length}). Showing last {MAX_VISIBLE_LOGS}{' '}
            only
          </span>
          <button
            className="btn-show-all"
            onClick={() => setShowAll(true)}
            type="button"
            aria-label={`Show all ${logs.length} logs`}
          >
            Show all
          </button>
        </div>
      )}
      {logs.length === 0 ? (
        <div className="log-empty-state" role="status" aria-live="polite">
          <div className="log-empty-icon" aria-hidden="true">
            {CONTENT_BLOCK_ICONS.logsEmpty}
          </div>
          <p className="log-empty-text">No logs</p>
        </div>
      ) : (
        <div className="log-list" role="list">
          {visibleLogs.map((log) => (
            <div key={log.key} className={`log-item ${log.levelClass}`} role="listitem">
              <div className="log-header">
                <span className="log-icon" aria-label={`${log.level} level`}>
                  {log.levelIcon}
                </span>
                <time className="log-time" dateTime={log.timestamp}>
                  {log.formattedTime}
                </time>
                <span className="log-level-badge" aria-label={`Log level: ${log.level}`}>
                  {log.level.toUpperCase()}
                </span>
              </div>
              <div className="log-message">{log.message}</div>
              {log.hasData && (
                <details className="log-details">
                  <summary className="log-details-summary">View details</summary>
                  <pre className="log-data" role="textbox" aria-readonly="true">
                    {JSON.stringify(log.data, null, 2)}
                  </pre>
                </details>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
