/**
 * 保存工作流时的版本 tag 输入弹窗
 * 每次保存必须填写 comment
 */

import React, { useState, useCallback, useRef, useEffect } from 'react';

import { IMEAwareInput } from '../../../components/IMEAwareFields';

interface SaveCommentDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (comment: string) => void;
  title?: string;
  placeholder?: string;
}

const SaveCommentDialog: React.FC<SaveCommentDialogProps> = ({
  isOpen,
  onClose,
  onConfirm,
  title = 'Save workflow',
  placeholder = 'e.g. Added condition node, fixed loop config',
}) => {
  const [comment, setComment] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setComment('');
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [isOpen]);

  const handleSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      const trimmed = comment.trim();
      if (!trimmed) return;
      onConfirm(trimmed);
      onClose();
    },
    [comment, onConfirm, onClose]
  );

  const handleCancel = useCallback(() => {
    setComment('');
    onClose();
  }, [onClose]);

  if (!isOpen) return null;

  return (
    <div className="save-comment-dialog-overlay" onClick={handleCancel}>
      <div
        className="save-comment-dialog"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-labelledby="save-comment-title"
      >
        <h3 id="save-comment-title" className="save-comment-dialog__title">
          {title}
        </h3>
        <p id="save-comment-hint" className="save-comment-dialog__hint">
          Version tag is required for each save (max 500 characters)
        </p>
        <form onSubmit={handleSubmit}>
          <IMEAwareInput
            ref={inputRef}
            type="text"
            className="save-comment-dialog__input input-field"
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder={placeholder}
            maxLength={500}
            aria-describedby="save-comment-hint"
          />
          <div className="save-comment-dialog__actions">
            <button type="button" className="btn btn-secondary" onClick={handleCancel}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={!comment.trim()}>
              Save
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default SaveCommentDialog;
