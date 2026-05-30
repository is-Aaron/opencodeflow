/**
 * 画布左侧执行容器面板
 * 编辑、排布、选择工作流的执行容器
 */

import React, { useState, useCallback, useRef } from 'react';

import { generateId } from '@workspace/shared';
import { DEFAULT_WORKSPACE_ID } from '@workspace/shared/workflow';

import { IMEAwareInput } from '../../../components/IMEAwareFields';
import { getExecutorImages } from '../../../executorImages/api';
import { ensureWorkflowWorkspace } from '../../../services/workflowRunApi';
import { useUIStore } from '../../../stores/uiStore';
import { getCodeServerWorkflowUrl } from '../../../utils/codeServerUrl';

import type { ExecutorImage } from '../../../executorImages/types';
import type { ExecutionContainer, ExecutionWorkspace } from '@workspace/shared/workflow';

export interface ExecutionContainersPanelProps {
  /** 执行容器列表 */
  containers: ExecutionContainer[];
  /** 当前选中的容器 ID */
  selectedContainerId: string | null;
  /** 容器变更回调 */
  onContainersChange: (containers: ExecutionContainer[]) => void;
  /** 选中变更回调 */
  onSelectionChange: (containerId: string | null) => void;
  /** 是否折叠 */
  collapsed?: boolean;
  /** 折叠切换 */
  onToggleCollapsed?: () => void;
  /** 工作流 ID，用于在 Code Server 中打开 */
  workflowId?: string | null;
}

const ExecutionContainersPanel: React.FC<ExecutionContainersPanelProps> = ({
  containers,
  selectedContainerId,
  onContainersChange,
  onSelectionChange,
  collapsed = false,
  onToggleCollapsed,
  workflowId,
}) => {
  const addNotification = useUIStore((s) => s.addNotification);
  const [executorImages, setExecutorImages] = useState<ExecutorImage[]>([]);
  const [editingContainerId, setEditingContainerId] = useState<string | null>(null);
  const [editingWorkspaceKey, setEditingWorkspaceKey] = useState<string | null>(null);
  const [expandedContainerIds, setExpandedContainerIds] = useState<Set<string>>(new Set());
  const [openingWorkspace, setOpeningWorkspace] = useState<string | null>(null);
  const openingRef = useRef(false);

  React.useEffect(() => {
    getExecutorImages()
      .then(({ images }) => setExecutorImages(images))
      .catch(() => setExecutorImages([]));
  }, []);

  const addContainer = useCallback(() => {
    const id = generateId('container');
    const newContainer: ExecutionContainer = {
      id,
      name: 'Container',
      workspaces: [{ id: DEFAULT_WORKSPACE_ID, name: 'Workdir' }],
    };
    const next = [...containers, newContainer];
    onContainersChange(next);
    onSelectionChange(id);
    setEditingContainerId(id);
    setExpandedContainerIds((prev) => new Set(prev).add(id));
  }, [containers, onContainersChange, onSelectionChange]);

  const removeContainer = useCallback(
    (id: string) => {
      const next = containers.filter((c) => c.id !== id);
      onContainersChange(next);
      if (selectedContainerId === id) {
        onSelectionChange(next[0]?.id ?? null);
      }
      if (editingContainerId === id) setEditingContainerId(null);
      if (editingWorkspaceKey?.startsWith(`${id}:`)) setEditingWorkspaceKey(null);
    },
    [
      containers,
      selectedContainerId,
      editingContainerId,
      editingWorkspaceKey,
      onContainersChange,
      onSelectionChange,
    ]
  );

  const updateContainer = useCallback(
    (
      id: string,
      updates: Partial<Pick<ExecutionContainer, 'name' | 'executorImageId' | 'workspaces'>>
    ) => {
      const next = containers.map((c) => (c.id === id ? { ...c, ...updates } : c));
      onContainersChange(next);
    },
    [containers, onContainersChange]
  );

  const addWorkspace = useCallback(
    (containerId: string) => {
      const container = containers.find((c) => c.id === containerId);
      if (!container) return;
      const wsId = generateId('ws');
      const newWs: ExecutionWorkspace = { id: wsId, name: 'Workspace' };
      updateContainer(containerId, {
        workspaces: [...container.workspaces, newWs],
      });
      setEditingWorkspaceKey(`${containerId}:${wsId}`);
    },
    [containers, updateContainer]
  );

  const updateWorkspaceName = useCallback(
    (containerId: string, workspaceId: string, name: string) => {
      const container = containers.find((c) => c.id === containerId);
      if (!container) return;
      const next = container.workspaces.map((w) =>
        w.id === workspaceId ? { ...w, name: name.trim() || undefined } : w
      );
      updateContainer(containerId, { workspaces: next });
    },
    [containers, updateContainer]
  );

  const removeWorkspace = useCallback(
    (containerId: string, workspaceId: string) => {
      const container = containers.find((c) => c.id === containerId);
      if (!container || container.workspaces.length <= 1) return;
      if (editingWorkspaceKey === `${containerId}:${workspaceId}`) {
        setEditingWorkspaceKey(null);
      }
      updateContainer(containerId, {
        workspaces: container.workspaces.filter((w) => w.id !== workspaceId),
      });
    },
    [containers, editingWorkspaceKey, updateContainer]
  );

  const toggleExpand = useCallback((id: string) => {
    setExpandedContainerIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const openInCodeServer = useCallback(
    async (containerId: string, workspaceId: string) => {
      if (!workflowId || openingRef.current) return;
      const key = `${containerId}:${workspaceId}`;
      openingRef.current = true;
      setOpeningWorkspace(key);
      try {
        await ensureWorkflowWorkspace(workflowId, containerId, workspaceId);
        window.open(
          getCodeServerWorkflowUrl(workflowId, containerId, workspaceId),
          '_blank',
          'noopener,noreferrer'
        );
      } catch (err) {
        addNotification({
          type: 'error',
          title: 'Failed to open in Code Server',
          message: err instanceof Error ? err.message : 'Unknown error',
        });
      } finally {
        openingRef.current = false;
        setOpeningWorkspace(null);
      }
    },
    [workflowId, addNotification]
  );

  if (collapsed) {
    return (
      <aside className="execution-containers-panel execution-containers-panel--collapsed">
        <button
          type="button"
          className="execution-containers-panel__toggle"
          onClick={onToggleCollapsed}
          title="Expand execution containers"
        >
          ◀
        </button>
      </aside>
    );
  }

  return (
    <aside className="execution-containers-panel">
      <div className="execution-containers-panel__header">
        <span className="execution-containers-panel__title">Execution Containers</span>
        {onToggleCollapsed && (
          <button
            type="button"
            className="execution-containers-panel__collapse-btn"
            onClick={onToggleCollapsed}
            title="Collapse"
          >
            ▶
          </button>
        )}
      </div>
      <div className="execution-containers-panel__add">
        <button
          type="button"
          className="execution-containers-panel__add-btn"
          onClick={addContainer}
        >
          <span aria-hidden>+</span>
          Add container
        </button>
      </div>
      <div className="execution-containers-panel__list">
        {containers.length === 0 && (
          <div className="execution-containers-panel__empty">
            <span>无执行容器。添加一个或直接使用系统默认镜像 (如 opencodeflow-executor)。</span>
            {workflowId && (
              <button
                type="button"
                className="execution-containers-panel__empty-open"
                onClick={() => openInCodeServer('default', DEFAULT_WORKSPACE_ID)}
                disabled={!!openingWorkspace}
                title="Open default workspace in Code Server"
              >
                {openingWorkspace ? 'Opening…' : 'Open in Code Server'}
              </button>
            )}
          </div>
        )}
        {containers.map((container) => {
          const isSelected = selectedContainerId === container.id;
          const isExpanded = expandedContainerIds.has(container.id);
          const isEditing = editingContainerId === container.id;

          return (
            <div
              key={container.id}
              className={`execution-containers-panel__item ${isSelected ? 'is-selected' : ''}`}
            >
              <div className="execution-containers-panel__item-header">
                <span
                  className="execution-containers-panel__expand"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleExpand(container.id);
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      toggleExpand(container.id);
                    }
                  }}
                  aria-label={isExpanded ? 'Collapse' : 'Expand'}
                >
                  {isExpanded ? '▼' : '▶'}
                </span>
                <div
                  role="button"
                  tabIndex={isEditing ? -1 : 0}
                  className="execution-containers-panel__item-main"
                  onClick={() => onSelectionChange(container.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectionChange(container.id);
                    }
                  }}
                  aria-current={isSelected ? 'true' : undefined}
                  aria-label={
                    isEditing ? undefined : `Select container ${container.name || 'Untitled'}`
                  }
                >
                  {isEditing ? (
                    <IMEAwareInput
                      type="text"
                      className="execution-containers-panel__item-input"
                      value={container.name}
                      onChange={(e) => updateContainer(container.id, { name: e.target.value })}
                      onBlur={() => setEditingContainerId(null)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === 'Escape') {
                          e.currentTarget.blur();
                        }
                      }}
                      onClick={(e) => e.stopPropagation()}
                      autoFocus
                    />
                  ) : (
                    <>
                      <span
                        className="execution-containers-panel__item-name"
                        onDoubleClick={(e) => {
                          e.stopPropagation();
                          setEditingContainerId(container.id);
                        }}
                      >
                        {container.name}
                      </span>
                      <button
                        type="button"
                        className="execution-containers-panel__item-edit"
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingContainerId(container.id);
                        }}
                        title="编辑名称"
                      >
                        ✎
                      </button>
                    </>
                  )}
                </div>
                {containers.length > 1 && (
                  <button
                    type="button"
                    className="execution-containers-panel__item-delete"
                    onClick={(e) => {
                      e.stopPropagation();
                      removeContainer(container.id);
                    }}
                    title="删除容器"
                  >
                    ×
                  </button>
                )}
              </div>
              {isExpanded && (
                <div className="execution-containers-panel__item-body">
                  <div className="execution-containers-panel__section">
                    <label className="execution-containers-panel__section-label">执行镜像</label>
                    <select
                      className="execution-containers-panel__image-select"
                      value={container.executorImageId || ''}
                      onChange={(e) =>
                        updateContainer(container.id, {
                          executorImageId: e.target.value || undefined,
                        })
                      }
                      onClick={(e) => e.stopPropagation()}
                      title="未选择时使用系统默认 (如 opencodeflow-executor)"
                    >
                      <option value="">Default（系统默认）</option>
                      {executorImages.map((img) => (
                        <option key={img.id} value={img.id}>
                          {img.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="execution-containers-panel__section">
                    <label className="execution-containers-panel__section-label">工作空间</label>
                    <div className="execution-containers-panel__workspace-list">
                      {container.workspaces.map((ws) => {
                        const openKey = `${container.id}:${ws.id}`;
                        const isOpening = openingWorkspace === openKey;
                        const isEditingWs = editingWorkspaceKey === openKey;
                        return (
                          <div key={ws.id} className="execution-containers-panel__workspace">
                            {isEditingWs ? (
                              <IMEAwareInput
                                type="text"
                                className="execution-containers-panel__workspace-input"
                                value={ws.name || ''}
                                onChange={(e) =>
                                  updateWorkspaceName(container.id, ws.id, e.target.value)
                                }
                                onBlur={() => setEditingWorkspaceKey(null)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === 'Escape') {
                                    e.currentTarget.blur();
                                  }
                                }}
                                onClick={(e) => e.stopPropagation()}
                                placeholder={ws.id}
                                title="展示名称，宿主机路径使用此名称"
                                autoFocus
                              />
                            ) : (
                              <span
                                className="execution-containers-panel__workspace-name"
                                onDoubleClick={(e) => {
                                  e.stopPropagation();
                                  setEditingWorkspaceKey(openKey);
                                }}
                                title="双击编辑展示名称"
                              >
                                {ws.name || ws.id}
                              </span>
                            )}
                            <div className="execution-containers-panel__workspace-actions">
                              {!isEditingWs && (
                                <button
                                  type="button"
                                  className="execution-containers-panel__workspace-edit"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setEditingWorkspaceKey(openKey);
                                  }}
                                  title="编辑名称"
                                >
                                  ✎
                                </button>
                              )}
                              {workflowId && (
                                <button
                                  type="button"
                                  className="execution-containers-panel__workspace-open"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openInCodeServer(container.id, ws.id);
                                  }}
                                  disabled={isOpening}
                                  title="Open in Code Server"
                                >
                                  {isOpening ? '…' : 'Open'}
                                </button>
                              )}
                              {container.workspaces.length > 1 && (
                                <button
                                  type="button"
                                  className="execution-containers-panel__workspace-delete"
                                  onClick={() => removeWorkspace(container.id, ws.id)}
                                >
                                  ×
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    <button
                      type="button"
                      className="execution-containers-panel__add-ws"
                      onClick={() => addWorkspace(container.id)}
                    >
                      <span className="execution-containers-panel__add-ws-icon">+</span>
                      添加工作空间
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </aside>
  );
};

export default ExecutionContainersPanel;
