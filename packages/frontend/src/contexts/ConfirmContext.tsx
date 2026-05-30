/**
 * 统一确认弹窗 Context
 *
 * 提供 Imperative API，替代 window.confirm：
 * - confirm(options) 返回 Promise<boolean>
 * - 支持 onConfirm 异步回调（弹窗内展示 loading）
 *
 * 数据流：调用方 -> confirm() -> 弹窗展示 -> 用户选择 -> 回调/Promise resolve -> 调用方
 */

import React, { createContext, useCallback, useContext, useRef, useState } from 'react';

import ConfirmDialog from '../components/ConfirmDialog';

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'default';
  /** 可选：用户确认后执行，支持异步，执行期间弹窗显示 loading */
  onConfirm?: () => void | Promise<void>;
  /**
   * 输入确认：用户必须输入与 confirmValue 完全一致的内容才能点击确认
   * 遵循 GitHub/Cloudscape 等 type-to-confirm 最佳实践
   */
  confirmValue?: string;
  /** 输入框标签，如 "Type the workflow ID to confirm" */
  confirmValueLabel?: string;
}

interface ConfirmContextValue {
  confirm: (options: ConfirmOptions) => Promise<boolean>;
}

const ConfirmContext = createContext<ConfirmContextValue | null>(null);

export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    confirmLabel: string;
    cancelLabel: string;
    variant: 'danger' | 'default';
    confirmValue?: string;
    confirmValueLabel?: string;
  }>({
    isOpen: false,
    title: '',
    message: '',
    confirmLabel: 'Confirm',
    cancelLabel: 'Cancel',
    variant: 'default',
  });

  const [loading, setLoading] = useState(false);
  const loadingRef = useRef(false);
  const pendingRef = useRef<{
    onConfirm?: () => void | Promise<void>;
    resolve: (value: boolean) => void;
    reject: (err: unknown) => void;
  } | null>(null);

  loadingRef.current = loading;

  const closeDialog = useCallback(() => {
    loadingRef.current = false;
    setState((prev) => ({ ...prev, isOpen: false }));
    setLoading(false);
  }, []);

  const confirm = useCallback((options: ConfirmOptions) => {
    return new Promise<boolean>((resolve, reject) => {
      if (loadingRef.current) {
        resolve(false);
        return;
      }
      // 若已有未关闭的确认弹窗，先 resolve(false)，视为用户取消
      const prev = pendingRef.current;
      if (prev) {
        prev.resolve(false);
      }
      pendingRef.current = { onConfirm: options.onConfirm, resolve, reject };
      setState({
        isOpen: true,
        title: options.title,
        message: options.message,
        confirmLabel: options.confirmLabel ?? 'Confirm',
        cancelLabel: options.cancelLabel ?? 'Cancel',
        variant: options.variant ?? 'default',
        confirmValue: options.confirmValue,
        confirmValueLabel: options.confirmValueLabel,
      });
    });
  }, []);

  const handleClose = useCallback(() => {
    if (loading) return;
    const pending = pendingRef.current;
    pendingRef.current = null;
    pending?.resolve(false);
    closeDialog();
  }, [loading, closeDialog]);

  const handleConfirm = useCallback(async () => {
    if (loading || loadingRef.current) return;
    const pending = pendingRef.current;
    if (!pending) return;
    if (pending.onConfirm) {
      loadingRef.current = true;
      setLoading(true);
      try {
        await pending.onConfirm();
        pendingRef.current = null;
        pending.resolve(true);
        closeDialog();
      } catch (err) {
        loadingRef.current = false;
        setLoading(false);
        pendingRef.current = null;
        pending.reject(err);
        closeDialog();
      }
    } else {
      pendingRef.current = null;
      pending.resolve(true);
      closeDialog();
    }
  }, [loading, closeDialog]);

  return (
    <ConfirmContext.Provider value={{ confirm }}>
      {children}
      <ConfirmDialog
        isOpen={state.isOpen}
        onClose={handleClose}
        onConfirm={handleConfirm}
        title={state.title}
        message={state.message}
        confirmLabel={state.confirmLabel}
        cancelLabel={state.cancelLabel}
        variant={state.variant}
        loading={loading}
        confirmValue={state.confirmValue}
        confirmValueLabel={state.confirmValueLabel}
      />
    </ConfirmContext.Provider>
  );
}

export function useConfirm(): ConfirmContextValue {
  const ctx = useContext(ConfirmContext);
  if (!ctx) {
    throw new Error('useConfirm must be used within ConfirmProvider');
  }
  return ctx;
}
