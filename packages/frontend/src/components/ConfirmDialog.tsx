/**
 * 可复用的确认弹窗
 * 替代 window.confirm，提供更好的 UX 与无障碍支持
 *
 * 最佳实践：
 * - role="alertdialog" 用于确认类弹窗
 * - Escape 键关闭（等同于取消）
 * - 危险操作：主按钮使用 danger 样式，初始焦点在 Cancel 上
 * - 明确的按钮文案（Delete/Cancel）而非 Yes/No
 */

import React, { useCallback, useEffect, useRef } from 'react';

import { IMEAwareInput } from './IMEAwareFields';

export interface ConfirmDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** danger: 红色主按钮，适用于删除等不可逆操作 */
  variant?: 'danger' | 'default';
  /** 确认中（异步 onConfirm 时设为 true） */
  loading?: boolean;
  /**
   * 输入确认：用户必须输入与 confirmValue 完全一致的内容才能点击确认
   * 遵循 GitHub/Cloudscape 等「type-to-confirm」最佳实践，防止误操作
   */
  confirmValue?: string;
  /** 输入框标签，如 "Type the workflow ID to confirm" */
  confirmValueLabel?: string;
}

const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'default',
  loading = false,
  confirmValue,
  confirmValueLabel = 'Type to confirm',
}) => {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const [typedValue, setTypedValue] = React.useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const isTypedMatch = Boolean(typedValue.trim() === confirmValue?.trim());

  useEffect(() => {
    if (isOpen) setTypedValue('');
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    // 有 confirmValue 时聚焦输入框便于用户直接输入；否则聚焦 Cancel 避免误按 Enter
    const timer = setTimeout(() => {
      if (confirmValue) {
        inputRef.current?.focus();
      } else {
        cancelRef.current?.focus();
      }
    }, 50);
    return () => clearTimeout(timer);
  }, [isOpen, confirmValue]);

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (!loading) onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, loading]);

  const handleConfirm = useCallback(
    async (e: React.MouseEvent) => {
      e.preventDefault();
      if (loading) return;
      if (confirmValue && !isTypedMatch) return;
      await onConfirm();
    },
    [onConfirm, loading, confirmValue, isTypedMatch]
  );

  const handleOverlayClick = useCallback(
    (e: React.MouseEvent) => {
      if (e.target === e.currentTarget && !loading) onClose();
    },
    [onClose, loading]
  );

  if (!isOpen) return null;

  return (
    <div className="confirm-dialog-overlay" onClick={handleOverlayClick} role="presentation">
      <div
        className="confirm-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        aria-describedby="confirm-dialog-desc"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 id="confirm-dialog-title" className="confirm-dialog__title">
          {title}
        </h3>
        <p id="confirm-dialog-desc" className="confirm-dialog__message">
          {message}
        </p>
        {confirmValue && (
          <div className="confirm-dialog__type-confirm">
            <label htmlFor="confirm-dialog-input" className="confirm-dialog__input-label">
              {confirmValueLabel}
            </label>
            <IMEAwareInput
              ref={inputRef}
              id="confirm-dialog-input"
              type="text"
              className="confirm-dialog__input"
              value={typedValue}
              onChange={(e) => setTypedValue(e.target.value)}
              placeholder={confirmValue}
              autoComplete="off"
              spellCheck={false}
              disabled={loading}
              aria-describedby="confirm-dialog-desc"
            />
          </div>
        )}
        <div className="confirm-dialog__actions">
          <button
            ref={cancelRef}
            type="button"
            className="confirm-dialog__btn confirm-dialog__btn--cancel"
            onClick={onClose}
            disabled={loading}
            aria-label={cancelLabel}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className={`confirm-dialog__btn confirm-dialog__btn--confirm ${
              variant === 'danger' ? 'confirm-dialog__btn--danger' : ''
            }`}
            onClick={handleConfirm}
            disabled={loading || (confirmValue ? !isTypedMatch : false)}
            aria-label={confirmLabel}
          >
            {loading ? '…' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ConfirmDialog;
