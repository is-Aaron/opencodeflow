/**
 * 执行器镜像 - 列表（含编辑、删除）
 */

import React, { useState, useCallback, useEffect } from 'react';

import { useConfirm } from '../contexts/ConfirmContext';
import { useUIStore } from '../stores/uiStore';

import {
  updateExecutorImage,
  deleteExecutorImage,
  getExecutorImage,
  pullExecutorImageStream,
} from './api';
import { ExecutorImageForm } from './ExecutorImageForm';

import './ExecutorImages.css';

import type { PullProgressEvent } from './api';
import type { ExecutorImage, ExecutorImageCreate, ExecutorImageWithStatus } from './types';

function formatPullProgress(evt: PullProgressEvent): string {
  const { status, progress, progressDetail, id } = evt;
  const layer = id ? `[${id}] ` : '';
  if (status === 'Downloading' && progress) return `${layer}${progress}`;
  if (status === 'Downloading' && progressDetail?.total) {
    const { current = 0, total } = progressDetail;
    const pct = total > 0 ? Math.round((current / total) * 100) : 0;
    return `${layer}${current}/${total} (${pct}%)`;
  }
  if (status) return `${layer}${status}`;
  return '';
}

export interface ExecutorImageListProps {
  images: ExecutorImageWithStatus[];
  loading?: boolean;
  onRefresh: () => void;
}

export const ExecutorImageList: React.FC<ExecutorImageListProps> = ({
  images,
  loading,
  onRefresh,
}) => {
  const addNotification = useUIStore((s) => s.addNotification);
  const { confirm } = useConfirm();
  const [editingImage, setEditingImage] = useState<ExecutorImage | null>(null);
  const [editLoadingId, setEditLoadingId] = useState<string | null>(null);
  const [deleteLoadingId, setDeleteLoadingId] = useState<string | null>(null);
  const [pullLoadingId, setPullLoadingId] = useState<string | null>(null);
  const [pullProgress, setPullProgress] = useState<Record<string, string>>({});

  // 当前编辑的镜像若已从列表中移除（如被其他处删除），则关闭编辑
  useEffect(() => {
    if (editingImage && !images.some((img) => img.id === editingImage.id)) {
      setEditingImage(null);
    }
  }, [images, editingImage]);

  const handleEditClick = useCallback(
    async (id: string) => {
      setEditLoadingId(id);
      try {
        const { image } = await getExecutorImage(id);
        if (image) {
          setEditingImage(image);
        } else {
          addNotification({
            type: 'error',
            title: 'Image not found',
            message: 'The executor image may have been deleted.',
          });
          onRefresh();
        }
      } catch (err) {
        addNotification({
          type: 'error',
          title: 'Failed to load image',
          message: err instanceof Error ? err.message : 'Unknown error',
        });
        onRefresh();
      } finally {
        setEditLoadingId(null);
      }
    },
    [addNotification, onRefresh]
  );

  const handleEditSave = useCallback(
    async (id: string, data: ExecutorImageCreate) => {
      await updateExecutorImage(id, data);
      setEditingImage(null);
      onRefresh();
    },
    [onRefresh]
  );

  const handleDelete = useCallback(
    async (id: string) => {
      const ok = await confirm({
        title: 'Delete executor image',
        message: 'Delete this executor image? Workflows using it will fall back to default.',
        confirmLabel: 'Delete',
        cancelLabel: 'Cancel',
        variant: 'danger',
      });
      if (!ok) return;
      setDeleteLoadingId(id);
      try {
        await deleteExecutorImage(id);
        if (editingImage?.id === id) setEditingImage(null);
        onRefresh();
      } catch (err) {
        addNotification({
          type: 'error',
          title: 'Delete failed',
          message: err instanceof Error ? err.message : 'Unknown error',
        });
      } finally {
        setDeleteLoadingId(null);
      }
    },
    [onRefresh, editingImage?.id, addNotification, confirm]
  );

  const handlePullClick = useCallback(
    (id: string) => {
      setPullLoadingId(id);
      setPullProgress((p) => ({ ...p, [id]: 'Connecting...' }));

      pullExecutorImageStream(id, {
        onProgress: (evt) => {
          const msg = formatPullProgress(evt);
          setPullProgress((p) => (msg ? { ...p, [id]: msg } : p));
        },
        onDone: (result) => {
          setPullLoadingId(null);
          setPullProgress((p) => {
            const next = { ...p };
            delete next[id];
            return next;
          });
          if (result.status === 'present') {
            onRefresh();
          } else {
            addNotification({
              type: 'error',
              title: 'Pull failed',
              message: result.error ?? 'Failed to pull image',
            });
          }
        },
        onError: (err) => {
          setPullLoadingId(null);
          setPullProgress((p) => {
            const next = { ...p };
            delete next[id];
            return next;
          });
          addNotification({
            type: 'error',
            title: 'Pull failed',
            message: err.message,
          });
        },
      });
    },
    [onRefresh, addNotification]
  );

  const statusLabel = (img: ExecutorImageWithStatus) => {
    const s = img.imageStatus;
    if (s === 'present') return 'Pulled';
    if (s === 'absent') return 'Not pulled';
    return 'Unknown';
  };

  if (loading) {
    return <p className="ei-list__muted">Loading...</p>;
  }

  if (images.length === 0) {
    return <p className="ei-list__muted">No executor images yet. Add one above.</p>;
  }

  return (
    <ul className="ei-list">
      {images.map((img) => (
        <li key={img.id} className="ei-card">
          {editingImage?.id === img.id ? (
            <ExecutorImageForm
              initial={editingImage}
              onSubmit={(data) => handleEditSave(img.id, data)}
              onCancel={() => setEditingImage(null)}
              submitLabel="Save"
              className="ei-form"
            />
          ) : (
            <>
              <div className="ei-card__header">
                <div className="ei-card__info">
                  <span className="ei-card__name">{img.name}</span>
                  <code className="ei-card__ref">{img.imageRef}</code>
                  {img.description && <p className="ei-card__desc">{img.description}</p>}
                  {(img.imageStatus != null ||
                    (pullLoadingId === img.id && pullProgress[img.id])) && (
                    <div className="ei-card__status-row">
                      {img.imageStatus != null && (
                        <span
                          className={`ei-card__status ei-card__status--${img.imageStatus}`}
                          title={img.imageStatusError}
                        >
                          {statusLabel(img)}
                        </span>
                      )}
                      {pullLoadingId === img.id && pullProgress[img.id] && (
                        <span className="ei-card__pull-progress" title={pullProgress[img.id]}>
                          {pullProgress[img.id]}
                        </span>
                      )}
                    </div>
                  )}
                </div>
                <div className="ei-card__actions">
                  {img.imageStatus === 'absent' && (
                    <button
                      type="button"
                      className="ei-btn ei-btn--sm ei-btn--primary"
                      onClick={() => handlePullClick(img.id)}
                      disabled={pullLoadingId === img.id}
                      title="Pull image now"
                    >
                      {pullLoadingId === img.id ? 'Pulling...' : 'Pull'}
                    </button>
                  )}
                  <button
                    type="button"
                    className="ei-btn ei-btn--sm"
                    onClick={() => handleEditClick(img.id)}
                    disabled={!!editLoadingId}
                    title="Edit"
                  >
                    {editLoadingId === img.id ? 'Loading...' : 'Edit'}
                  </button>
                  <button
                    type="button"
                    className="ei-btn ei-btn--sm ei-btn--danger"
                    onClick={() => handleDelete(img.id)}
                    disabled={deleteLoadingId === img.id}
                    title="Delete"
                  >
                    {deleteLoadingId === img.id ? 'Deleting...' : 'Delete'}
                  </button>
                </div>
              </div>
            </>
          )}
        </li>
      ))}
    </ul>
  );
};
