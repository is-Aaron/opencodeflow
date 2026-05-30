/**
 * /workflow/new 路径占位页
 * 新建工作流并打开编辑器
 */
import { useCallback, useState } from 'react';

import { useNavigate } from 'react-router-dom';

import { EMPTY_STATE_ICONS } from '@workspace/shared';

import { useWorkflows } from '../contexts/WorkflowContext';
import { publishWorkflow } from '../services/workflowApi';
import { useUIStore } from '../stores/uiStore';
import { workflowManager } from '../utils/workflowManager';

import type { Workflow } from '../types/workflow';

export default function WorkflowEmpty() {
  const navigate = useNavigate();
  const { workflows, refreshWorkflows } = useWorkflows();
  const addNotification = useUIStore((s) => s.addNotification);
  const [creating, setCreating] = useState(false);
  const isEmpty = workflows.length === 0;

  const handleCreate = useCallback(async () => {
    if (creating) return;
    setCreating(true);
    try {
      const id = workflowManager.getOrGenerateWorkflowId(undefined);
      const newWorkflow: Workflow = {
        id,
        name: 'New workflow',
        description: '',
        nodes: [],
        edges: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      const w = await publishWorkflow(newWorkflow, { workspaceMode: 'fresh' });
      await refreshWorkflows();
      navigate(`/workflow/${w.id}/edit`);
      addNotification({ type: 'success', title: 'Workflow created' });
    } catch (err) {
      addNotification({
        type: 'error',
        title: 'Create failed',
        message: err instanceof Error ? err.message : 'Unknown error',
      });
    } finally {
      setCreating(false);
    }
  }, [navigate, refreshWorkflows, addNotification, creating]);

  return (
    <div className="workflow-empty">
      <div className="workflow-empty__content">
        <div className="workflow-empty__icon" aria-hidden>
          {EMPTY_STATE_ICONS.noWorkflows}
        </div>
        <h2 className="workflow-empty__title">
          {isEmpty ? 'Create your first workflow' : 'Select or create a workflow'}
        </h2>
        <p className="workflow-empty__desc">
          {isEmpty
            ? 'Get started by creating a new workflow in the Canvas. Add nodes, connect them, and run your pipeline.'
            : 'Select a workflow from the sidebar, or create a new one to open the Canvas.'}
        </p>
        <button
          type="button"
          className="workflow-empty__btn"
          onClick={handleCreate}
          disabled={creating}
        >
          {creating ? 'Creating...' : 'New workflow'}
        </button>
      </div>
    </div>
  );
}
