/**
 * 执行历史面板
 *
 * 展示工作流执行快照列表，支持分页、按工作流筛选，点击查看详情（nodeResults、stdout/stderr）
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';

import { createPortal } from 'react-dom';

import {
  ExecutionDetailView,
  formatDatetime,
  formatDuration,
  getExecutionSnapshotById,
  isAbortError,
  listExecutionSnapshots,
  type ExecutionSnapshotDetail,
  type ExecutionSnapshotMeta,
} from '../../../executions';

const PAGE_SIZE = 20;

interface ExecutionHistoryPanelProps {
  isOpen: boolean;
  onClose: () => void;
  /** 当前工作流 ID，传入时可筛选该工作流的执行记录 */
  workflowId?: string | null;
  /** 当前工作流名称，用于标题展示 */
  workflowName?: string;
}

const ExecutionHistoryPanel: React.FC<ExecutionHistoryPanelProps> = ({
  isOpen,
  onClose,
  workflowId,
  workflowName,
}) => {
  const [items, setItems] = useState<ExecutionSnapshotMeta[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const [refreshTick, setRefreshTick] = useState(0);
  const [detail, setDetail] = useState<ExecutionSnapshotDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const detailAbortRef = useRef<AbortController | null>(null);
  /** 与列表 listRequestIdRef 同理：避免 abort 后 finally 误关 loading，导致详情区闪没、像点击无效 */
  const detailRequestGenRef = useRef(0);
  /** 忽略晚到的列表响应（分页 / workflow / 刷新并发时） */
  const listRequestIdRef = useRef(0);

  const loadList = useCallback(async () => {
    const reqId = ++listRequestIdRef.current;
    setLoading(true);
    setError(null);
    try {
      const { items: list, total: t } = await listExecutionSnapshots({
        workflowId: workflowId ?? undefined,
        limit: PAGE_SIZE,
        offset: page * PAGE_SIZE,
      });
      if (reqId !== listRequestIdRef.current) return;
      setItems(list);
      setTotal(t);
    } catch (err) {
      if (reqId !== listRequestIdRef.current) return;
      setError(err instanceof Error ? err.message : 'Failed to load execution history');
      setItems([]);
      setTotal(0);
    } finally {
      if (reqId === listRequestIdRef.current) {
        setLoading(false);
      }
    }
  }, [workflowId, page]);

  /** 总条数变少或分页越界时收回有效页码 */
  useEffect(() => {
    if (!isOpen) return;
    const maxPage = total <= 0 ? 0 : Math.max(0, Math.ceil(total / PAGE_SIZE) - 1);
    if (page > maxPage) {
      setPage(maxPage);
    }
  }, [total, page, isOpen]);

  useEffect(() => {
    if (isOpen) {
      loadList();
    }
  }, [isOpen, loadList, refreshTick]);

  useEffect(() => {
    if (!isOpen) {
      listRequestIdRef.current += 1;
      detailRequestGenRef.current += 1;
      detailAbortRef.current?.abort();
      setDetail(null);
      setDetailLoading(false);
      setError(null);
      setPage(0);
    }
  }, [isOpen]);

  // Escape: 加载详情中可取消；有详情则返回列表；有错先清错；否则关面板
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        if (detailLoading) {
          detailAbortRef.current?.abort();
          detailRequestGenRef.current += 1;
          setDetailLoading(false);
          setDetail(null);
          setError(null);
        } else if (detail) {
          setDetail(null);
        } else if (error) {
          setError(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, detail, detailLoading, error, onClose]);

  // 执行完成时刷新列表（若面板已打开），返回列表视图并回到第一页以展示最新记录
  useEffect(() => {
    if (!isOpen) return;
    const handleComplete = () => {
      detailAbortRef.current?.abort();
      detailRequestGenRef.current += 1;
      setDetailLoading(false);
      setDetail(null);
      setError(null);
      setPage(0);
      setRefreshTick((t) => t + 1);
    };
    window.addEventListener('app:execution-complete', handleComplete);
    return () => window.removeEventListener('app:execution-complete', handleComplete);
  }, [isOpen]);

  const handleItemClick = useCallback(async (item: ExecutionSnapshotMeta) => {
    const gen = ++detailRequestGenRef.current;
    detailAbortRef.current?.abort();
    const ac = new AbortController();
    detailAbortRef.current = ac;
    setDetailLoading(true);
    setError(null);
    try {
      const snap = await getExecutionSnapshotById(item.id, ac.signal);
      if (gen !== detailRequestGenRef.current) return;
      setDetail(snap);
    } catch (err) {
      if (gen !== detailRequestGenRef.current) return;
      if (isAbortError(err)) return;
      setError(err instanceof Error ? err.message : 'Failed to load execution detail');
      setDetail(null);
    } finally {
      if (gen === detailRequestGenRef.current) {
        setDetailLoading(false);
      }
    }
  }, []);

  const handleBackFromDetail = useCallback(() => {
    setDetail(null);
  }, []);

  const totalPages = Math.ceil(total / PAGE_SIZE);
  const hasPrev = page > 0;
  const hasNext = page < totalPages - 1;

  if (!isOpen) return null;

  // 挂到 body：main.app-content 无 z-index，会整棵子树低于 RobotChat(9999) 等同层兄弟，遮罩在 main 内再高 z-index 也无法点到
  return createPortal(
    <div
      className={`exec-history-overlay${detail?.workflowId ? ' exec-history-overlay--fullscreen' : ''}`}
      onClick={onClose}
    >
      <div
        className={`exec-history-panel${detail?.workflowId ? ' exec-history-panel--wide' : ''}`}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Execution history"
      >
        <div className="exec-history-panel__header">
          <h3>
            {detail ? 'Execution Detail' : 'Execution History'}
            {workflowName && !detail && `: ${workflowName}`}
          </h3>
          <div className="exec-history-panel__header-actions">
            {detail ? (
              <button type="button" className="btn btn-sm" onClick={handleBackFromDetail}>
                ← Back
              </button>
            ) : null}
            <button
              type="button"
              className="exec-history-panel__close"
              onClick={onClose}
              aria-label="Close"
            >
              ×
            </button>
          </div>
        </div>

        {error && (
          <div className="exec-history-panel__error" role="alert">
            {error}
          </div>
        )}

        {detail ? (
          <ExecutionDetailView detail={detail} />
        ) : detailLoading ? (
          <div className="exec-history-panel__loading">Loading detail...</div>
        ) : loading ? (
          <div className="exec-history-panel__loading">Loading executions...</div>
        ) : items.length === 0 && !error ? (
          <div className="exec-history-panel__empty">
            No execution history yet. Run a workflow to see results here.
          </div>
        ) : items.length === 0 ? null : (
          <>
            <ul className="exec-history-panel__list">
              {items.map((item) => (
                <li key={item.id} className="exec-history-panel__list-row">
                  <button
                    type="button"
                    className="exec-history-panel__item"
                    onClick={() => void handleItemClick(item)}
                    aria-label={`View execution: ${item.workflowName}`}
                  >
                    <div className="exec-history-panel__item-main">
                      <div className="exec-history-panel__item-top">
                        <span
                          className={`exec-history-panel__badge ${
                            item.success
                              ? 'exec-history-panel__badge--success'
                              : 'exec-history-panel__badge--fail'
                          }`}
                        >
                          {item.success ? 'Success' : 'Failed'}
                        </span>
                        <span className="exec-history-panel__name">{item.workflowName}</span>
                        <span className="exec-history-panel__source">{item.source}</span>
                      </div>
                      <div className="exec-history-panel__item-meta">
                        <span>{formatDuration(item.totalDurationMs)}</span>
                        <span>
                          {item.executedNodes.length} executed
                          {item.failedNodes.length > 0 && `, ${item.failedNodes.length} failed`}
                        </span>
                        <span className="exec-history-panel__date">
                          {formatDatetime(item.finishedAt)}
                        </span>
                      </div>
                    </div>
                    <span className="exec-history-panel__item-arrow" aria-hidden>
                      ›
                    </span>
                  </button>
                </li>
              ))}
            </ul>

            {totalPages > 1 && (
              <div className="exec-history-panel__pagination">
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={!hasPrev}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Previous
                </button>
                <span className="exec-history-panel__page-info">
                  Page {page + 1} of {totalPages} ({total} total)
                </span>
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={!hasNext}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>,
    document.body
  );
};

export default ExecutionHistoryPanel;
