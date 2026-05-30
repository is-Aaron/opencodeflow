/**
 * 执行活动：正在运行的工作流；可选地组合历史快照列表（仅 Execution History 页挂载）
 *
 * 「正在运行」数据来自 `RunningExecutionsProvider`（全局单例轮询），与侧栏 `RunningIndicator` 等共享。
 * 点击历史项在弹窗中查看详情（与编辑器 Execution history 一致）
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';

import { createPortal } from 'react-dom';

import { useRunningExecutionsData } from '../contexts/RunningExecutionsContext';
import {
  ExecutionDetailView,
  formatDatetime,
  formatDuration,
  getExecutionSnapshotById,
  isAbortError,
  listExecutionSnapshots,
  type ExecutionSnapshotDetail,
  type ExecutionSnapshotMeta,
} from '../executionSnapshot';

import './RunningExecutions.css';

const HISTORY_PAGE_SIZE = 20;

function formatElapsed(iso: string): string {
  const start = new Date(iso).getTime();
  const now = Date.now();
  const sec = Math.floor((now - start) / 1000);
  if (sec < 60) return `${sec}s`;
  const min = Math.floor(sec / 60);
  const s = sec % 60;
  if (min < 60) return `${min}m ${s}s`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${h}h ${m}m`;
}

/** 仅「正在运行」：读全局 Context，不单独轮询 */
function RunningExecutionsSection({ className }: { className: string }) {
  const { executions: running, loading: runningLoading } = useRunningExecutionsData();

  return (
    <section className="exec-section exec-activity__section">
      <h3
        className="exec-section__title exec-activity__title"
        onClick={() => window.dispatchEvent(new CustomEvent('app:refresh-running'))}
        title="Click to refresh"
      >
        Running{' '}
        {!runningLoading && <span className={`${className}__count`}>({running.length})</span>}
      </h3>
      {runningLoading && running.length === 0 ? (
        <p className="exec-activity__hint">Loading…</p>
      ) : running.length === 0 ? (
        <p className="exec-activity__empty">No workflows running.</p>
      ) : (
        <ul className={`${className}__list`}>
          {running.map((exec) => (
            <li key={exec.id} className={`${className}__item`}>
              <div className={`${className}__item-header`}>
                <span
                  className={`${className}__badge ${className}__badge--manual`}
                  title="Manual trigger"
                >
                  Manual
                </span>
                <span className={`${className}__name`}>{exec.workflowName}</span>
              </div>
              <div className={`${className}__item-meta`}>
                {exec.currentNodeName && (
                  <span className={`${className}__node`}>Executing: {exec.currentNodeName}</span>
                )}
                <span className={`${className}__elapsed`}>{formatElapsed(exec.startedAt)}</span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** 历史列表 + 详情弹窗：仅在 Execution History 路由挂载 */
function ExecutionSnapshotsHistory() {
  const [historyItems, setHistoryItems] = useState<ExecutionSnapshotMeta[]>([]);
  const [historyTotal, setHistoryTotal] = useState(0);
  const [historyPage, setHistoryPage] = useState(0);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [historyRefreshTick, setHistoryRefreshTick] = useState(0);
  const [detail, setDetail] = useState<ExecutionSnapshotDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const detailAbortRef = useRef<AbortController | null>(null);
  /** 防止「新点击已开始、旧请求 abort 后 finally 把 loading 关掉」导致弹层瞬间卸载，看起来像点击无效 */
  const detailRequestGenRef = useRef(0);
  const historyRequestIdRef = useRef(0);

  const fetchHistory = useCallback(async () => {
    const reqId = ++historyRequestIdRef.current;
    setHistoryLoading(true);
    setHistoryError(null);
    try {
      const { items, total } = await listExecutionSnapshots({
        limit: HISTORY_PAGE_SIZE,
        offset: historyPage * HISTORY_PAGE_SIZE,
      });
      if (reqId !== historyRequestIdRef.current) return;
      setHistoryItems(items);
      setHistoryTotal(total);
    } catch (err) {
      if (reqId !== historyRequestIdRef.current) return;
      setHistoryError(err instanceof Error ? err.message : 'Failed to load history');
      setHistoryItems([]);
      setHistoryTotal(0);
    } finally {
      if (reqId === historyRequestIdRef.current) {
        setHistoryLoading(false);
      }
    }
  }, [historyPage]);

  useEffect(() => {
    const maxPage =
      historyTotal <= 0 ? 0 : Math.max(0, Math.ceil(historyTotal / HISTORY_PAGE_SIZE) - 1);
    if (historyPage > maxPage) {
      setHistoryPage(maxPage);
    }
  }, [historyTotal, historyPage]);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory, historyRefreshTick]);

  useEffect(() => {
    return () => {
      historyRequestIdRef.current += 1;
    };
  }, []);

  useEffect(() => {
    const bump = () => setHistoryRefreshTick((t) => t + 1);
    window.addEventListener('app:refresh-running', bump);
    return () => window.removeEventListener('app:refresh-running', bump);
  }, []);

  useEffect(() => {
    const onComplete = () => {
      setHistoryPage(0);
      setHistoryRefreshTick((t) => t + 1);
    };
    window.addEventListener('app:execution-complete', onComplete);
    return () => window.removeEventListener('app:execution-complete', onComplete);
  }, []);

  const handleHistoryItemClick = useCallback(async (item: ExecutionSnapshotMeta) => {
    const gen = ++detailRequestGenRef.current;
    detailAbortRef.current?.abort();
    const ac = new AbortController();
    detailAbortRef.current = ac;
    setDetailLoading(true);
    setDetailError(null);
    try {
      const snap = await getExecutionSnapshotById(item.id, ac.signal);
      if (gen !== detailRequestGenRef.current) return;
      setDetail(snap);
    } catch (err) {
      if (gen !== detailRequestGenRef.current) return;
      if (isAbortError(err)) return;
      setDetailError(err instanceof Error ? err.message : 'Failed to load detail');
      setDetail(null);
    } finally {
      if (gen === detailRequestGenRef.current) {
        setDetailLoading(false);
      }
    }
  }, []);

  const closeDetail = useCallback(() => {
    detailAbortRef.current?.abort();
    detailRequestGenRef.current += 1;
    setDetail(null);
    setDetailError(null);
    setDetailLoading(false);
  }, []);

  useEffect(() => {
    return () => {
      detailAbortRef.current?.abort();
      detailRequestGenRef.current += 1;
    };
  }, []);

  useEffect(() => {
    if (!detail && !detailLoading && !detailError) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        closeDetail();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [detail, detailLoading, detailError, closeDetail]);

  const totalHistoryPages = Math.max(1, Math.ceil(historyTotal / HISTORY_PAGE_SIZE));
  const hasPrev = historyPage > 0;
  const hasNext = historyPage < totalHistoryPages - 1;

  return (
    <>
      <section className="exec-section exec-activity__section">
        <h3 className="exec-section__title exec-activity__title">History</h3>
        {historyError && (
          <p className="exec-activity__error" role="alert">
            {historyError}
          </p>
        )}
        {historyLoading && historyItems.length === 0 && !historyError ? (
          <p className="exec-activity__hint">Loading…</p>
        ) : !historyLoading && historyItems.length === 0 && !historyError ? (
          <p className="exec-activity__empty">No execution history yet.</p>
        ) : !historyError ? (
          <>
            <ul className="exec-activity__history-list">
              {historyItems.map((item) => (
                <li key={item.id} className="exec-activity__history-list-row" role="presentation">
                  <button
                    type="button"
                    className="exec-activity__history-item"
                    onClick={() => void handleHistoryItemClick(item)}
                  >
                    <span
                      className={`exec-activity__history-badge ${
                        item.success
                          ? 'exec-activity__history-badge--ok'
                          : 'exec-activity__history-badge--fail'
                      }`}
                    >
                      {item.success ? 'OK' : 'Fail'}
                    </span>
                    <div className="exec-activity__history-body">
                      <div className="exec-activity__history-main">
                        <span className="exec-activity__history-name">{item.workflowName}</span>
                        <span className="exec-activity__history-meta">
                          {formatDuration(item.totalDurationMs)}
                        </span>
                      </div>
                      <span className="exec-activity__history-date" title={item.finishedAt}>
                        {formatDatetime(item.finishedAt)}
                      </span>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
            {historyTotal > HISTORY_PAGE_SIZE && (
              <div className="exec-activity__pager">
                <button
                  type="button"
                  className="exec-activity__pager-btn"
                  disabled={!hasPrev || historyLoading}
                  onClick={() => setHistoryPage((p) => Math.max(0, p - 1))}
                >
                  Prev
                </button>
                <span className="exec-activity__pager-info">
                  {historyPage + 1}/{totalHistoryPages} · {historyTotal} total
                </span>
                <button
                  type="button"
                  className="exec-activity__pager-btn"
                  disabled={!hasNext || historyLoading}
                  onClick={() => setHistoryPage((p) => p + 1)}
                >
                  Next
                </button>
              </div>
            )}
          </>
        ) : null}
      </section>

      {(detail || detailLoading || detailError) &&
        createPortal(
          <div
            className={`exec-history-overlay${detail?.workflowId ? ' exec-history-overlay--fullscreen' : ''}`}
            onClick={closeDetail}
            role="presentation"
          >
            <div
              className={`exec-history-panel${detail?.workflowId ? ' exec-history-panel--wide' : ''}`}
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-label="Execution detail"
            >
              <div className="exec-history-panel__header">
                <h3>Execution detail</h3>
                <button
                  type="button"
                  className="exec-history-panel__close"
                  onClick={closeDetail}
                  aria-label="Close"
                >
                  ×
                </button>
              </div>
              {detailError && (
                <div className="exec-history-panel__error" role="alert">
                  {detailError}
                </div>
              )}
              {detailLoading ? (
                <div className="exec-history-panel__loading">Loading detail…</div>
              ) : detail ? (
                <ExecutionDetailView detail={detail} />
              ) : null}
            </div>
          </div>,
          document.body
        )}
    </>
  );
}

export interface RunningExecutionsProps {
  className?: string;
  /** 为 false 时不挂载「正在运行」区块 */
  showRunning?: boolean;
  /** 为 false 时不挂载历史快照列表（无历史请求与 state） */
  showHistory?: boolean;
}

export const RunningExecutions: React.FC<RunningExecutionsProps> = ({
  className = 'exec-running',
  showRunning = true,
  showHistory = true,
}) => (
  <div className={`${className} exec-activity`}>
    {showRunning && <RunningExecutionsSection className={className} />}
    {showHistory && <ExecutionSnapshotsHistory />}
  </div>
);
