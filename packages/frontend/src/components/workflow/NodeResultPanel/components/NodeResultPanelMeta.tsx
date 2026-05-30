/**
 * 节点结果面板元信息组件
 * 优化：实时计时器、简化布局、条件展示
 */
import React, { useMemo, useState, useEffect } from 'react';

import { META_FIELD_ICONS, NODE_STATUS_ICONS } from '@workspace/shared';

import { formatDuration } from '../utils';

import type { NodeExecutionResult, NodeStatus } from '../../../../types/workflow';

import '../styles/Meta.css';

interface NodeResultPanelMetaProps {
  result: NodeExecutionResult;
  status?: NodeStatus;
  /** 节点开始执行的时间戳（毫秒），用于运行中显示实际已耗时 */
  startedAt?: number;
}

export const NodeResultPanelMeta: React.FC<NodeResultPanelMetaProps> = ({
  result,
  status,
  startedAt,
}) => {
  // ===== 实时计时器：执行中显示已耗时（使用节点实际开始时间，避免打开面板时从 0 重新计算） =====
  const baseTime = status === 'running' && typeof startedAt === 'number' ? startedAt : null;
  const [elapsed, setElapsed] = useState(() => (baseTime ? Date.now() - baseTime : 0));

  useEffect(() => {
    if (status === 'running' && typeof startedAt === 'number') {
      const tick = () => setElapsed(Date.now() - startedAt);
      tick(); // 立即同步更新，避免闪烁
      const interval = setInterval(tick, 100);
      return () => clearInterval(interval);
    }
    setElapsed(0);
    return undefined;
  }, [status, startedAt]);

  // ===== 格式化数据 =====
  const formattedDuration = useMemo(
    () => (result.duration ? formatDuration(result.duration) : null),
    [result.duration]
  );

  const sessionIdDisplay = useMemo(
    () => (result.sessionId ? `${result.sessionId.substring(0, 8)}...` : null),
    [result.sessionId]
  );

  const statusDisplay = useMemo(() => {
    if (status === 'running')
      return { text: 'Running', icon: NODE_STATUS_ICONS.running, class: 'status-running' };
    if (status === 'success')
      return { text: 'Success', icon: NODE_STATUS_ICONS.success, class: 'status-success' };
    if (status === 'error')
      return { text: 'Failed', icon: NODE_STATUS_ICONS.error, class: 'status-error' };
    if (status === 'skipped')
      return { text: 'Skipped', icon: NODE_STATUS_ICONS.skipped, class: 'status-skipped' };
    if (status === 'idle')
      return { text: 'Pending', icon: NODE_STATUS_ICONS.idle, class: 'status-idle' };

    // Backward compat: infer from result.success
    if (result.success === true)
      return { text: 'Success', icon: NODE_STATUS_ICONS.success, class: 'status-success' };
    if (result.success === false)
      return { text: 'Failed', icon: NODE_STATUS_ICONS.error, class: 'status-error' };
    return { text: 'Unknown', icon: NODE_STATUS_ICONS.unknown, class: 'status-unknown' };
  }, [status, result.success]);

  const exitCodeDisplay = useMemo(() => {
    if (status === 'running' || status === 'idle' || result.exitCode === undefined) {
      return '-';
    }
    return result.exitCode;
  }, [status, result.exitCode]);

  // ===== 渲染：单行紧凑布局 =====
  const durationLabel = status === 'running' ? 'Elapsed' : 'Duration';
  const durationValue =
    status === 'running' ? formatDuration(elapsed) : (formattedDuration ?? null);

  return (
    <div className="node-result-panel-meta" role="region" aria-label="Execution metadata">
      <div className="meta-inline">
        <div className="meta-item-compact">
          <span className="meta-icon-compact" aria-hidden="true">
            {statusDisplay.icon}
          </span>
          <span className="meta-label-compact">Status</span>
          <span className={`meta-value-compact ${statusDisplay.class}`}>{statusDisplay.text}</span>
        </div>
        <span className="meta-sep" aria-hidden="true" />
        <div className="meta-item-compact">
          <span className="meta-icon-compact" aria-hidden="true">
            {META_FIELD_ICONS.exitCode}
          </span>
          <span className="meta-label-compact">Exit code</span>
          <span className="meta-value-compact">{exitCodeDisplay}</span>
        </div>
        {(durationValue || sessionIdDisplay) && <span className="meta-sep" aria-hidden="true" />}
        {durationValue && (
          <>
            <div className="meta-item-compact">
              <span className="meta-icon-compact" aria-hidden="true">
                {META_FIELD_ICONS.duration}
              </span>
              <span className="meta-label-compact">{durationLabel}</span>
              <span
                className={`meta-value-compact ${status === 'running' ? 'status-running' : ''}`}
              >
                {durationValue}
              </span>
            </div>
            {sessionIdDisplay && <span className="meta-sep" aria-hidden="true" />}
          </>
        )}
        {sessionIdDisplay && (
          <div className="meta-item-compact">
            <span className="meta-icon-compact" aria-hidden="true">
              {META_FIELD_ICONS.session}
            </span>
            <span className="meta-label-compact">Session ID</span>
            <span
              className="meta-value-compact session-id"
              title={result.sessionId || undefined}
              aria-label={`Session ID: ${result.sessionId}`}
            >
              {sessionIdDisplay}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
