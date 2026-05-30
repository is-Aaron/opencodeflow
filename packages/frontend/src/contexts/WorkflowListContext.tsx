/**
 * 工作流列表 Context
 *
 * 提供「合并工作流到当前画布」的跨组件通信：
 * - WorkflowList 调用 requestMergeWorkflow 发起合并请求
 * - WorkflowEditorPage 监听 workflowToMerge 执行合并，然后调用 clearMergeRequest
 */

import React, { createContext, useContext, useState, useCallback } from 'react';

import type { Workflow } from '../types/workflow';

export type MergeWorkspaceMode = 'copy' | 'fresh';

export interface MergeRequest {
  workflow: Workflow;
  workspaceMode: MergeWorkspaceMode;
}

interface WorkflowListContextType {
  workflowToMerge: MergeRequest | null;
  requestMergeWorkflow: (
    workflow: Workflow,
    options?: { workspaceMode: MergeWorkspaceMode }
  ) => void;
  clearMergeRequest: () => void;
}

const WorkflowListContext = createContext<WorkflowListContextType>({
  workflowToMerge: null,
  requestMergeWorkflow: () => {},
  clearMergeRequest: () => {},
});

export const useWorkflowList = () => useContext(WorkflowListContext);

export const WorkflowListProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [workflowToMerge, setWorkflowToMerge] = useState<MergeRequest | null>(null);

  const requestMergeWorkflow = useCallback(
    (workflow: Workflow, options?: { workspaceMode: MergeWorkspaceMode }) => {
      const workspaceMode = options?.workspaceMode ?? 'copy';
      setWorkflowToMerge({ workflow, workspaceMode });
    },
    []
  );

  const clearMergeRequest = useCallback(() => {
    setWorkflowToMerge(null);
  }, []);

  return (
    <WorkflowListContext.Provider
      value={{
        workflowToMerge,
        requestMergeWorkflow,
        clearMergeRequest,
      }}
    >
      {children}
    </WorkflowListContext.Provider>
  );
};
