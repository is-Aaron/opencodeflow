/**
 * Raccoon 工作流待处理状态
 *
 * 当 SSE 收到 workflow-loaded 时设置，用户可选择 Import / Merge / Replace / Dismiss
 */

import { create } from 'zustand';

import { getApiBaseUrl } from '../../config/env';
import { getRaccoonClientId } from '../../utils/raccoonClientId';

import type { Workflow } from '../../types/workflow';

export type RaccoonWorkflowAction = 'import' | 'merge' | 'replace';

interface RaccoonWorkflowPending {
  workflow: Workflow;
  loadedAt: string;
  /** replace 时整体替换画布，targetWorkflowId 匹配时显示 Replace Banner 供用户确认 */
  mode?: 'create' | 'replace';
  targetWorkflowId?: string;
}

interface RaccoonWorkflowState {
  /** 待处理的工作流（Raccoon 通过 load_workflow 推送） */
  pending: RaccoonWorkflowPending | null;
  /** 用户选择的动作（由 Banner 设置，WorkflowEditor 消费后清除） */
  action: RaccoonWorkflowAction | null;
  /** 当前工作流 ID（URL 无 :id 时，Banner 用它判断 Replace 匹配） */
  activeWorkflowIdForReplace: string | null;
}

interface RaccoonWorkflowActions {
  setPending: (payload: RaccoonWorkflowPending | null) => void;
  requestApply: (action: RaccoonWorkflowAction) => void;
  clear: () => void;
  setActiveWorkflowIdForReplace: (id: string | null) => void;
}

const initialState: RaccoonWorkflowState = {
  pending: null,
  action: null,
  activeWorkflowIdForReplace: null,
};

export const useRaccoonWorkflowStore = create<RaccoonWorkflowState & RaccoonWorkflowActions>(
  (set) => ({
    ...initialState,

    setPending: (payload) =>
      set({
        pending: payload,
        action: null,
      }),

    requestApply: (action) =>
      set((state) => {
        if (!state.pending) return state;
        return { action };
      }),

    setActiveWorkflowIdForReplace: (id) => set({ activeWorkflowIdForReplace: id }),

    clear: () => {
      set((s) => ({ ...s, pending: null, action: null }));
      // 同时清除后端的持久化记录，避免刷新页面再次弹出
      const clientId = getRaccoonClientId();
      if (clientId) {
        const baseUrl = getApiBaseUrl();
        fetch(`${baseUrl}/mcp/workflow-events?clientId=${encodeURIComponent(clientId)}`, {
          method: 'DELETE',
        }).catch((err) => console.error('Failed to clear persisted workflow', err));
      }
    },
  })
);
