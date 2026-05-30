/**
 * 执行器镜像管理 - 独立功能页面
 *
 * 用户可登记、编辑、删除可供工作流使用的执行器 Docker 镜像
 */

import React, { useState, useCallback, useEffect } from 'react';

import {
  getExecutorImages,
  createExecutorImage,
  ExecutorImageForm,
  ExecutorImageList,
} from '../../executorImages';
import { useUIStore } from '../../stores/uiStore';

import type { ExecutorImage, ExecutorImageWithStatus } from '../../executorImages/types';

import './ExecutorImagesPage.css';

const ExecutorImagesPage: React.FC = () => {
  const addNotification = useUIStore((s) => s.addNotification);
  const [images, setImages] = useState<ExecutorImageWithStatus[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreateForm, setShowCreateForm] = useState(false);

  const loadImages = useCallback(async () => {
    setLoading(true);
    try {
      const { images: list } = await getExecutorImages({ includeStatus: true });
      setImages(list);
    } catch (err) {
      addNotification({
        type: 'error',
        title: 'Failed to load images',
        message: err instanceof Error ? err.message : 'Unknown error',
      });
      // 不清空已有列表，避免添加成功后刷新失败时列表变空
    } finally {
      setLoading(false);
    }
  }, [addNotification]);

  useEffect(() => {
    loadImages();
  }, [loadImages]);

  const handleCreateSuccess = useCallback(
    async (newImage: ExecutorImage) => {
      setShowCreateForm(false);
      // 乐观更新：立即在列表中显示新镜像，避免刷新失败时列表为空
      const item: ExecutorImageWithStatus = { ...newImage, imageStatus: 'unknown' };
      setImages((prev) => [item, ...prev.filter((img) => img.id !== newImage.id)]);
      await loadImages();
    },
    [loadImages]
  );

  return (
    <div className="ei-page">
      <div className="ei-page-header">
        <div>
          <h1 className="ei-page-title">Executor Images</h1>
          <p className="ei-page-subtitle">
            Register Docker images for workflow execution. Each image must include OpenCode CLI.
            Workflows can reference these images when running.
          </p>
        </div>
        <div className="ei-page-actions">
          <button
            type="button"
            className="ei-btn ei-btn--primary"
            onClick={() => setShowCreateForm((s) => !s)}
          >
            {showCreateForm ? 'Cancel' : 'Add image'}
          </button>
          <button
            type="button"
            className="ei-btn"
            onClick={() => loadImages()}
            disabled={loading}
            title="Refresh"
          >
            {loading ? 'Loading...' : 'Refresh'}
          </button>
        </div>
      </div>

      {showCreateForm && (
        <section className="ei-section">
          <h3 className="ei-section__title">Add executor image</h3>
          <ExecutorImageForm
            onSubmit={async (data) => {
              const { image } = await createExecutorImage(data);
              handleCreateSuccess(image);
            }}
            onCancel={() => setShowCreateForm(false)}
            submitLabel="Add"
            className="ei-form"
          />
        </section>
      )}

      <section className="ei-section">
        <h3 className="ei-section__title">Registered images</h3>
        <ExecutorImageList images={images} loading={loading} onRefresh={loadImages} />
      </section>
    </div>
  );
};

export default ExecutorImagesPage;
