/**
 * 方案 D：当前画布的活跃工作流快照
 *
 * WorkflowEditorPage 在有工作流打开时同步到此 store；
 * RobotChat 在 send 时读取并随 execute metadata 发送。
 */

import { create } from 'zustand';

import type { Workflow } from '../types/workflow';

export interface ActiveWorkflowSnapshot {
  id: string;
  name: string;
  workflow: Workflow;
}

interface ActiveWorkflowContextState {
  /** 当前编辑器中打开的完整工作流快照，无则 null */
  snapshot: ActiveWorkflowSnapshot | null;
}

interface ActiveWorkflowContextActions {
  setSnapshot: (snapshot: ActiveWorkflowSnapshot | null) => void;
}

export const useActiveWorkflowContextStore = create<
  ActiveWorkflowContextState & ActiveWorkflowContextActions
>((set) => ({
  snapshot: null,

  setSnapshot: (snapshot) => set({ snapshot }),
}));
