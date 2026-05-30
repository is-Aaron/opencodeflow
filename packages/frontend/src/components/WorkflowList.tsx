/**
 * 工作流列表组件（侧边栏）
 *
 * 操作：加载、删除、导入到当前画布。新建通过 WorkflowEmpty。
 */

import React, { useState, useEffect, useCallback, useMemo } from 'react';

import { useNavigate, useLocation } from 'react-router-dom';

import { useConfirm } from '../contexts/ConfirmContext';
import { useUnsavedChanges } from '../contexts/UnsavedChangesContext';
import { useWorkflows } from '../contexts/WorkflowContext';
import { useWorkflowList } from '../contexts/WorkflowListContext';
import { useIsOnWorkflowEditor } from '../hooks/useIsOnWorkflowEditor';
import { getWorkflow, deleteWorkflow as apiDeleteWorkflow } from '../services/workflowApi';
import { useUIStore } from '../stores/uiStore';

import type { Workflow } from '../types/workflow';

const WorkflowList: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const isOnWorkflowEditor = useIsOnWorkflowEditor();
  const addNotification = useUIStore((s) => s.addNotification);
  const { requestMergeWorkflow } = useWorkflowList();
  const {
    workflows,
    loading: workflowLoading,
    error: workflowError,
    refreshWorkflows,
  } = useWorkflows();
  const { confirm } = useConfirm();
  const { hasUnsavedChanges } = useUnsavedChanges();

  // 从 URL 路径中提取当前激活的工作流
  const activeInfo = useMemo(() => {
    const m = location.pathname.match(/^\/workflow\/([^/]+)\/edit$/);
    if (m) return { id: m[1] };
    return null;
  }, [location.pathname]);

  const hasActiveCanvas = isOnWorkflowEditor;

  const [contextMenu, setContextMenu] = useState<{
    workflowId: string;
    x: number;
    y: number;
  } | null>(null);

  const [clickConfirm, setClickConfirm] = useState<{
    workflowId: string;
    workflowName: string;
  } | null>(null);

  const [mergeWorkspacePrompt, setMergeWorkspacePrompt] = useState<{
    workflowId: string;
    workflow: Workflow;
  } | null>(null);

  const handleSelectWorkflow = useCallback(
    (id: string) => {
      if (hasActiveCanvas && !(activeInfo?.id === id)) {
        const w = workflows.find((x) => x.id === id);
        setClickConfirm({
          workflowId: id,
          workflowName: w?.name || 'Workflow',
        });
        return;
      }
      navigate(`/workflow/${id}/edit`);
    },
    [navigate, hasActiveCanvas, activeInfo, workflows]
  );

  const handleDeleteWorkflow = useCallback(
    async (id: string, e: React.MouseEvent) => {
      e.stopPropagation();
      const w = workflows.find((x) => x.id === id);
      if (!w) return;

      const ok = await confirm({
        title: 'Delete workflow',
        message: `Delete workflow "${w.name}"?`,
        confirmLabel: 'Delete',
        cancelLabel: 'Cancel',
        variant: 'danger',
      });
      if (ok) {
        try {
          await apiDeleteWorkflow(id);
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          const status =
            err && typeof err === 'object' && 'statusCode' in err
              ? (err as { statusCode: number }).statusCode
              : undefined;
          addNotification({
            type: 'error',
            title: 'Delete failed',
            message: `${msg}${status ? ` (HTTP ${status})` : ''}`,
          });
          setContextMenu(null);
          return;
        }

        try {
          await refreshWorkflows();
          if (activeInfo?.id === id) {
            navigate('/workflow/new');
          }
        } catch {
          addNotification({
            type: 'warning',
            title: 'Deleted successfully, but list refresh failed. Click ↻ to refresh manually',
          });
        }
      }
      setContextMenu(null);
    },
    [workflows, activeInfo, navigate, refreshWorkflows, addNotification, confirm]
  );

  const handleMergeToCanvas = useCallback(
    async (id: string, e: React.MouseEvent) => {
      e.stopPropagation();
      try {
        const w = await getWorkflow(id);
        setMergeWorkspacePrompt({ workflowId: id, workflow: w.workflow });
      } catch (err) {
        addNotification({
          type: 'error',
          title: 'Failed to fetch workflow',
          message: err instanceof Error ? err.message : 'Unknown error',
        });
      }
      setContextMenu(null);
    },
    [addNotification]
  );

  const handleMergeWorkspaceChoice = useCallback(
    (mode: 'copy' | 'fresh') => {
      if (!mergeWorkspacePrompt) return;
      requestMergeWorkflow(mergeWorkspacePrompt.workflow, { workspaceMode: mode });
      setMergeWorkspacePrompt(null);
    },
    [mergeWorkspacePrompt, requestMergeWorkflow]
  );

  const handleConfirmOpen = useCallback(() => {
    if (!clickConfirm) return;
    navigate(`/workflow/${clickConfirm.workflowId}/edit`);
    setClickConfirm(null);
  }, [clickConfirm, navigate]);

  const handleConfirmMerge = useCallback(async () => {
    if (!clickConfirm) return;
    const { workflowId } = clickConfirm;
    setClickConfirm(null);
    try {
      const w = await getWorkflow(workflowId);
      setMergeWorkspacePrompt({ workflowId, workflow: w.workflow });
    } catch (err) {
      addNotification({
        type: 'error',
        title: 'Failed to fetch workflow',
        message: err instanceof Error ? err.message : 'Unknown error',
      });
    }
  }, [clickConfirm, addNotification]);

  const handleConfirmCancel = useCallback(() => {
    setClickConfirm(null);
  }, []);

  const handleContextMenu = useCallback((e: React.MouseEvent, workflowId: string) => {
    e.preventDefault();
    e.stopPropagation();
    setContextMenu({ workflowId, x: e.clientX, y: e.clientY });
  }, []);

  useEffect(() => {
    if (!contextMenu) return;
    const closeMenu = () => setContextMenu(null);
    document.addEventListener('click', closeMenu);
    return () => document.removeEventListener('click', closeMenu);
  }, [contextMenu]);

  useEffect(() => {
    if (!clickConfirm) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setClickConfirm(null);
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [clickConfirm]);

  useEffect(() => {
    if (!mergeWorkspacePrompt) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMergeWorkspacePrompt(null);
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [mergeWorkspacePrompt]);

  const formatTime = (dateStr: string) => {
    const d = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - d.getTime();
    const diffMin = Math.floor(diffMs / 60000);
    const diffHour = Math.floor(diffMs / 3600000);
    const diffDay = Math.floor(diffMs / 86400000);

    if (diffMin < 1) return 'Just now';
    if (diffMin < 60) return `${diffMin}m ago`;
    if (diffHour < 24) return `${diffHour}h ago`;
    if (diffDay < 7) return `${diffDay}d ago`;
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };

  return (
    <div className="workflow-list">
      <div className="workflow-list-header">
        <span className="workflow-list-title">Workflows</span>
        <button
          className="workflow-list-add"
          onClick={refreshWorkflows}
          title="Refresh workflows"
          aria-label="Refresh workflows"
          style={{ fontSize: '0.8rem' }}
        >
          ↻
        </button>
      </div>

      <div className="workflow-list-scroll">
        <div
          id="workflow-list-panel"
          role="region"
          aria-label="Workflows"
          className="workflow-list-items"
        >
          {workflowLoading ? (
            <div className="workflow-list-empty">
              <p>Loading...</p>
            </div>
          ) : workflowError ? (
            <div className="workflow-list-empty">
              <p style={{ color: '#e74c3c' }}>Load failed: {workflowError}</p>
              <button
                onClick={refreshWorkflows}
                style={{ fontSize: '0.75rem', marginTop: '0.25rem' }}
              >
                Retry
              </button>
            </div>
          ) : workflows.length === 0 ? (
            <div className="workflow-list-empty">
              <p>No workflows</p>
              <p style={{ fontSize: '0.7rem', color: '#b0b0b0' }}>
                Create a new workflow in the Canvas
              </p>
            </div>
          ) : (
            workflows.map((w) => (
              <div
                key={w.id}
                className={`workflow-list-item ${activeInfo?.id === w.id ? 'active' : ''}`}
                onClick={() => handleSelectWorkflow(w.id)}
                onContextMenu={(e) => handleContextMenu(e, w.id)}
                title={`${w.name}\nNodes: ${w.nodeCount}\nUpdated: ${new Date(w.updatedAt).toLocaleString('en-US')}`}
              >
                <div className="workflow-list-item-name">{w.name}</div>
                <div className="workflow-list-item-meta">
                  <span>{w.nodeCount} nodes</span>
                  <span>{formatTime(w.updatedAt)}</span>
                </div>
                <button
                  className="workflow-list-item-delete"
                  onClick={(e) => handleDeleteWorkflow(w.id, e)}
                  title="Delete"
                  aria-label="Delete workflow"
                >
                  x
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      {contextMenu && (
        <div className="workflow-context-menu" style={{ top: contextMenu.y, left: contextMenu.x }}>
          {hasActiveCanvas && (
            <button onClick={(e) => handleMergeToCanvas(contextMenu.workflowId, e)}>
              Merge into canvas
            </button>
          )}
          <button
            className="danger"
            onClick={(e) => handleDeleteWorkflow(contextMenu.workflowId, e)}
          >
            Delete workflow
          </button>
        </div>
      )}

      {mergeWorkspacePrompt && (
        <div
          className="workflow-click-confirm-overlay"
          onClick={() => setMergeWorkspacePrompt(null)}
        >
          <div className="workflow-click-confirm-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="workflow-click-confirm-title">
              Merge &quot;{mergeWorkspacePrompt.workflow.name || 'Workflow'}&quot; into canvas
            </div>
            <div className="workflow-click-confirm-desc">
              How should the merged workspace content be handled?
            </div>
            <div className="workflow-click-confirm-actions">
              <button
                className="workflow-click-confirm-btn primary"
                onClick={() => handleMergeWorkspaceChoice('copy')}
              >
                Copy workspace contents
              </button>
              <button
                className="workflow-click-confirm-btn merge"
                onClick={() => handleMergeWorkspaceChoice('fresh')}
              >
                Fresh from executor image
              </button>
              <button
                className="workflow-click-confirm-btn cancel"
                onClick={() => setMergeWorkspacePrompt(null)}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {clickConfirm && (
        <div className="workflow-click-confirm-overlay" onClick={handleConfirmCancel}>
          <div className="workflow-click-confirm-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="workflow-click-confirm-title">Open "{clickConfirm.workflowName}"</div>
            <div className="workflow-click-confirm-desc">
              {hasUnsavedChanges
                ? 'You have unsaved changes. They will be lost if you switch. Choose an action:'
                : 'Canvas has content. Choose an action:'}
            </div>
            <div className="workflow-click-confirm-actions">
              <button className="workflow-click-confirm-btn primary" onClick={handleConfirmOpen}>
                Open (replace canvas)
              </button>
              <button className="workflow-click-confirm-btn merge" onClick={handleConfirmMerge}>
                Merge into canvas
              </button>
              <button className="workflow-click-confirm-btn cancel" onClick={handleConfirmCancel}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default WorkflowList;
