/**
 * UI Store 测试
 */

import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';

import { useUIStore } from '../stores/uiStore';

describe('UIStore', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    // Reset the store before each test
    useUIStore.getState().resetUIState();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('panel states', () => {
    it('should toggle config panel', () => {
      const store = useUIStore.getState();

      store.setConfigPanelOpen(true);
      expect(useUIStore.getState().isConfigPanelOpen).toBe(true);

      store.setConfigPanelOpen(false);
      expect(useUIStore.getState().isConfigPanelOpen).toBe(false);
    });

    it('should toggle result panel with node id', () => {
      const store = useUIStore.getState();

      store.setResultPanelOpen(true, 'node-1');

      const state = useUIStore.getState();
      expect(state.isResultPanelOpen).toBe(true);
      expect(state.resultNodeId).toBe('node-1');
    });

    it('should clear node id when closing result panel', () => {
      const store = useUIStore.getState();

      store.setResultPanelOpen(true, 'node-1');
      store.setResultPanelOpen(false);

      const state = useUIStore.getState();
      expect(state.isResultPanelOpen).toBe(false);
      expect(state.resultNodeId).toBeNull();
    });

    it('should toggle node type selector', () => {
      const store = useUIStore.getState();

      store.setNodeTypeSelectorOpen(true);
      expect(useUIStore.getState().isNodeTypeSelectorOpen).toBe(true);
    });
  });

  describe('editing state', () => {
    it('should set editing name state', () => {
      const store = useUIStore.getState();

      store.setEditingName(true);
      expect(useUIStore.getState().isEditingName).toBe(true);

      store.setEditingName(false);
      expect(useUIStore.getState().isEditingName).toBe(false);
    });
  });

  describe('sidebar', () => {
    it('should toggle sidebar', () => {
      const store = useUIStore.getState();
      const initialState = useUIStore.getState().isSidebarCollapsed;

      store.toggleSidebar();
      expect(useUIStore.getState().isSidebarCollapsed).toBe(!initialState);

      store.toggleSidebar();
      expect(useUIStore.getState().isSidebarCollapsed).toBe(initialState);
    });

    it('should set sidebar width', () => {
      const store = useUIStore.getState();

      store.setSidebarWidth(350);
      expect(useUIStore.getState().sidebarWidth).toBe(350);
    });
  });

  describe('notifications', () => {
    it('should add notification', () => {
      const store = useUIStore.getState();

      store.addNotification({
        type: 'success',
        title: 'Success!',
        message: 'Operation completed',
      });

      const notifications = useUIStore.getState().notifications;
      expect(notifications).toHaveLength(1);
      expect(notifications[0]!.type).toBe('success');
      expect(notifications[0]!.title).toBe('Success!');
    });

    it('should generate unique ids for notifications', () => {
      const store = useUIStore.getState();

      store.addNotification({ type: 'info', title: 'Info 1' });
      store.addNotification({ type: 'info', title: 'Info 2' });

      const notifications = useUIStore.getState().notifications;
      expect(notifications[0]!.id).not.toBe(notifications[1]!.id);
    });

    it('should remove notification by id', () => {
      const store = useUIStore.getState();

      store.addNotification({ type: 'info', title: 'Info' });
      const notificationId = useUIStore.getState().notifications[0]!.id;

      store.removeNotification(notificationId);

      expect(useUIStore.getState().notifications).toHaveLength(0);
    });

    it('should auto-remove notification after duration', () => {
      const store = useUIStore.getState();

      store.addNotification({
        type: 'info',
        title: 'Auto-dismiss',
        duration: 3000,
      });

      expect(useUIStore.getState().notifications).toHaveLength(1);

      // Fast-forward time
      vi.advanceTimersByTime(3000);

      expect(useUIStore.getState().notifications).toHaveLength(0);
    });

    it('should not auto-remove notification with duration 0', () => {
      const store = useUIStore.getState();

      store.addNotification({
        type: 'error',
        title: 'Persistent',
        duration: 0,
      });

      vi.advanceTimersByTime(10000);

      expect(useUIStore.getState().notifications).toHaveLength(1);
    });

    it('should clear all notifications', () => {
      const store = useUIStore.getState();

      store.addNotification({ type: 'info', title: '1' });
      store.addNotification({ type: 'info', title: '2' });
      store.addNotification({ type: 'info', title: '3' });

      store.clearNotifications();

      expect(useUIStore.getState().notifications).toHaveLength(0);
    });
  });

  describe('modal', () => {
    it('should open modal with data', () => {
      const store = useUIStore.getState();

      store.openModal('confirm-delete', { itemId: '123' });

      const state = useUIStore.getState();
      expect(state.activeModal).toBe('confirm-delete');
      expect(state.modalData).toEqual({ itemId: '123' });
    });

    it('should open modal without data', () => {
      const store = useUIStore.getState();

      store.openModal('settings');

      const state = useUIStore.getState();
      expect(state.activeModal).toBe('settings');
      expect(state.modalData).toBeNull();
    });

    it('should close modal and clear data', () => {
      const store = useUIStore.getState();

      store.openModal('confirm-delete', { itemId: '123' });
      store.closeModal();

      const state = useUIStore.getState();
      expect(state.activeModal).toBeNull();
      expect(state.modalData).toBeNull();
    });
  });

  describe('reset', () => {
    it('should reset all UI state', () => {
      const store = useUIStore.getState();

      // Modify various states
      store.setConfigPanelOpen(true);
      store.setResultPanelOpen(true, 'node-1');
      store.addNotification({ type: 'info', title: 'Test' });
      store.openModal('test');

      store.resetUIState();

      const state = useUIStore.getState();
      expect(state.isConfigPanelOpen).toBe(false);
      expect(state.isResultPanelOpen).toBe(false);
      expect(state.notifications).toHaveLength(0);
      expect(state.activeModal).toBeNull();
    });
  });
});
