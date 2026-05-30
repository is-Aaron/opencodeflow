/**
 * UI 状态管理 Store
 * 管理工作流编辑器的 UI 状态（面板、模态框、通知等）
 */

import { generateId } from '@workspace/shared';
import { create } from 'zustand';
import { devtools } from 'zustand/middleware';

import type { StateCreator } from 'zustand';

// =============================================================================
// 类型定义
// =============================================================================

interface UIState {
  // 面板状态
  isConfigPanelOpen: boolean;
  isResultPanelOpen: boolean;
  isRobotChatOpen: boolean;
  resultNodeId: string | null;
  isNodeTypeSelectorOpen: boolean;

  // 编辑状态
  isEditingName: boolean;

  // 侧边栏状态
  isSidebarCollapsed: boolean;
  sidebarWidth: number;

  // 通知状态
  notifications: UINotification[];

  // 模态框状态
  activeModal: string | null;
  modalData: Record<string, unknown> | null;
}

interface UIActions {
  // 面板操作
  setConfigPanelOpen: (open: boolean) => void;
  setResultPanelOpen: (open: boolean, nodeId?: string | null) => void;
  setRobotChatOpen: (open: boolean) => void;
  setNodeTypeSelectorOpen: (open: boolean) => void;

  // 编辑操作
  setEditingName: (editing: boolean) => void;

  // 侧边栏操作
  toggleSidebar: () => void;
  setSidebarWidth: (width: number) => void;

  // 通知操作
  addNotification: (notification: Omit<UINotification, 'id' | 'timestamp'>) => void;
  removeNotification: (id: string) => void;
  clearNotifications: () => void;

  // 模态框操作
  openModal: (modalId: string, data?: Record<string, unknown>) => void;
  closeModal: () => void;

  // 重置
  resetUIState: () => void;
}

export interface UINotification {
  id: string;
  type: 'success' | 'error' | 'warning' | 'info';
  title: string;
  message?: string;
  duration?: number; // 毫秒，0 表示不自动关闭
  timestamp: number;
}

type UIStore = UIState & UIActions;

// =============================================================================
// 初始状态
// =============================================================================

const initialState: UIState = {
  isConfigPanelOpen: false,
  isResultPanelOpen: false,
  isRobotChatOpen: false,
  resultNodeId: null,
  isNodeTypeSelectorOpen: false,
  isEditingName: false,
  isSidebarCollapsed: false,
  sidebarWidth: 280,
  notifications: [],
  activeModal: null,
  modalData: null,
};

// =============================================================================
// 工具函数
// =============================================================================

function generateNotificationId(): string {
  return generateId('notification');
}

// =============================================================================
// Store 创建
// =============================================================================

/** 未安装扩展时启用 devtools 会在控制台打出 error 级别提示，易误判为故障 */
function hasReduxDevtoolsExtension(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean(
      (window as unknown as { __REDUX_DEVTOOLS_EXTENSION__?: unknown }).__REDUX_DEVTOOLS_EXTENSION__
    )
  );
}

const buildUiStore: StateCreator<UIStore> = (set, _get) => ({
  ...initialState,

  // 面板操作
  setConfigPanelOpen: (open) => set({ isConfigPanelOpen: open }, false),

  setResultPanelOpen: (open, nodeId) => {
    set(
      {
        isResultPanelOpen: open,
        resultNodeId: nodeId ?? null,
      },
      false
    );
  },

  setRobotChatOpen: (open) => set({ isRobotChatOpen: open }, false),

  setNodeTypeSelectorOpen: (open) => set({ isNodeTypeSelectorOpen: open }, false),

  // 编辑操作
  setEditingName: (editing) => set({ isEditingName: editing }, false),

  // 侧边栏操作
  toggleSidebar: () =>
    set(
      (state) => ({
        isSidebarCollapsed: !state.isSidebarCollapsed,
      }),
      false
    ),

  setSidebarWidth: (width) => set({ sidebarWidth: width }, false),

  // 通知操作
  addNotification: (notification) => {
    const id = generateNotificationId();
    const newNotification: UINotification = {
      ...notification,
      id,
      timestamp: Date.now(),
      duration: notification.duration ?? 5000, // 默认 5 秒
    };

    set(
      (state) => ({
        notifications: [...state.notifications, newNotification],
      }),
      false
    );

    // 自动移除
    if (newNotification.duration && newNotification.duration > 0) {
      setTimeout(() => {
        set(
          (state) => ({
            notifications: state.notifications.filter((n) => n.id !== id),
          }),
          false
        );
      }, newNotification.duration);
    }
  },

  removeNotification: (id) =>
    set(
      (state) => ({
        notifications: state.notifications.filter((n) => n.id !== id),
      }),
      false
    ),

  clearNotifications: () => set({ notifications: [] }, false),

  // 模态框操作
  openModal: (modalId, data) =>
    set(
      {
        activeModal: modalId,
        modalData: data ?? null,
      },
      false
    ),

  closeModal: () =>
    set(
      {
        activeModal: null,
        modalData: null,
      },
      false
    ),

  // 重置
  resetUIState: () => set(initialState, false),
});

export const useUIStore = create<UIStore>()(
  (hasReduxDevtoolsExtension()
    ? devtools(buildUiStore, { name: 'UI Store' })
    : buildUiStore) as StateCreator<UIStore>
);

// =============================================================================
// 选择器 Hooks
// =============================================================================

export const useIsConfigPanelOpen = () => useUIStore((state) => state.isConfigPanelOpen);
export const useIsResultPanelOpen = () => useUIStore((state) => state.isResultPanelOpen);
export const useIsRobotChatOpen = () => useUIStore((state) => state.isRobotChatOpen);
export const useResultNodeId = () => useUIStore((state) => state.resultNodeId);
export const useNotifications = () => useUIStore((state) => state.notifications);
export const useActiveModal = () => useUIStore((state) => state.activeModal);
