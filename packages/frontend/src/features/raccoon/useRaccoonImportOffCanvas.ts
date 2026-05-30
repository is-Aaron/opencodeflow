/**
 * 在非画布页处理 Raccoon Import
 *
 * Import 的默认处理逻辑在 WorkflowEditorPage 的 useEffect 中，
 * 但 WorkflowEditorPage 仅在 /workflow/:id 挂载。
 * 当用户在 /skills、/workflow（空）等页面点击 Import 时，
 * 本 hook 负责发布工作流、导航到画布。
 */

import { useEffect } from 'react';

import { useNavigate } from 'react-router-dom';

import { useWorkflows } from '../../contexts/WorkflowContext';
import { useIsOnWorkflowEditor } from '../../hooks/useIsOnWorkflowEditor';
import { publishWorkflow } from '../../services/workflowApi';
import { useUIStore } from '../../stores/uiStore';
import { workflowManager } from '../../utils/workflowManager';

import { useRaccoonWorkflowStore } from './store';

import type { Workflow } from '../../types/workflow';

export function useRaccoonImportOffCanvas(): void {
  const pending = useRaccoonWorkflowStore((s) => s.pending);
  const action = useRaccoonWorkflowStore((s) => s.action);
  const raccoonClear = useRaccoonWorkflowStore((s) => s.clear);
  const isOnWorkflowEditor = useIsOnWorkflowEditor();
  const navigate = useNavigate();
  const { refreshWorkflows } = useWorkflows();
  const addNotification = useUIStore((s) => s.addNotification);

  useEffect(() => {
    if (!pending || action !== 'import' || isOnWorkflowEditor) return;

    const baseName = pending.workflow.name || 'Untitled';
    const nameSuffix = ' (imported)';
    const name = baseName.endsWith(nameSuffix) ? baseName : `${baseName}${nameSuffix}`;
    const workflowToLoad: Workflow = {
      ...pending.workflow,
      id: workflowManager.getOrGenerateWorkflowId(undefined),
      name,
      createdAt: pending.workflow.createdAt ?? new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    publishWorkflow(workflowToLoad, { workspaceMode: 'fresh' })
      .then((w) => {
        refreshWorkflows();
        addNotification({
          type: 'success',
          title: `Imported "${pending.workflow.name || 'Untitled'}"`,
        });
        raccoonClear();
        navigate(`/workflow/${w.id}/edit`, { replace: true });
      })
      .catch((err) => {
        addNotification({
          type: 'error',
          title: 'Import failed',
          message: err instanceof Error ? err.message : 'Unknown error',
        });
        raccoonClear();
      });
  }, [
    pending,
    action,
    isOnWorkflowEditor,
    navigate,
    refreshWorkflows,
    addNotification,
    raccoonClear,
  ]);
}

/** 无 UI 的 handler 组件，用于在 App 中挂载 */
export function RaccoonWorkflowActionHandler(): null {
  useRaccoonImportOffCanvas();
  return null;
}
