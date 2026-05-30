/**
 * 工作流 Context
 *
 * 提供工作流列表的全局状态。
 * WorkflowList（侧边栏）和 WorkflowEditorPage（编辑器）都通过此 Context 同步数据。
 */

import React, { createContext, useContext, useState, useCallback, useEffect, useMemo } from 'react';

import { getWorkflows, type WorkflowSummary } from '../services/workflowApi';

interface WorkflowContextType {
  workflows: WorkflowSummary[];
  loading: boolean;
  error: string | null;
  refreshWorkflows: () => Promise<void>;
}

const WorkflowContext = createContext<WorkflowContextType>({
  workflows: [],
  loading: false,
  error: null,
  refreshWorkflows: () => Promise.resolve(),
});

export const useWorkflows = () => useContext(WorkflowContext);

export const WorkflowProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [workflows, setWorkflows] = useState<WorkflowSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refreshWorkflows = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const { workflows: list } = await getWorkflows();
      if (import.meta.env?.DEV) {
        const summary = list.map((w) => `${w.id} (${w.name})`).join('; ');
        console.info(`[Workflow] 加载结果: ${list.length} 个 — ${summary}`);
      }
      setWorkflows(list);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to load workflows';
      setError(message);
      console.error('[Workflow] Failed to load workflows:', err);
      throw err;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshWorkflows().catch(() => {});
  }, [refreshWorkflows]);

  const contextValue = useMemo(
    () => ({ workflows, loading, error, refreshWorkflows }),
    [workflows, loading, error, refreshWorkflows]
  );

  return <WorkflowContext.Provider value={contextValue}>{children}</WorkflowContext.Provider>;
};
