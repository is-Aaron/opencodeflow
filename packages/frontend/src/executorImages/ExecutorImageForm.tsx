/**
 * 执行器镜像 - 创建/编辑表单
 */

import React, { useState, useCallback, useEffect } from 'react';

import { IMEAwareInput, IMEAwareTextarea } from '../components/IMEAwareFields';

import type { ExecutorImage, ExecutorImageCreate } from './types';

export interface ExecutorImageFormProps {
  initial?: ExecutorImage | null;
  onSubmit: (data: ExecutorImageCreate) => Promise<void>;
  onCancel?: () => void;
  submitLabel?: string;
  className?: string;
}

export const ExecutorImageForm: React.FC<ExecutorImageFormProps> = ({
  initial,
  onSubmit,
  onCancel,
  submitLabel = 'Save',
  className = 'ei-form',
}) => {
  const [name, setName] = useState(initial?.name ?? '');
  const [imageRef, setImageRef] = useState(initial?.imageRef ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const formId = `ei-${initial?.id ?? 'new'}`;

  // 当 initial 变化时同步表单（如父组件刷新列表后传入新数据）
  useEffect(() => {
    setError(null);
    if (initial) {
      setName(initial.name ?? '');
      setImageRef(initial.imageRef ?? '');
      setDescription(initial.description ?? '');
    } else {
      setName('');
      setImageRef('');
      setDescription('');
    }
  }, [initial?.id, initial?.name, initial?.imageRef, initial?.description]);

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      const nameTrimmed = name.trim();
      const imageRefTrimmed = imageRef.trim();

      if (!nameTrimmed) {
        setError('Name is required');
        return;
      }
      if (!imageRefTrimmed) {
        setError('Docker image reference is required (e.g. opencodeflow-executor:latest)');
        return;
      }

      setLoading(true);
      setError(null);
      try {
        await onSubmit({
          name: nameTrimmed,
          imageRef: imageRefTrimmed,
          description: description.trim() || null,
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Operation failed');
      } finally {
        setLoading(false);
      }
    },
    [name, imageRef, description, onSubmit]
  );

  return (
    <form className={className} onSubmit={handleSubmit}>
      <div className={`${className}__field`}>
        <label className={`${className}__label`} htmlFor={`${formId}-name`}>
          Display name
        </label>
        <IMEAwareInput
          id={`${formId}-name`}
          type="text"
          className={`${className}__input`}
          placeholder="e.g. Default executor"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={256}
          disabled={loading}
        />
      </div>

      <div className={`${className}__field`}>
        <label className={`${className}__label`} htmlFor={`${formId}-imageRef`}>
          Docker image reference
        </label>
        <IMEAwareInput
          id={`${formId}-imageRef`}
          type="text"
          className={`${className}__input`}
          placeholder="e.g. opencodeflow-executor:latest or myregistry.io/my-exec:v1"
          value={imageRef}
          onChange={(e) => setImageRef(e.target.value)}
          maxLength={512}
          disabled={loading}
        />
        <p className={`${className}__hint`}>
          Format: repository:tag, registry/repository:tag, or repository@sha256:xxx. Must include
          OpenCode CLI.
        </p>
      </div>

      <div className={`${className}__field`}>
        <label className={`${className}__label`} htmlFor={`${formId}-description`}>
          Description (optional)
        </label>
        <IMEAwareTextarea
          id={`${formId}-description`}
          className={`${className}__textarea`}
          placeholder="Optional notes..."
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={2}
          maxLength={2000}
          disabled={loading}
        />
      </div>

      {error && <p className={`${className}__error`}>{error}</p>}

      <div className={`${className}__actions`}>
        {onCancel && (
          <button type="button" className="skill-btn" onClick={onCancel} disabled={loading}>
            Cancel
          </button>
        )}
        <button type="submit" className="skill-btn primary" disabled={loading}>
          {loading ? 'Saving...' : submitLabel}
        </button>
      </div>
    </form>
  );
};
