/**
 * 工作流管理页面
 *
 * 功能：列表、打开、查看详情、删除
 */

import React, { useState, useCallback, useRef, useEffect } from 'react';

import { useNavigate } from 'react-router-dom';

import { EMPTY_STATE_ICONS } from '@workspace/shared';

import { useConfirm } from '../../contexts/ConfirmContext';
import { useWorkflows } from '../../contexts/WorkflowContext';
import { getWorkflow, deleteWorkflow } from '../../services/workflowApi';
import { useUIStore } from '../../stores/uiStore';

import { WorkflowCard, WorkflowDetail } from './components';

import type { StoredWorkflow } from '@workspace/shared/workflow';
import './Workflows.css';

const WorkflowsPage: React.FC = () => {
  const navigate = useNavigate();
  const addNotification = useUIStore((s) => s.addNotification);
  const { workflows, loading, error, refreshWorkflows } = useWorkflows();
  const { confirm } = useConfirm();
  const [view, setView] = useState<'list' | 'detail'>('list');
  const [selectedWorkflow, setSelectedWorkflow] = useState<StoredWorkflow | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const viewAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      viewAbortRef.current?.abort();
    };
  }, []);

  const handleOpen = useCallback(
    (id: string) => {
      navigate(`/workflow/${id}/edit`);
    },
    [navigate]
  );

  const handleViewDetail = useCallback(
    async (id: string) => {
      viewAbortRef.current?.abort();
      const controller = new AbortController();
      viewAbortRef.current = controller;

      setDetailLoading(true);
      try {
        const detail = await getWorkflow(id, controller.signal);
        if (!controller.signal.aborted) {
          setSelectedWorkflow(detail);
          setView('detail');
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          addNotification({
            type: 'error',
            title: 'Load failed',
            message: err instanceof Error ? err.message : 'Unknown error',
          });
        }
      } finally {
        if (!controller.signal.aborted) {
          setDetailLoading(false);
        }
      }
    },
    [addNotification]
  );

  const handleDelete = useCallback(
    async (id: string) => {
      const summary = workflows.find((w) => w.id === id);
      const name = summary?.name ?? selectedWorkflow?.workflow?.name ?? id;

      const ok = await confirm({
        title: 'Delete workflow',
        message: `Delete workflow "${name}"? This cannot be undone.`,
        confirmLabel: 'Delete',
        cancelLabel: 'Cancel',
        variant: 'danger',
      });
      if (!ok) return;

      try {
        await deleteWorkflow(id);
        await refreshWorkflows();
        if (view === 'detail') {
          setView('list');
          setSelectedWorkflow(null);
        }
      } catch (err) {
        addNotification({
          type: 'error',
          title: 'Delete failed',
          message: err instanceof Error ? err.message : 'Unknown error',
        });
      }
    },
    [workflows, selectedWorkflow, view, refreshWorkflows, addNotification, confirm]
  );

  const handleBack = useCallback(() => {
    setView('list');
    setSelectedWorkflow(null);
  }, []);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkDeleteLoading, setBulkDeleteLoading] = useState(false);

  useEffect(() => {
    const ids = new Set(workflows.map((w) => w.id));
    setSelectedIds((prev) => {
      if (prev.size === 0) return prev;
      const next = new Set<string>();
      for (const id of prev) {
        if (ids.has(id)) next.add(id);
      }
      return next.size === prev.size ? prev : next;
    });
  }, [workflows]);

  const toggleSelect = useCallback((id: string, checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);

  const selectAll = useCallback(() => {
    setSelectedIds(new Set(workflows.map((w) => w.id)));
  }, [workflows]);

  const clearSelection = useCallback(() => {
    setSelectedIds(new Set());
  }, []);

  const handleBulkDelete = useCallback(async () => {
    if (selectedIds.size === 0) return;
    const ok = await confirm({
      title: 'Delete workflows',
      message: `Delete ${selectedIds.size} selected workflow(s)? This cannot be undone.`,
      confirmLabel: 'Delete',
      cancelLabel: 'Cancel',
      variant: 'danger',
    });
    if (!ok) return;

    const toDelete = new Set(selectedIds);
    setBulkDeleteLoading(true);
    let failed = 0;
    try {
      for (const id of toDelete) {
        try {
          await deleteWorkflow(id);
        } catch {
          failed += 1;
        }
      }
      try {
        await refreshWorkflows();
      } catch (err) {
        addNotification({
          type: 'error',
          title: 'Refresh failed',
          message: err instanceof Error ? err.message : 'Unknown error',
        });
      }
      setSelectedIds(new Set());
      if (failed > 0) {
        addNotification({
          type: 'warning',
          title: 'Bulk delete completed with errors',
          message: `Deleted ${toDelete.size - failed}, ${failed} failed`,
        });
      }
    } finally {
      setBulkDeleteLoading(false);
    }
  }, [selectedIds, refreshWorkflows, addNotification, confirm]);

  if (view === 'detail' && selectedWorkflow) {
    return (
      <div className="wf-page">
        <WorkflowDetail
          workflow={selectedWorkflow}
          onBack={handleBack}
          onOpen={handleOpen}
          onDelete={handleDelete}
        />
      </div>
    );
  }

  return (
    <div className="wf-page">
      <div className="wf-page-header">
        <div>
          <h1 className="wf-page-title">Workflows</h1>
          <p className="wf-page-subtitle">View, open, or delete workflows.</p>
        </div>
        <div className="wf-page-actions">
          <button
            type="button"
            className="wf-btn"
            onClick={() => refreshWorkflows()}
            disabled={loading}
            title="Refresh"
          >
            {loading ? 'Loading...' : 'Refresh'}
          </button>
        </div>
      </div>

      {error && (
        <div className="wf-error">
          {error}
          <button type="button" onClick={() => refreshWorkflows()}>
            Retry
          </button>
        </div>
      )}

      {detailLoading && <div className="wf-loading-overlay">Loading...</div>}

      {loading && workflows.length === 0 ? (
        <div className="wf-empty">
          <p>Loading...</p>
        </div>
      ) : workflows.length === 0 ? (
        <div className="wf-empty">
          <div className="wf-empty__icon">{EMPTY_STATE_ICONS.noWorkflows}</div>
          <h3>No workflows</h3>
          <p>Open a workflow in the Canvas to start editing.</p>
          <button
            type="button"
            className="wf-btn wf-btn--primary"
            onClick={() => navigate('/workflow/new')}
          >
            Open Canvas
          </button>
        </div>
      ) : (
        <>
          {selectedIds.size > 0 && (
            <div className="wf-selection-bar">
              <span className="wf-selection-bar__count">{selectedIds.size} selected</span>
              <div className="wf-selection-bar__actions">
                <button
                  type="button"
                  className="wf-btn"
                  disabled={bulkDeleteLoading}
                  onClick={selectedIds.size === workflows.length ? clearSelection : selectAll}
                >
                  {selectedIds.size === workflows.length ? 'Deselect all' : 'Select all'}
                </button>
                <button
                  type="button"
                  className="wf-btn wf-btn--danger"
                  disabled={bulkDeleteLoading}
                  onClick={handleBulkDelete}
                >
                  {bulkDeleteLoading ? 'Deleting...' : 'Delete selected'}
                </button>
              </div>
            </div>
          )}
          <div className="wf-grid">
            {workflows.map((wf) => (
              <WorkflowCard
                key={wf.id}
                workflow={wf}
                selected={selectedIds.has(wf.id)}
                onSelect={toggleSelect}
                onOpen={handleOpen}
                onViewDetail={handleViewDetail}
                onDelete={handleDelete}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
};

export default WorkflowsPage;
