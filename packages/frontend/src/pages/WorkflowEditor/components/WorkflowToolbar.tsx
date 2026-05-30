/**
 * 工作流工具栏组件
 * 包含节点和工作流操作按钮
 * 删除节点/边：选中后按 Delete 或 Backspace
 * NODE 区域：Add/Execute/Execute downstream + More（Export/Import nodes）
 * Workflow 区域：Run/Save + More（Save As/Version history/Export/Import/Merge import/Clear）
 */

import React, { useRef, useState, useCallback, useEffect, useLayoutEffect } from 'react';

import { createPortal } from 'react-dom';

import { TOOLBAR_ICONS } from '@workspace/shared';
import { Panel } from '@xyflow/react';

interface WorkflowToolbarProps {
  // 节点操作
  onAddNode: () => void;
  onExecuteSelected: () => void;
  onExecuteDownstream: () => void;
  onExportNode: () => void;
  onImportNode: (event: React.ChangeEvent<HTMLInputElement>) => void;

  // 工作流操作
  onExecuteWorkflow: () => void;
  onSaveWorkflow: () => void;
  onSaveWorkflowAs: () => void;
  onExportWorkflow: () => void;
  onImportWorkflow: (event: React.ChangeEvent<HTMLInputElement>) => void;
  onMergeImportWorkflow: (event: React.ChangeEvent<HTMLInputElement>) => void;
  onClearCanvas: () => void | Promise<void>;
  /** 打开版本历史面板 */
  onShowVersionHistory?: () => void;
  /** 打开执行历史面板 */
  onShowExecutionHistory?: () => void;
  /** 完全初始化工作流空间（重置为镜像默认） */
  onReinitializeWorkspace?: () => void | Promise<void>;
  /** 新建容器，保留现有工作空间 */
  onRecreateContainer?: () => void | Promise<void>;
  /** 执行状态：idle | running | paused | cancelled | completed */
  executionStatus?: 'idle' | 'running' | 'paused' | 'cancelled' | 'completed';
  /** 暂停执行 */
  onPauseExecution?: () => void | Promise<void>;
  /** 取消执行 */
  onCancelExecution?: () => void | Promise<void>;
  /** 从暂停继续执行 */
  onResumeExecution?: () => void | Promise<void>;
}

const WorkflowToolbar: React.FC<WorkflowToolbarProps> = ({
  onAddNode,
  onExecuteSelected,
  onExecuteDownstream,
  onExportNode,
  onImportNode,
  onExecuteWorkflow,
  onSaveWorkflow,
  onSaveWorkflowAs,
  onExportWorkflow,
  onImportWorkflow,
  onMergeImportWorkflow,
  onClearCanvas,
  onShowVersionHistory,
  onShowExecutionHistory,
  onReinitializeWorkspace,
  onRecreateContainer,
  executionStatus = 'idle',
  onPauseExecution,
  onCancelExecution,
  onResumeExecution,
}) => {
  const [activeMenu, setActiveMenu] = useState<'node' | 'workflow' | null>(null);
  const [dropdownPosition, setDropdownPosition] = useState<{ top: number; right: number } | null>(
    null
  );
  const menuContainerRef = useRef<HTMLElement>(null);
  const nodeMenuContainerRef = useRef<HTMLElement>(null);
  const nodeMoreBtnRef = useRef<HTMLButtonElement>(null);
  const workflowMoreBtnRef = useRef<HTMLButtonElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const importWorkflowInputRef = useRef<HTMLInputElement>(null);
  const mergeImportInputRef = useRef<HTMLInputElement>(null);
  const importNodeInputRef = useRef<HTMLInputElement>(null);

  const closeMenu = useCallback(() => {
    setActiveMenu(null);
    setDropdownPosition(null);
  }, []);

  useLayoutEffect(() => {
    if (!activeMenu) return;
    const btn = activeMenu === 'node' ? nodeMoreBtnRef.current : workflowMoreBtnRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    setDropdownPosition({
      top: rect.bottom + 4,
      right: window.innerWidth - rect.right,
    });
  }, [activeMenu]);

  useEffect(() => {
    if (!activeMenu) return;
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      const inWorkflow = menuContainerRef.current?.contains(target);
      const inNode = nodeMenuContainerRef.current?.contains(target);
      const inDropdown = dropdownRef.current?.contains(target);
      // 关闭当前打开的菜单：点击其他区域时收起（含 Portal 内的 dropdown）
      if (activeMenu === 'node' && !inNode && !inDropdown) closeMenu();
      else if (activeMenu === 'workflow' && !inWorkflow && !inDropdown) closeMenu();
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        closeMenu();
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [activeMenu, closeMenu]);

  const handleImportWorkflowClick = useCallback(() => {
    importWorkflowInputRef.current?.click();
    closeMenu();
  }, [closeMenu]);

  const handleMergeImportClick = useCallback(() => {
    mergeImportInputRef.current?.click();
    closeMenu();
  }, [closeMenu]);

  const handleImportNodeClick = useCallback(() => {
    importNodeInputRef.current?.click();
    closeMenu();
  }, [closeMenu]);

  return (
    <Panel position="top-right" className="toolbar-panel">
      <section className="toolbar-section" ref={nodeMenuContainerRef}>
        <span className="toolbar-section__label">Node</span>
        <div className="toolbar-group">
          <button type="button" className="tool-btn" onClick={onAddNode} title="Add node">
            <span className="tool-btn__icon">{TOOLBAR_ICONS.add}</span>
            Add node
          </button>
          <button
            type="button"
            className="tool-btn"
            onClick={onExecuteSelected}
            title="Execute selected"
          >
            <span className="tool-btn__icon">{TOOLBAR_ICONS.execute}</span>
            Execute
          </button>
          <button
            type="button"
            className="tool-btn"
            onClick={onExecuteDownstream}
            title="Execute selected node and downstream"
          >
            <span className="tool-btn__icon">{TOOLBAR_ICONS.executeDownstream}</span>
            Execute downstream
          </button>

          {/* More 菜单入口 */}
          <div className="toolbar-more-wrap">
            <button
              ref={nodeMoreBtnRef}
              type="button"
              className={`tool-btn tool-btn--more ${activeMenu === 'node' ? 'is-open' : ''}`}
              onClick={() => (activeMenu === 'node' ? closeMenu() : setActiveMenu('node'))}
              title="More node actions"
              aria-expanded={activeMenu === 'node'}
              aria-haspopup="menu"
            >
              <span className="tool-btn__icon">⋮</span>
              More
            </button>

            {activeMenu === 'node' &&
              dropdownPosition &&
              createPortal(
                <div
                  ref={dropdownRef}
                  className="toolbar-dropdown toolbar-dropdown--portal"
                  role="menu"
                  style={{
                    position: 'fixed',
                    top: dropdownPosition.top,
                    right: dropdownPosition.right,
                  }}
                >
                  <button
                    type="button"
                    className="toolbar-dropdown__item"
                    role="menuitem"
                    onClick={() => {
                      onExportNode();
                      closeMenu();
                    }}
                    title="Export selected nodes"
                  >
                    <span className="toolbar-dropdown__icon">{TOOLBAR_ICONS.exportNodes}</span>
                    Export nodes
                  </button>
                  <button
                    type="button"
                    className="toolbar-dropdown__item"
                    role="menuitem"
                    onClick={handleImportNodeClick}
                    title="Import nodes"
                  >
                    <span className="toolbar-dropdown__icon">{TOOLBAR_ICONS.import}</span>
                    Import nodes
                  </button>
                </div>,
                document.body
              )}
          </div>

          {/* 隐藏的 file input，供 Import nodes 使用 */}
          <input
            ref={importNodeInputRef}
            type="file"
            accept=".json"
            onChange={(e) => {
              onImportNode(e);
              e.target.value = '';
            }}
            style={{ display: 'none' }}
          />
        </div>
      </section>

      <section className="toolbar-section" ref={menuContainerRef}>
        <span className="toolbar-section__label">Workflow</span>
        <div className="toolbar-group">
          {/* 画布保留：Run/Pause/Resume/Cancel, Save, More */}
          {executionStatus === 'running' && (
            <>
              <button
                type="button"
                className="tool-btn"
                onClick={onPauseExecution}
                title="Pause execution (stop at current node boundary)"
              >
                <span className="tool-btn__icon">⏸</span>
                Pause
              </button>
              <button
                type="button"
                className="tool-btn"
                onClick={onCancelExecution}
                title="Cancel execution"
              >
                <span className="tool-btn__icon">⏹</span>
                Cancel
              </button>
            </>
          )}
          {executionStatus === 'paused' && (
            <>
              <button
                type="button"
                className="tool-btn primary"
                onClick={onResumeExecution}
                title="Resume from next node"
              >
                <span className="tool-btn__icon">{TOOLBAR_ICONS.run}</span>
                Resume
              </button>
              <button
                type="button"
                className="tool-btn"
                onClick={onCancelExecution}
                title="Cancel execution"
              >
                <span className="tool-btn__icon">⏹</span>
                Cancel
              </button>
            </>
          )}
          {(executionStatus === 'idle' ||
            executionStatus === 'completed' ||
            executionStatus === 'cancelled') && (
            <button
              type="button"
              className="tool-btn primary"
              onClick={onExecuteWorkflow}
              title="Execute entire workflow (supports loop, condition nodes)"
            >
              <span className="tool-btn__icon">{TOOLBAR_ICONS.run}</span>
              Run workflow
            </button>
          )}
          <button type="button" className="tool-btn" onClick={onSaveWorkflow} title="Save workflow">
            <span className="tool-btn__icon">{TOOLBAR_ICONS.save}</span>
            Save
          </button>

          {/* More 菜单入口 */}
          <div className="toolbar-more-wrap">
            <button
              ref={workflowMoreBtnRef}
              type="button"
              className={`tool-btn tool-btn--more ${activeMenu === 'workflow' ? 'is-open' : ''}`}
              onClick={() => (activeMenu === 'workflow' ? closeMenu() : setActiveMenu('workflow'))}
              title="More workflow actions"
              aria-expanded={activeMenu === 'workflow'}
              aria-haspopup="menu"
            >
              <span className="tool-btn__icon">⋮</span>
              More
            </button>

            {activeMenu === 'workflow' &&
              dropdownPosition &&
              createPortal(
                <div
                  ref={dropdownRef}
                  className="toolbar-dropdown toolbar-dropdown--portal"
                  role="menu"
                  style={{
                    position: 'fixed',
                    top: dropdownPosition.top,
                    right: dropdownPosition.right,
                  }}
                >
                  <button
                    type="button"
                    className="toolbar-dropdown__item"
                    role="menuitem"
                    onClick={() => {
                      onSaveWorkflowAs();
                      closeMenu();
                    }}
                    title="Save as new workflow (prompts for name)"
                  >
                    <span className="toolbar-dropdown__icon">{TOOLBAR_ICONS.saveAs}</span>
                    Save As
                  </button>
                  {onShowVersionHistory && (
                    <button
                      type="button"
                      className="toolbar-dropdown__item"
                      role="menuitem"
                      onClick={() => {
                        onShowVersionHistory();
                        closeMenu();
                      }}
                      title="Version history"
                    >
                      <span className="toolbar-dropdown__icon">📜</span>
                      Version history
                    </button>
                  )}
                  {onShowExecutionHistory && (
                    <button
                      type="button"
                      className="toolbar-dropdown__item"
                      role="menuitem"
                      onClick={() => {
                        onShowExecutionHistory();
                        closeMenu();
                      }}
                      title="Execution history"
                    >
                      <span className="toolbar-dropdown__icon">📋</span>
                      Execution history
                    </button>
                  )}
                  <button
                    type="button"
                    className="toolbar-dropdown__item"
                    role="menuitem"
                    onClick={() => {
                      onExportWorkflow();
                      closeMenu();
                    }}
                    title="Export workflow"
                  >
                    <span className="toolbar-dropdown__icon">{TOOLBAR_ICONS.exportWorkflow}</span>
                    Export workflow
                  </button>
                  <button
                    type="button"
                    className="toolbar-dropdown__item"
                    role="menuitem"
                    onClick={handleImportWorkflowClick}
                    title="Import workflow (replace current canvas)"
                  >
                    <span className="toolbar-dropdown__icon">{TOOLBAR_ICONS.import}</span>
                    Import workflow
                  </button>
                  <button
                    type="button"
                    className="toolbar-dropdown__item"
                    role="menuitem"
                    onClick={handleMergeImportClick}
                    title="Merge import workflow (append to current canvas)"
                  >
                    <span className="toolbar-dropdown__icon">{TOOLBAR_ICONS.mergeImport}</span>
                    Merge import workflow
                  </button>
                  {(onReinitializeWorkspace || onRecreateContainer) && (
                    <div className="toolbar-dropdown__divider" />
                  )}
                  {onReinitializeWorkspace && (
                    <button
                      type="button"
                      className="toolbar-dropdown__item"
                      role="menuitem"
                      onClick={() => {
                        onReinitializeWorkspace();
                        closeMenu();
                      }}
                      title="Reset workspace to image defaults (overwrites all files)"
                    >
                      <span className="toolbar-dropdown__icon">🔄</span>
                      Reinitialize workspace
                    </button>
                  )}
                  {onRecreateContainer && (
                    <button
                      type="button"
                      className="toolbar-dropdown__item"
                      role="menuitem"
                      onClick={() => {
                        onRecreateContainer();
                        closeMenu();
                      }}
                      title="New container with existing files (fresh env, keep workspace)"
                    >
                      <span className="toolbar-dropdown__icon">📦</span>
                      New container (keep files)
                    </button>
                  )}
                  <div className="toolbar-dropdown__divider" />
                  <button
                    type="button"
                    className="toolbar-dropdown__item toolbar-dropdown__item--danger"
                    role="menuitem"
                    onClick={() => {
                      onClearCanvas();
                      closeMenu();
                    }}
                    title="Clear canvas: remove all nodes and edges, start fresh"
                  >
                    <span className="toolbar-dropdown__icon">{TOOLBAR_ICONS.clear}</span>
                    Clear
                  </button>
                </div>,
                document.body
              )}
          </div>

          {/* 隐藏的 file input，供 Import / Merge import 使用 */}
          <input
            ref={importWorkflowInputRef}
            type="file"
            accept=".json"
            onChange={(e) => {
              onImportWorkflow(e);
              e.target.value = '';
            }}
            style={{ display: 'none' }}
          />
          <input
            ref={mergeImportInputRef}
            type="file"
            accept=".json"
            onChange={(e) => {
              onMergeImportWorkflow(e);
              e.target.value = '';
            }}
            style={{ display: 'none' }}
          />
        </div>
      </section>
    </Panel>
  );
};

export default WorkflowToolbar;
