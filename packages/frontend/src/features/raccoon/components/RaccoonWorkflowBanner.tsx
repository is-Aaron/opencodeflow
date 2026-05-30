/**
 * Raccoon 工作流推送横幅
 *
 * - Create 模式：Import / Merge / Dismiss
 * - Replace 模式且目标匹配：Replace / Dismiss
 * - Replace 模式且目标不匹配：提示目标 URL，仅 Dismiss
 *
 */

import { useCallback } from 'react';

import { useNavigate, useParams } from 'react-router-dom';

import { useWorkflows } from '../../../contexts/WorkflowContext';
import { useIsOnWorkflowEditor } from '../../../hooks/useIsOnWorkflowEditor';
import { publishWorkflow } from '../../../services/workflowApi';
import { useUIStore } from '../../../stores/uiStore';
import { workflowManager } from '../../../utils/workflowManager';
import { useRaccoonWorkflowStore } from '../store';

import type { Workflow } from '../../../types/workflow';

import './RaccoonWorkflowBanner.css';

function getTargetWorkflowUrl(targetWorkflowId: string): string {
  return `/workflow/${targetWorkflowId}/edit`;
}

export function RaccoonWorkflowBanner() {
  const pending = useRaccoonWorkflowStore((s) => s.pending);
  const requestApply = useRaccoonWorkflowStore((s) => s.requestApply);
  const clear = useRaccoonWorkflowStore((s) => s.clear);
  const activeWorkflowIdForReplace = useRaccoonWorkflowStore((s) => s.activeWorkflowIdForReplace);
  const navigate = useNavigate();
  const { id: workflowIdParam } = useParams<{ id?: string }>();
  const isOnWorkflowEditor = useIsOnWorkflowEditor();
  const { refreshWorkflows } = useWorkflows();
  const addNotification = useUIStore((s) => s.addNotification);

  const handleMergeFromOffCanvas = useCallback(async () => {
    const newWorkflow: Workflow = {
      id: workflowManager.getOrGenerateWorkflowId(undefined),
      name: 'New workflow',
      description: '',
      nodes: [],
      edges: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    try {
      const w = await publishWorkflow(newWorkflow, { workspaceMode: 'fresh' });
      await refreshWorkflows();
      navigate(`/workflow/${w.id}/edit`);
      requestApply('merge');
    } catch (err) {
      addNotification({
        type: 'error',
        title: 'Create failed',
        message: err instanceof Error ? err.message : 'Unknown error',
      });
    }
  }, [refreshWorkflows, navigate, requestApply, addNotification]);

  const handleAction = useCallback(
    (action: 'import' | 'merge') => {
      if (action === 'merge' && !isOnWorkflowEditor) {
        handleMergeFromOffCanvas();
        return;
      }
      requestApply(action);
    },
    [isOnWorkflowEditor, requestApply, handleMergeFromOffCanvas]
  );

  if (!pending) return null;

  const isReplaceMode = pending.mode === 'replace' && pending.targetWorkflowId;
  const currentWorkflowId = workflowIdParam ?? activeWorkflowIdForReplace ?? null;
  const isTargetMatch =
    isOnWorkflowEditor &&
    currentWorkflowId !== null &&
    currentWorkflowId === pending.targetWorkflowId;

  if (isReplaceMode) {
    if (isTargetMatch) {
      return (
        <div className="raccoon-workflow-banner" role="status">
          <span className="raccoon-workflow-banner__text">
            Raccoon 要替换当前工作流 &quot;{pending.workflow.name || 'Untitled'}&quot;
          </span>
          <div className="raccoon-workflow-banner__actions">
            <button
              type="button"
              className="raccoon-workflow-banner__btn raccoon-workflow-banner__btn--primary"
              onClick={() => requestApply('replace')}
            >
              Replace
            </button>
            <button
              type="button"
              className="raccoon-workflow-banner__btn raccoon-workflow-banner__btn--ghost"
              onClick={clear}
            >
              Dismiss
            </button>
          </div>
        </div>
      );
    }

    const targetWorkflowId = pending.targetWorkflowId;
    if (!targetWorkflowId) {
      return null;
    }
    const targetUrl = getTargetWorkflowUrl(targetWorkflowId);
    const fullUrl = `${window.location.origin}${targetUrl}`;
    const handleCopyUrl = () => {
      navigator.clipboard.writeText(fullUrl).then(
        () => addNotification({ type: 'success', title: 'URL copied' }),
        () => {
          navigator.clipboard.writeText(targetUrl);
          addNotification({ type: 'success', title: 'URL copied' });
        }
      );
    };
    return (
      <div className="raccoon-workflow-banner" role="status">
        <span className="raccoon-workflow-banner__text">
          目标工作流与当前不一致，请先打开：{' '}
          <a
            href={targetUrl}
            className="raccoon-workflow-banner__link"
            onClick={(e) => {
              e.preventDefault();
              navigate(targetUrl);
            }}
          >
            {targetUrl}
          </a>
        </span>
        <div className="raccoon-workflow-banner__actions">
          <button
            type="button"
            className="raccoon-workflow-banner__btn raccoon-workflow-banner__btn--ghost"
            onClick={handleCopyUrl}
            title="Copy URL"
          >
            Copy
          </button>
          <button
            type="button"
            className="raccoon-workflow-banner__btn raccoon-workflow-banner__btn--ghost"
            onClick={clear}
          >
            Dismiss
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="raccoon-workflow-banner" role="status">
      <span className="raccoon-workflow-banner__text">
        Raccoon loaded workflow &quot;{pending.workflow.name || 'Untitled'}&quot;
      </span>
      <div className="raccoon-workflow-banner__actions">
        <button
          type="button"
          className="raccoon-workflow-banner__btn raccoon-workflow-banner__btn--primary"
          onClick={() => handleAction('import')}
        >
          Import
        </button>
        <button
          type="button"
          className="raccoon-workflow-banner__btn"
          onClick={() => handleAction('merge')}
        >
          Merge
        </button>
        <button
          type="button"
          className="raccoon-workflow-banner__btn raccoon-workflow-banner__btn--ghost"
          onClick={clear}
        >
          Dismiss
        </button>
      </div>
    </div>
  );
}
