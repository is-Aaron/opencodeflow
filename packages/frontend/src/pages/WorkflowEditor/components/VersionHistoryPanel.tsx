/**
 * 工作流版本历史面板
 * 列出版本、预览、恢复、版本对比（顶部双选器）
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import ReactDiffViewer, { DiffMethod } from 'react-diff-viewer-continued';
import { createPortal } from 'react-dom';

import Prism from 'prismjs';

import 'prismjs/components/prism-json';

import { IMEAwareInput } from '../../../components/IMEAwareFields';
import { useConfirm } from '../../../contexts/ConfirmContext';

import type { WorkflowVersion } from '../../../services/workflowVersionApi';
import type { Workflow } from '../../../types/workflow';

/** 对比源：当前画布用固定 id */
const COMPARE_SOURCE_CURRENT = '__current__';

/** JSON 语法高亮（用于 Diff 行内容） */
function renderJsonHighlight(str: string): React.ReactElement {
  try {
    const lang = Prism.languages.json;
    if (!lang) return <code>{str}</code>;
    const html = Prism.highlight(str, lang, 'json');
    return (
      <pre style={{ display: 'inline', margin: 0 }} dangerouslySetInnerHTML={{ __html: html }} />
    );
  } catch {
    return <code>{str}</code>;
  }
}

interface VersionHistoryPanelProps {
  isOpen: boolean;
  onClose: () => void;
  workflowId: string;
  workflowName: string;
  currentSnapshot: Workflow | null;
  onRestore: (restored: Workflow) => void;
  listVersions: (workflowId: string) => Promise<WorkflowVersion[]>;
  restoreWorkflow?: (
    id: string,
    opts: { versionId: string; commentForCurrent: string; commentForRestored: string }
  ) => Promise<Workflow>;
  /** 删除单个版本（可选，提供则显示 Delete 按钮） */
  deleteVersion?: (workflowId: string, versionId: string) => Promise<void>;
}

const VersionHistoryPanel: React.FC<VersionHistoryPanelProps> = ({
  isOpen,
  onClose,
  workflowId,
  workflowName,
  currentSnapshot,
  onRestore,
  listVersions,
  restoreWorkflow,
  deleteVersion,
}) => {
  const [versions, setVersions] = useState<WorkflowVersion[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewVersion, setPreviewVersion] = useState<WorkflowVersion | null>(null);
  const [restoreTarget, setRestoreTarget] = useState<WorkflowVersion | null>(null);
  const [restoreCommentCurrent, setRestoreCommentCurrent] = useState('');
  const [restoreCommentRestored, setRestoreCommentRestored] = useState('');
  const [restoreLoading, setRestoreLoading] = useState(false);
  /** 版本对比： Left / Right 选中的源 id (COMPARE_SOURCE_CURRENT 或 version.id) */
  const [compareLeft, setCompareLeft] = useState<string | null>(null);
  const [compareRight, setCompareRight] = useState<string | null>(null);
  const [diffVisible, setDiffVisible] = useState(false);
  const showDiffButtonRef = useRef<HTMLButtonElement>(null);
  const closeDiffButtonRef = useRef<HTMLButtonElement>(null);
  const closePreviewButtonRef = useRef<HTMLButtonElement>(null);
  const prevDiffVisibleRef = useRef(false);
  const { confirm } = useConfirm();

  const loadVersions = useCallback(async () => {
    if (!workflowId) return;
    setLoading(true);
    setError(null);
    try {
      const list = await listVersions(workflowId);
      setVersions(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load versions');
    } finally {
      setLoading(false);
    }
  }, [workflowId, listVersions]);

  useEffect(() => {
    if (isOpen && workflowId) {
      loadVersions();
    } else if (isOpen && !workflowId) {
      setVersions([]);
      setLoading(false);
      setError(null);
    }
  }, [isOpen, workflowId, loadVersions]);

  /** 面板关闭时重置对比和预览状态 */
  useEffect(() => {
    if (!isOpen) {
      setCompareLeft(null);
      setCompareRight(null);
      setDiffVisible(false);
      setPreviewVersion(null);
    }
  }, [isOpen]);

  /** Preview / Diff 弹窗：按 Escape 关闭（优先关闭 Preview，否则关闭 Diff） */
  useEffect(() => {
    if (!previewVersion && !diffVisible) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        if (previewVersion) setPreviewVersion(null);
        else setDiffVisible(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [previewVersion, diffVisible]);

  /** Diff 弹窗焦点管理：打开时聚焦 Close 按钮，关闭时回到 Show diff 按钮（仅当面板仍打开时恢复焦点） */
  useEffect(() => {
    if (diffVisible && closeDiffButtonRef.current) {
      closeDiffButtonRef.current.focus();
    }
    if (prevDiffVisibleRef.current && !diffVisible && isOpen && showDiffButtonRef.current) {
      showDiffButtonRef.current.focus();
    }
    prevDiffVisibleRef.current = diffVisible;
  }, [diffVisible, isOpen]);

  /** Preview 弹窗焦点管理：打开时聚焦 Close 按钮 */
  useEffect(() => {
    if (previewVersion && closePreviewButtonRef.current) {
      closePreviewButtonRef.current.focus();
    }
  }, [previewVersion]);

  /** 对比选项：Current canvas（若有）+ 历史版本；含 shortLabel 供 diff 标题使用 */
  const compareOptions = useMemo(() => {
    const opts: { id: string; label: string; shortLabel: string }[] = [];
    if (currentSnapshot) {
      opts.push({
        id: COMPARE_SOURCE_CURRENT,
        label: 'Current canvas',
        shortLabel: 'Current canvas',
      });
    }
    versions.forEach((v) => {
      opts.push({
        id: v.id,
        label: `v${v.versionNumber} - ${v.comment || '—'}`,
        shortLabel: `v${v.versionNumber}`,
      });
    });
    return opts;
  }, [currentSnapshot, versions]);

  /** 选项变更后校验：若选中 id 已不在选项内则清空 */
  useEffect(() => {
    const validIds = new Set(compareOptions.map((o) => o.id));
    let changed = false;
    if (compareLeft && !validIds.has(compareLeft)) {
      setCompareLeft(null);
      changed = true;
    }
    if (compareRight && !validIds.has(compareRight)) {
      setCompareRight(null);
      changed = true;
    }
    if (changed) setDiffVisible(false);
  }, [compareOptions, compareLeft, compareRight]);

  /** 根据源 id 获取 Workflow snapshot */
  const getSnapshotForSource = useCallback(
    (sourceId: string | null): Workflow | null => {
      if (!sourceId) return null;
      if (sourceId === COMPARE_SOURCE_CURRENT) return currentSnapshot;
      const v = versions.find((x) => x.id === sourceId);
      return v?.snapshot ?? null;
    },
    [currentSnapshot, versions]
  );

  const canShowDiff = compareLeft && compareRight && compareLeft !== compareRight;

  /** 左右侧对比源的可读标签（从 compareOptions 派生） */
  const compareLabels = useMemo(
    () => ({
      left: compareOptions.find((o) => o.id === compareLeft)?.shortLabel ?? '',
      right: compareOptions.find((o) => o.id === compareRight)?.shortLabel ?? '',
    }),
    [compareOptions, compareLeft, compareRight]
  );

  const handleShowDiff = useCallback(() => {
    if (!canShowDiff) return;
    setDiffVisible(true);
  }, [canShowDiff]);

  const handleDeleteClick = useCallback(
    async (v: WorkflowVersion) => {
      if (!deleteVersion || !workflowId) return;
      try {
        await confirm({
          title: 'Delete version',
          message: `Delete v${v.versionNumber}? This cannot be undone.`,
          confirmLabel: 'Delete',
          cancelLabel: 'Cancel',
          variant: 'danger',
          onConfirm: async () => {
            setError(null);
            await deleteVersion(workflowId, v.id);
            setVersions((prev) => prev.filter((x) => x.id !== v.id));
            if (previewVersion?.id === v.id) setPreviewVersion(null);
          },
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to delete version');
      }
    },
    [confirm, deleteVersion, workflowId, previewVersion?.id]
  );

  const handleRestoreClick = useCallback((v: WorkflowVersion) => {
    setError(null);
    setRestoreTarget(v);
    setRestoreCommentCurrent('');
    setRestoreCommentRestored(`Restored from v${v.versionNumber}`);
  }, []);

  const handleRestoreConfirm = useCallback(async () => {
    if (!restoreTarget) return;
    const c1 = restoreCommentCurrent.trim();
    const c2 = restoreCommentRestored.trim();
    if (!c1 || !c2) return;
    if (restoreWorkflow) {
      setRestoreLoading(true);
      try {
        const restored = await restoreWorkflow(workflowId, {
          versionId: restoreTarget.id,
          commentForCurrent: c1,
          commentForRestored: c2,
        });
        onRestore(restored);
        setRestoreTarget(null);
        onClose();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Restore failed');
      } finally {
        setRestoreLoading(false);
      }
    }
  }, [
    restoreTarget,
    restoreCommentCurrent,
    restoreCommentRestored,
    workflowId,
    restoreWorkflow,
    onRestore,
    onClose,
  ]);

  if (!isOpen) return null;

  return createPortal(
    <div className="version-history-overlay" onClick={onClose}>
      <div
        className="version-history-panel"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Version history"
      >
        <div className="version-history-panel__header">
          <h3>Version History: {workflowName}</h3>
          <button
            type="button"
            className="version-history-panel__close"
            onClick={onClose}
            aria-label="Close"
          >
            ×
          </button>
        </div>

        {error && (
          <div className="version-history-panel__error" role="alert">
            {error}
          </div>
        )}

        {!restoreTarget && compareOptions.length >= 2 && (
          <div className="version-history-panel__compare">
            <h4 className="version-history-panel__compare-title">Compare</h4>
            <div className="version-history-panel__compare-row">
              <select
                className="version-history-panel__compare-select"
                value={compareLeft ?? ''}
                onChange={(e) => {
                  setCompareLeft(e.target.value || null);
                  setDiffVisible(false);
                }}
                aria-label="Left / Old version"
              >
                <option value="">Left (old)</option>
                {compareOptions.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
              <select
                className="version-history-panel__compare-select"
                value={compareRight ?? ''}
                onChange={(e) => {
                  setCompareRight(e.target.value || null);
                  setDiffVisible(false);
                }}
                aria-label="Right / New version"
              >
                <option value="">Right (new)</option>
                {compareOptions.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
              <button
                ref={showDiffButtonRef}
                type="button"
                className="btn btn-sm btn-primary"
                disabled={!canShowDiff}
                onClick={handleShowDiff}
              >
                Show diff
              </button>
            </div>
          </div>
        )}

        {restoreTarget ? (
          <div className="version-history-panel__restore-form">
            <h4>Restore to v{restoreTarget.versionNumber}</h4>
            <p className="version-history-panel__restore-hint">
              Current state will be saved as a new version, then the selected version will be
              applied.
            </p>
            <label>
              Tag for current state (before restore):
              <IMEAwareInput
                type="text"
                className="input-field"
                value={restoreCommentCurrent}
                onChange={(e) => setRestoreCommentCurrent(e.target.value)}
                placeholder="e.g. Before restore"
                maxLength={500}
              />
            </label>
            <label>
              Tag for restored version:
              <IMEAwareInput
                type="text"
                className="input-field"
                value={restoreCommentRestored}
                onChange={(e) => setRestoreCommentRestored(e.target.value)}
                placeholder="e.g. Restored from v3"
                maxLength={500}
              />
            </label>
            <div className="version-history-panel__restore-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setRestoreTarget(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={
                  !restoreCommentCurrent.trim() || !restoreCommentRestored.trim() || restoreLoading
                }
                onClick={handleRestoreConfirm}
              >
                {restoreLoading ? 'Restoring...' : 'Restore'}
              </button>
            </div>
          </div>
        ) : (
          <>
            {loading ? (
              <div className="version-history-panel__loading">Loading versions...</div>
            ) : versions.length === 0 ? (
              <div className="version-history-panel__empty">No versions yet.</div>
            ) : (
              <ul className="version-history-panel__list">
                {versions.map((v) => (
                  <li key={v.id} className="version-history-panel__item">
                    <div className="version-history-panel__item-main">
                      <div className="version-history-panel__item-top">
                        <span className="version-history-panel__version-num">
                          v{v.versionNumber}
                        </span>
                        <span className="version-history-panel__comment">{v.comment || '—'}</span>
                      </div>
                      <span className="version-history-panel__date">
                        {new Date(v.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <div className="version-history-panel__item-actions">
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => setPreviewVersion(previewVersion?.id === v.id ? null : v)}
                        title="Preview"
                        aria-label={`Preview version v${v.versionNumber}`}
                      >
                        Preview
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        onClick={() => handleRestoreClick(v)}
                        title={
                          !restoreWorkflow || !currentSnapshot
                            ? 'Cannot restore: canvas is empty (save first)'
                            : 'Restore'
                        }
                        disabled={!restoreWorkflow || !currentSnapshot}
                        aria-label={`Restore to version v${v.versionNumber}`}
                      >
                        Restore
                      </button>
                      {deleteVersion && (
                        <button
                          type="button"
                          className="btn btn-sm version-history-panel__btn-delete"
                          onClick={() => handleDeleteClick(v)}
                          title="Delete this version"
                          aria-label={`Delete version v${v.versionNumber}`}
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>

      {previewVersion && !restoreTarget && (
        <div
          className="version-diff-modal-overlay"
          onClick={(e) => {
            e.stopPropagation();
            setPreviewVersion(null);
          }}
          role="dialog"
          aria-modal="true"
          aria-label="Version preview"
        >
          <div className="version-diff-modal" onClick={(e) => e.stopPropagation()}>
            <div className="version-diff-modal__header">
              <div>
                <span className="version-diff-modal__title">
                  Preview v{previewVersion.versionNumber}
                </span>
                <p className="version-preview-modal__meta">
                  {previewVersion.comment} · {new Date(previewVersion.createdAt).toLocaleString()}
                </p>
              </div>
              <button
                ref={closePreviewButtonRef}
                type="button"
                className="btn btn-sm"
                onClick={() => setPreviewVersion(null)}
                aria-label="Close preview"
              >
                Close preview
              </button>
            </div>
            <div className="version-diff-modal__content version-preview-modal__content">
              <pre className="version-preview-modal__json">
                {(() => {
                  try {
                    return JSON.stringify(previewVersion.snapshot ?? {}, null, 2);
                  } catch {
                    return '{}';
                  }
                })()}
              </pre>
            </div>
          </div>
        </div>
      )}

      {diffVisible &&
        !restoreTarget &&
        compareOptions.length >= 2 &&
        compareLeft &&
        compareRight && (
          <div
            className="version-diff-modal-overlay"
            onClick={(e) => {
              e.stopPropagation();
              setDiffVisible(false);
            }}
            role="dialog"
            aria-modal="true"
            aria-label="Version diff"
          >
            <div className="version-diff-modal" onClick={(e) => e.stopPropagation()}>
              <div className="version-diff-modal__header">
                <span className="version-diff-modal__title">
                  Diff: {compareLabels.left} → {compareLabels.right}
                </span>
                <button
                  ref={closeDiffButtonRef}
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setDiffVisible(false)}
                  aria-label="Close diff"
                >
                  Close diff
                </button>
              </div>
              <div className="version-diff-modal__content">
                <ReactDiffViewer
                  oldValue={
                    JSON.stringify(getSnapshotForSource(compareLeft) ?? {}, null, 2) || '{}'
                  }
                  newValue={
                    JSON.stringify(getSnapshotForSource(compareRight) ?? {}, null, 2) || '{}'
                  }
                  leftTitle={compareLabels.left}
                  rightTitle={compareLabels.right}
                  splitView
                  showDiffOnly
                  extraLinesSurroundingDiff={5}
                  compareMethod={DiffMethod.JSON}
                  renderContent={renderJsonHighlight}
                  infiniteLoading={{
                    pageSize: 50,
                    containerHeight: 'calc(85vh - 100px)',
                  }}
                  loadingElement={() => (
                    <div className="version-diff-modal__loading">Computing diff…</div>
                  )}
                />
              </div>
            </div>
          </div>
        )}
    </div>,
    document.body
  );
};

export default VersionHistoryPanel;
