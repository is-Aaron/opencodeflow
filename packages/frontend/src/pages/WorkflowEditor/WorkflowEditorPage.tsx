/**
 * 工作流编辑器页面（重构版）
 * 支持多种节点类型：执行、条件、循环
 *
 * 架构说明：
 * - 画布状态: useNodesState / useEdgesState (React Flow)
 * - 节点操作: useWorkflowNodes
 * - 导入导出: useWorkflowImportExport
 * - 工作流执行: useWorkflowExecution（实现见 features/workflowExecution）
 * - 历史记录: useWorkflowHistory (Undo/Redo)
 */

import React, { useState, useCallback, useEffect, useMemo, useRef } from 'react';

import { flushSync } from 'react-dom';
import { useParams, useNavigate } from 'react-router-dom';

import { DEFAULT_MODEL, NODE_TYPES } from '@workspace/shared';
import {
  ReactFlow,
  MiniMap,
  Controls,
  Background,
  BackgroundVariant,
  useNodesState,
  useEdgesState,
  getConnectedEdges,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';

// Node Components
import ConditionNode from '../../components/workflow/ConditionNode';
import LoopNode from '../../components/workflow/LoopNode';
import NodeResultPanel from '../../components/workflow/NodeResultPanel';
import {
  looksLikeOpenCodeOutput,
  parseOpenCodeOutput,
} from '../../components/workflow/NodeResultPanel/utils';
import OpenCodeCliNode from '../../components/workflow/OpenCodeCliNode';
import StartNode from '../../components/workflow/StartNode';
import {
  AddNodeCenterUpdater,
  MergeImportWorkspaceDialog,
  notifyFullWorkflowExecution,
  notifyResumeExecution,
  notifySelectionOrDownstreamExecution,
  SelectionSync,
  type GetCenterPositionFn,
} from '../../components/workflow-editor';
import { useConfirm } from '../../contexts/ConfirmContext';
import { useUnsavedChanges } from '../../contexts/UnsavedChangesContext';
import { useWorkflows } from '../../contexts/WorkflowContext';
import { useWorkflowList } from '../../contexts/WorkflowListContext';
import { useRaccoonWorkflowStore } from '../../features/raccoon';
import { useWorkflowExecution } from '../../features/workflowExecution';
import { executeOpenCodeCommandStream } from '../../services/opencodeApi';
import {
  getWorkflow,
  updateWorkflow as apiUpdateWorkflow,
  restoreWorkflow as apiRestoreWorkflow,
} from '../../services/workflowApi';
import {
  reinitializeWorkspace as apiReinitializeWorkspace,
  recreateContainer as apiRecreateContainer,
  prepareMergeWorkspace as apiPrepareMergeWorkspace,
} from '../../services/workflowRunApi';
import { deleteWorkflowVersion, listWorkflowVersions } from '../../services/workflowVersionApi';
import { useActiveWorkflowContextStore } from '../../stores/activeWorkflowContextStore';
import { useUIStore } from '../../stores/uiStore';
import {
  type Workflow,
  type NodeData,
  type WorkflowNode,
  type NodeType,
  getOpenCodeCliConfig,
} from '../../types/workflow';
import { workflowManager } from '../../utils/workflowManager';
import {
  serializeNode,
  serializeEdge,
  workflowEdgeToReactFlowEdge,
} from '../../utils/workflowSerializers';

import {
  NodeTypeSelector,
  WorkflowToolbar,
  WorkflowHeader,
  ConfigPanels,
  SaveCommentDialog,
  VersionHistoryPanel,
  ExecutionContainersPanel,
  ExecutionHistoryPanel,
} from './components';
// Hooks
import { useKeyboardShortcuts, createWorkflowShortcuts } from './hooks/useKeyboardShortcuts';
import { useWorkflowHistory, type HistoryMetadata } from './hooks/useWorkflowHistory';
import { useWorkflowImportExport } from './hooks/useWorkflowImportExport';
import {
  useWorkflowNodes,
  buildWorkflowNodeFromReactFlow,
  getErrorMessage,
} from './hooks/useWorkflowNodes';

import type {
  FollowUpResult,
  StreamingFollowUp,
} from '../../components/workflow/NodeResultPanel/components/ContinueConversationSection';
import type { ExecutionContainer } from '@workspace/shared/workflow';
import type { Connection, Node, Edge } from '@xyflow/react';

// Styles
import '../../styles/WorkflowEditor.css';

// 将 nodeTypes 移到组件外并 memoize，避免 React Flow 警告
const nodeTypes = {
  opencodeCli: OpenCodeCliNode,
  condition: ConditionNode,
  loop: LoopNode,
  start: StartNode,
} as const;

/**
 * 工作流编辑器主组件
 */
const WorkflowEditor: React.FC = () => {
  const { id: workflowIdParam } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { workflowToMerge, clearMergeRequest } = useWorkflowList();
  const setActiveWorkflowIdForReplace = useRaccoonWorkflowStore(
    (s) => s.setActiveWorkflowIdForReplace
  );
  const { refreshWorkflows } = useWorkflows();
  const { confirm } = useConfirm();
  const { setHasUnsavedChanges } = useUnsavedChanges();

  const workflowServerId = useRef<string | undefined>(undefined);
  // Import（Raccoon 或文件）时，loadWorkflowIntoCanvas 会改变 currentWorkflow.id，URL 加载 effect 会误判并重新加载
  // URL 中的旧 workflow，覆盖刚导入的内容。此 ref 用于跳过该次覆盖（navigate 是异步的）。
  const raccoonImportInProgressRef = useRef(false);
  // 标记刚完成画布修改操作（合并/删除/清空等），用于在下一次渲染时记录操作后的快照（支持 Redo）
  // null = 无待记录快照；对象 = 待记录，附带可选 metadata（如 { currentWorkflow: null }）
  const pendingPostOpSnapshot = useRef<HistoryMetadata | null>(null);

  // 拖拽/连线时记录「变更前」快照（首个变更时捕获，防抖 300ms 后写入历史）
  const pendingDragRecord = useRef<{ nodes: Node<NodeData>[]; edges: Edge[] } | null>(null);
  const dragRecordTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const DRAG_RECORD_DEBOUNCE_MS = 300;

  // 画布容器 ref，用于计算视口中央坐标（新增节点放置位置）
  const canvasContainerRef = useRef<HTMLDivElement | null>(null);
  // 上次保存/加载时的快照，用于判断是否有未保存变更
  const lastSavedSnapshotRef = useRef<string | null>(null);
  const getCenterPositionRef = useRef<GetCenterPositionFn>(null);

  // Core State
  const [nodes, setNodes, onNodesChange] = useNodesState<Node<NodeData>>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
  const [selectedNodes, setSelectedNodes] = useState<Node<NodeData>[]>([]);
  const [currentWorkflow, setCurrentWorkflow] = useState<Workflow | null>(null);
  const [workflowName, setWorkflowName] = useState<string>('Untitled workflow');
  const [workflowDescription, setWorkflowDescription] = useState<string>('');
  const [executionContainers, setExecutionContainers] = useState<ExecutionContainer[]>([]);
  const [selectedContainerId, setSelectedContainerId] = useState<string | null>(null);
  const [panelsCollapsed, setPanelsCollapsed] = useState({ executionContainers: false });

  // UI State
  const [showNodeTypeSelector, setShowNodeTypeSelector] = useState(false);
  const [showConfigPanel, setShowConfigPanel] = useState(false);
  const [showSaveCommentDialog, setShowSaveCommentDialog] = useState(false);
  const [showVersionHistoryPanel, setShowVersionHistoryPanel] = useState(false);
  const [showExecutionHistoryPanel, setShowExecutionHistoryPanel] = useState(false);
  const [selectedNode, setSelectedNode] = useState<WorkflowNode | null>(null);
  const [selectedNodeType, setSelectedNodeType] = useState<NodeType | null>(null);
  /** Config panel focus: 'mcp' | 'skills' when opened from node equip buttons, null for full config */
  const [configPanelFocus, setConfigPanelFocus] = useState<'mcp' | 'skills' | null>(null);
  const [showResultPanel, setShowResultPanel] = useState(false);
  const [selectedNodeForResult, setSelectedNodeForResult] = useState<string | null>(null);

  // 同步右侧面板状态到 uiStore，供 RobotChat 等组件做动态布局
  const setConfigPanelOpen = useUIStore((s) => s.setConfigPanelOpen);
  const setResultPanelOpen = useUIStore((s) => s.setResultPanelOpen);
  useEffect(() => {
    setConfigPanelOpen(showConfigPanel);
    setResultPanelOpen(showResultPanel, selectedNodeForResult ?? undefined);
    return () => {
      setConfigPanelOpen(false);
      setResultPanelOpen(false);
    };
  }, [
    showConfigPanel,
    showResultPanel,
    selectedNodeForResult,
    setConfigPanelOpen,
    setResultPanelOpen,
  ]);

  /** 按节点 ID 持久化跟进对话结果，避免关闭面板后丢失 */
  const [followUpResultsByNode, setFollowUpResultsByNode] = useState<
    Record<string, FollowUpResult[]>
  >({});
  /** 按节点 ID 记录正在流式输出的跟进，由 WorkflowEditor 持有，关闭面板后仍持续接收（与 Raccoon 一致） */
  const [streamingFollowUpByNode, setStreamingFollowUpByNode] = useState<
    Record<string, StreamingFollowUp>
  >({});
  /** 合并导入时待选择 workspace 模式的工作流（从文件解析后弹出） */
  const [pendingMergeFromFile, setPendingMergeFromFile] = useState<Workflow | null>(null);

  // 节点开始执行时清空该节点的继续对话历史（重新执行 = 新 session）
  const handleClearFollowUpOnNodeStart = useCallback((nodeId: string) => {
    setFollowUpResultsByNode((prev) => {
      if (!(nodeId in prev)) return prev;
      const next = { ...prev };
      delete next[nodeId];
      return next;
    });
    setStreamingFollowUpByNode((prev) => {
      if (!(nodeId in prev)) return prev;
      const next = { ...prev };
      delete next[nodeId];
      return next;
    });
  }, []);

  const addNotification = useUIStore((s) => s.addNotification);

  // 获取视口中央的 flow 坐标，供新增节点使用（需在 ReactFlow 子组件中注册）
  const getPositionForNewNode = useCallback(() => getCenterPositionRef.current?.() ?? null, []);

  // 初始化 Hook 依赖
  const {
    handleAddNode: createNode,
    handleSaveNode: saveNodeToCanvas,
    updateNodeLabel,
    onConnect: baseOnConnect,
    getDownstreamNodes,
  } = useWorkflowNodes({
    nodes,
    edges,
    setNodes,
    setEdges,
    getPositionForNewNode,
  });

  const onWorkflowImported = useCallback(
    async (workflow: Workflow) => {
      raccoonImportInProgressRef.current = true;
      try {
        const { publishWorkflow } = await import('../../services/workflowApi');
        const w = await publishWorkflow(workflow, { workspaceMode: 'fresh' });
        await refreshWorkflows();
        navigate(`/workflow/${w.id}/edit`, { replace: true });
        addNotification({ type: 'success', title: 'Workflow imported' });
      } catch (err) {
        addNotification({
          type: 'error',
          title: 'Import failed',
          message: err instanceof Error ? err.message : 'Unknown error',
        });
      } finally {
        raccoonImportInProgressRef.current = false;
      }
    },
    [navigate, refreshWorkflows, addNotification]
  );

  const {
    handleExportWorkflow: exportWorkflow,
    handleExportNode: exportNode,
    handleImportWorkflow: importWorkflow,
    handleImportNode: importNode,
    handleMergeWorkflow: mergeWorkflow,
    getWorkflowSnapshot,
  } = useWorkflowImportExport({
    nodes,
    edges,
    setNodes,
    setEdges,
    currentWorkflow,
    setCurrentWorkflow,
    workflowName,
    setWorkflowName,
    workflowDescription,
    executionContainers,
    setExecutionContainers,
    setSelectedContainerId,
    onWorkflowImported,
  });

  const prevExecutionStatusRef = useRef<string>('idle');
  const {
    executeSelectedNodes,
    executeDownstream,
    executeWorkflow,
    workflowIdForContainer,
    executionStatus,
    pauseExecution,
    cancelExecution,
    resumeExecution,
  } = useWorkflowExecution({
    nodes,
    edges,
    setNodes,
    currentWorkflow,
    workflowName,
    executionContainers,
    selectedContainerId,
    getDownstreamNodes,
    onNodeStart: handleClearFollowUpOnNodeStart,
  });

  // 执行完成/取消时派发事件，供执行历史面板刷新
  useEffect(() => {
    const prev = prevExecutionStatusRef.current;
    prevExecutionStatusRef.current = executionStatus;
    if (
      (prev === 'running' || prev === 'paused') &&
      (executionStatus === 'completed' || executionStatus === 'cancelled')
    ) {
      window.dispatchEvent(new CustomEvent('app:execution-complete'));
    }
  }, [executionStatus]);

  // ========== 历史管理（Undo/Redo） ==========
  const { undo, redo, recordImmediate, clearHistory } = useWorkflowHistory();

  // 方案 D：同步活跃工作流快照到全局 store，供 RobotChat execute 时随 metadata 发送
  const setActiveWorkflowSnapshot = useActiveWorkflowContextStore((s) => s.setSnapshot);
  useEffect(() => {
    const snapshot = getWorkflowSnapshot();
    setActiveWorkflowSnapshot(snapshot ?? null);
    return () => setActiveWorkflowSnapshot(null);
  }, [getWorkflowSnapshot, setActiveWorkflowSnapshot]);

  /**
   * 从历史快照的 metadata 中恢复辅助状态（如 currentWorkflow）
   */
  const restoreMetadata = useCallback((metadata?: HistoryMetadata) => {
    if (!metadata) return;
    if ('currentWorkflow' in metadata) {
      setCurrentWorkflow(metadata.currentWorkflow as Workflow | null);
    }
  }, []);

  /**
   * 取消待记录的拖拽快照（不写入历史），用于切换工作流、Undo/Redo 等场景
   */
  const cancelPendingDragRecord = useCallback(() => {
    if (dragRecordTimer.current) {
      clearTimeout(dragRecordTimer.current);
      dragRecordTimer.current = null;
    }
    pendingDragRecord.current = null;
  }, []);

  /**
   * 在执行添加/删除/连接等操作前，先刷入待记录的拖拽快照（若有），
   * 避免拖拽 timer 延迟触发导致历史顺序错乱（一次 Undo 撤销多个操作）
   */
  const flushPendingDragRecord = useCallback(() => {
    if (dragRecordTimer.current) {
      clearTimeout(dragRecordTimer.current);
      dragRecordTimer.current = null;
    }
    if (pendingDragRecord.current) {
      recordImmediate(
        pendingDragRecord.current.nodes as Node<NodeData>[],
        pendingDragRecord.current.edges
      );
      pendingDragRecord.current = null;
    }
  }, [recordImmediate]);

  const handleLabelChange = useCallback(
    (nodeId: string, newLabel: string) => {
      flushPendingDragRecord();
      recordImmediate(nodes, edges);
      updateNodeLabel(nodeId, newLabel);
    },
    [updateNodeLabel, recordImmediate, nodes, edges, flushPendingDragRecord]
  );

  // 将 followUpResultsByNode 与有效节点 ID 同步（Undo/Redo 恢复快照后调用）
  const syncFollowUpToValidNodes = useCallback(
    (validNodeIds: Set<string>) => {
      setFollowUpResultsByNode((prev) => {
        const next: Record<string, FollowUpResult[]> = {};
        validNodeIds.forEach((id) => {
          const val = prev[id];
          if (val !== undefined) next[id] = val;
        });
        return next;
      });
      setStreamingFollowUpByNode((prev) => {
        const next: Record<string, StreamingFollowUp> = {};
        validNodeIds.forEach((id) => {
          const val = prev[id];
          if (val !== undefined) next[id] = val;
        });
        return next;
      });
      if (selectedNodeForResult && !validNodeIds.has(selectedNodeForResult)) {
        setShowResultPanel(false);
        setSelectedNodeForResult(null);
      }
    },
    [selectedNodeForResult]
  );

  // 撤销操作：恢复快照到画布
  const handleUndo = useCallback(() => {
    cancelPendingDragRecord();
    const state = undo();
    if (state) {
      const validNodeIds = new Set(state.nodes.map((n) => n.id));
      setNodes(state.nodes);
      setEdges(state.edges);
      restoreMetadata(state.metadata);
      syncFollowUpToValidNodes(validNodeIds);
    }
  }, [
    undo,
    setNodes,
    setEdges,
    restoreMetadata,
    cancelPendingDragRecord,
    syncFollowUpToValidNodes,
  ]);

  // 重做操作
  const handleRedo = useCallback(() => {
    cancelPendingDragRecord();
    const state = redo();
    if (state) {
      const validNodeIds = new Set(state.nodes.map((n) => n.id));
      setNodes(state.nodes);
      setEdges(state.edges);
      restoreMetadata(state.metadata);
      syncFollowUpToValidNodes(validNodeIds);
    }
  }, [
    redo,
    setNodes,
    setEdges,
    restoreMetadata,
    cancelPendingDragRecord,
    syncFollowUpToValidNodes,
  ]);

  // 同步工作流名称、描述、executionContainers
  useEffect(() => {
    if (currentWorkflow?.name) {
      setWorkflowName(currentWorkflow.name);
    }
    if (currentWorkflow) {
      setWorkflowDescription(currentWorkflow.description ?? '');
      const containers = currentWorkflow.executionContainers ?? [];
      setExecutionContainers(containers);
      setSelectedContainerId((prev) => {
        if (containers.length === 0) return null;
        if (prev && containers.some((c) => c.id === prev)) return prev;
        return containers[0]?.id ?? null;
      });
    }
  }, [currentWorkflow]);

  /**
   * Helper: load a Workflow object into the React Flow canvas
   * 防御性编码：兼容可能存在的异常数据（损坏、历史格式等）
   * @param restoreSelectedContainerId 从草稿恢复时传入，用于恢复选中的执行容器
   */
  const loadWorkflowIntoCanvas = useCallback(
    (workflow: Workflow, restoreSelectedContainerId?: string | null) => {
      cancelPendingDragRecord();
      setCurrentWorkflow(workflow);
      setWorkflowName(workflow.name);
      setWorkflowDescription(workflow.description ?? '');
      const containers = workflow.executionContainers ?? [];
      setExecutionContainers(containers);
      setSelectedContainerId(() => {
        if (containers.length === 0) return null;
        if (
          restoreSelectedContainerId &&
          containers.some((c) => c.id === restoreSelectedContainerId)
        ) {
          return restoreSelectedContainerId;
        }
        return containers[0]?.id ?? null;
      });
      clearHistory(); // 切换工作流时清空历史，避免跨工作流的错误撤销

      const validTypes: ReadonlySet<NodeType> = new Set([
        NODE_TYPES.OPENCODE_CLI,
        NODE_TYPES.CONDITION,
        NODE_TYPES.LOOP,
        NODE_TYPES.START,
      ]);

      const loadedNodes: Node<NodeData>[] = (workflow.nodes ?? []).map((node) => {
        const rawType = node.type ?? '';
        const safeType: NodeType = validTypes.has(rawType as NodeType)
          ? (rawType as NodeType)
          : NODE_TYPES.OPENCODE_CLI;
        const position =
          node.position &&
          typeof node.position.x === 'number' &&
          typeof node.position.y === 'number'
            ? node.position
            : { x: 0, y: 0 };
        return {
          id: node.id || workflowManager.generateId('node'),
          type: safeType,
          position,
          data: {
            label: typeof node.name === 'string' ? node.name : `Node ${node.id}`,
            config: node.config ?? {},
            status: 'idle' as const,
          },
        };
      });

      const nodeIds = new Set(loadedNodes.map((n) => n.id));
      const loadedEdges: Edge[] = (workflow.edges ?? [])
        .map(workflowEdgeToReactFlowEdge)
        .filter((e) => nodeIds.has(e.source) && nodeIds.has(e.target));

      setNodes(loadedNodes);
      setEdges(loadedEdges);
      lastSavedSnapshotRef.current = JSON.stringify({
        nodes: workflow.nodes ?? [],
        edges: workflow.edges ?? [],
        name: workflow.name ?? '',
      });
    },
    [setNodes, setEdges, clearHistory, cancelPendingDragRecord]
  );

  // 同步未保存变更状态到 context，供离开画布时提示
  const currentSnapshot = useMemo(
    () =>
      JSON.stringify({
        nodes: nodes.map(serializeNode),
        edges: edges.map(serializeEdge),
        name: workflowName,
        description: workflowDescription,
      }),
    [nodes, edges, workflowName, workflowDescription]
  );
  const isDirty =
    lastSavedSnapshotRef.current !== null && currentSnapshot !== lastSavedSnapshotRef.current;
  useEffect(() => {
    setHasUnsavedChanges(isDirty);
    return () => setHasUnsavedChanges(false);
  }, [isDirty, setHasUnsavedChanges]);

  // 关闭标签页/刷新时提醒保存
  useEffect(() => {
    if (!isDirty) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  // 从 URL 参数加载工作流（仅从 API 加载）
  useEffect(() => {
    if (!workflowIdParam) return;

    if (workflowServerId.current === workflowIdParam) return;

    let cancelled = false;

    getWorkflow(workflowIdParam)
      .then((w) => {
        if (cancelled) return;
        workflowServerId.current = w.id;
        loadWorkflowIntoCanvas(w.workflow);
      })
      .catch((err) => {
        if (cancelled) return;
        console.error('[WorkflowEditor] Failed to load workflow:', err);
        addNotification({
          type: 'error',
          title: 'Failed to load workflow',
          message: err instanceof Error ? err.message : 'Unknown error',
        });
      });

    return () => {
      cancelled = true;
    };
  }, [workflowIdParam, addNotification]);

  // 组件卸载时清除拖拽记录定时器、Replace 匹配上下文，避免内存泄漏和未挂载后执行
  useEffect(() => {
    return () => {
      if (dragRecordTimer.current) {
        clearTimeout(dragRecordTimer.current);
        dragRecordTimer.current = null;
      }
      setActiveWorkflowIdForReplace(null);
    };
  }, [setActiveWorkflowIdForReplace]);

  // 监听「合并工作流到当前画布」请求（从侧边栏发起）
  useEffect(() => {
    if (!workflowToMerge) return;

    const { workflow, workspaceMode } = workflowToMerge;
    const currentWorkflowId =
      currentWorkflow?.id ?? workflowManager.getOrGenerateWorkflowId(undefined);

    let cancelled = false;

    const run = async () => {
      flushPendingDragRecord();
      recordImmediate(nodes, edges);

      try {
        await apiPrepareMergeWorkspace(currentWorkflowId, workspaceMode, {
          incomingWorkflowId: workspaceMode === 'copy' ? workflow.id : undefined,
          workflow: workspaceMode === 'fresh' ? workflow : undefined,
        });
      } catch (err) {
        if (cancelled) return;
        addNotification({
          type: 'error',
          title: 'Prepare merge workspace failed',
          message: err instanceof Error ? err.message : 'Unknown error',
        });
        clearMergeRequest();
        return;
      }

      if (cancelled) return;
      const { mergedNodeIds, mergedExecutionContainers } = mergeWorkflow(workflow, {
        currentWorkflowId,
      });
      clearMergeRequest();

      if (!currentWorkflow?.id) {
        setCurrentWorkflow((prev) => ({
          id: currentWorkflowId,
          name: prev?.name ?? workflowName ?? 'Untitled workflow',
          description: prev?.description ?? workflowDescription ?? '',
          nodes: prev?.nodes ?? [],
          edges: prev?.edges ?? [],
          executionContainers: mergedExecutionContainers,
          createdAt: prev?.createdAt ?? new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        }));
      }

      if (mergedNodeIds.length > 0) {
        pendingPostOpSnapshot.current = {};
        console.info(`[WorkflowEditor] 已合并 ${mergedNodeIds.length} 个节点到当前画布`);
      }
    };

    run();
    return () => {
      cancelled = true;
    };
  }, [
    workflowToMerge,
    mergeWorkflow,
    clearMergeRequest,
    recordImmediate,
    nodes,
    edges,
    currentWorkflow?.id,
    workflowName,
    flushPendingDragRecord,
    addNotification,
    setCurrentWorkflow,
  ]);

  // 监听 Raccoon load_workflow 推送（用户从 Banner 选择 Import / Merge / Replace）
  const raccoonPending = useRaccoonWorkflowStore((s) => s.pending);
  const raccoonAction = useRaccoonWorkflowStore((s) => s.action);
  const raccoonClear = useRaccoonWorkflowStore((s) => s.clear);

  useEffect(() => {
    if (!raccoonPending || !raccoonAction) return;

    flushPendingDragRecord();

    const runRaccoonAction = async () => {
      if (raccoonAction === 'replace' && raccoonPending.targetWorkflowId) {
        raccoonImportInProgressRef.current = true;
        const workflowToLoad: Workflow = {
          ...raccoonPending.workflow,
          id: raccoonPending.targetWorkflowId,
          updatedAt: new Date().toISOString(),
        };
        loadWorkflowIntoCanvas(workflowToLoad);

        apiUpdateWorkflow(raccoonPending.targetWorkflowId, workflowToLoad, 'Loaded from Raccoon')
          .then(() => {
            refreshWorkflows();
            addNotification({
              type: 'success',
              title: `Updated workflow "${raccoonPending.workflow.name || 'Untitled'}"`,
            });
            raccoonClear();
          })
          .catch((err) => {
            addNotification({
              type: 'error',
              title: 'Failed to update workflow',
              message: err instanceof Error ? err.message : 'Unknown error',
            });
            raccoonClear();
          });
        return;
      } else if (raccoonAction === 'import') {
        cancelPendingDragRecord();
        raccoonImportInProgressRef.current = true;

        const baseName = raccoonPending.workflow.name || 'Untitled';
        const nameSuffix = ' (imported)';
        const name = baseName.endsWith(nameSuffix) ? baseName : `${baseName}${nameSuffix}`;
        const workflowToLoad: Workflow = {
          ...raccoonPending.workflow,
          id: workflowManager.getOrGenerateWorkflowId(undefined),
          name,
          createdAt: raccoonPending.workflow.createdAt ?? new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        try {
          const { publishWorkflow } = await import('../../services/workflowApi');
          const w = await publishWorkflow(workflowToLoad, { workspaceMode: 'fresh' });
          loadWorkflowIntoCanvas(workflowToLoad);
          await refreshWorkflows();
          navigate(`/workflow/${w.id}/edit`, { replace: true });
          addNotification({
            type: 'success',
            title: `Imported "${raccoonPending.workflow.name || 'Untitled'}"`,
          });
        } catch (err) {
          addNotification({
            type: 'error',
            title: 'Import failed',
            message: err instanceof Error ? err.message : 'Unknown error',
          });
        }
      } else {
        recordImmediate(nodes, edges);
        const workflow = raccoonPending.workflow;
        const currentWorkflowId =
          currentWorkflow?.id ?? workflowManager.getOrGenerateWorkflowId(undefined);
        try {
          await apiPrepareMergeWorkspace(currentWorkflowId, 'fresh', {
            workflow,
          });
        } catch (err) {
          addNotification({
            type: 'error',
            title: 'Prepare merge workspace failed',
            message: err instanceof Error ? err.message : 'Unknown error',
          });
          raccoonClear();
          return;
        }
        const { mergedNodeIds, mergedExecutionContainers } = mergeWorkflow(workflow, {
          currentWorkflowId,
        });
        pendingPostOpSnapshot.current = {};
        if (!currentWorkflow?.id) {
          setCurrentWorkflow((prev) => ({
            id: currentWorkflowId,
            name: prev?.name ?? workflowName ?? 'Untitled workflow',
            description: prev?.description ?? workflowDescription ?? '',
            nodes: prev?.nodes ?? [],
            edges: prev?.edges ?? [],
            executionContainers: mergedExecutionContainers,
            createdAt: prev?.createdAt ?? new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          }));
        }
        addNotification({
          type: 'success',
          title: `Merged ${mergedNodeIds.length} node(s) into the canvas`,
        });
      }

      raccoonClear();
    };
    runRaccoonAction();
  }, [
    raccoonPending,
    raccoonAction,
    currentWorkflow?.id,
    workflowName,
    loadWorkflowIntoCanvas,
    mergeWorkflow,
    recordImmediate,
    nodes,
    edges,
    flushPendingDragRecord,
    setCurrentWorkflow,
    cancelPendingDragRecord,
    addNotification,
    raccoonClear,
    navigate,
    refreshWorkflows,
  ]);

  // 画布修改操作（合并/删除/清空等）后，在下一次渲染时记录快照（State B），使 Redo 可以恢复到操作后状态
  useEffect(() => {
    if (pendingPostOpSnapshot.current !== null) {
      const metadata = pendingPostOpSnapshot.current;
      pendingPostOpSnapshot.current = null;
      const hasMetadata = Object.keys(metadata).length > 0;
      recordImmediate(nodes, edges, hasMetadata ? metadata : undefined);
    }
  }, [nodes, edges, recordImmediate]);

  /**
   * 判断节点变更是否重要（需要记录历史）
   */
  const hasSignificantNodeChange = useCallback((changes: Array<{ type: string }>) => {
    return changes.some(
      (c) =>
        c.type === 'position' ||
        c.type === 'dimensions' ||
        c.type === 'select' ||
        c.type === 'remove'
    );
  }, []);

  /**
   * 判断边变更是否重要（需要记录历史）
   */
  const hasSignificantEdgeChange = useCallback((changes: Array<{ type: string }>) => {
    return changes.some(
      (c) => c.type === 'select' || c.type === 'remove' || c.type === 'replace' || c.type === 'add'
    );
  }, []);

  /**
   * 在拖拽/选中等操作前记录快照，防抖后写入历史（仅记录批次开始前的状态）
   */
  const scheduleDragRecord = useCallback(() => {
    if (!pendingDragRecord.current) {
      pendingDragRecord.current = {
        nodes: JSON.parse(JSON.stringify(nodes)),
        edges: JSON.parse(JSON.stringify(edges)),
      };
    }

    if (dragRecordTimer.current) clearTimeout(dragRecordTimer.current);
    dragRecordTimer.current = setTimeout(() => {
      if (pendingDragRecord.current) {
        recordImmediate(
          pendingDragRecord.current.nodes as Node<NodeData>[],
          pendingDragRecord.current.edges
        );
        pendingDragRecord.current = null;
      }
      dragRecordTimer.current = null;
    }, DRAG_RECORD_DEBOUNCE_MS);
  }, [nodes, edges, recordImmediate]);

  // 包装 onNodesChange：拖拽/移动/删除前记录快照；删除由 React Flow 原生 deleteKeyCode 触发
  const wrappedOnNodesChange = useCallback(
    (changes: Parameters<typeof onNodesChange>[0]) => {
      const hasRemoveChange = changes.some((c) => c.type === 'remove');
      if (hasRemoveChange) {
        flushPendingDragRecord();
        recordImmediate(nodes, edges);
        const removedIds = new Set(
          (changes as Array<{ type: string; id?: string }>)
            .filter((c) => c.type === 'remove' && c.id)
            .map((c) => c.id as string)
        );
        onNodesChange(changes);
        if (removedIds.size > 0) {
          const removedNodes = nodes.filter((n) => removedIds.has(n.id));
          const toRemove = new Set(getConnectedEdges(removedNodes, edges).map((e) => e.id));
          setEdges((eds) => eds.filter((e) => !toRemove.has(e.id)));
          // 清理已删除节点的跟进对话历史
          setFollowUpResultsByNode((prev) => {
            const next = { ...prev };
            removedIds.forEach((id) => delete next[id]);
            return next;
          });
          // 若当前展示的节点被删除，关闭结果面板
          if (selectedNodeForResult && removedIds.has(selectedNodeForResult)) {
            setShowResultPanel(false);
            setSelectedNodeForResult(null);
          }
          pendingPostOpSnapshot.current = {};
        }
      } else if (hasSignificantNodeChange(changes)) {
        scheduleDragRecord();
        const hasSelectionChange = changes.some((c) => c.type === 'select');
        if (hasSelectionChange) {
          flushSync(() => onNodesChange(changes));
        } else {
          onNodesChange(changes);
        }
      } else {
        onNodesChange(changes);
      }
    },
    [
      nodes,
      edges,
      selectedNodeForResult,
      onNodesChange,
      setEdges,
      hasSignificantNodeChange,
      scheduleDragRecord,
      recordImmediate,
      flushPendingDragRecord,
    ]
  );

  // 包装 onEdgesChange：拖拽/调整/删除边前记录快照；删除由 React Flow 原生 deleteKeyCode 触发
  const wrappedOnEdgesChange = useCallback(
    (changes: Parameters<typeof onEdgesChange>[0]) => {
      const hasRemoveChange = changes.some((c) => c.type === 'remove');
      if (hasRemoveChange) {
        flushPendingDragRecord();
        recordImmediate(nodes, edges);
        onEdgesChange(changes);
        // 边单独删除时也记录操作后快照，支持 Redo（与节点删除行为一致）
        pendingPostOpSnapshot.current = {};
      } else if (hasSignificantEdgeChange(changes)) {
        scheduleDragRecord();
        onEdgesChange(changes);
      } else {
        onEdgesChange(changes);
      }
    },
    [
      nodes,
      edges,
      onEdgesChange,
      hasSignificantEdgeChange,
      scheduleDragRecord,
      recordImmediate,
      flushPendingDragRecord,
    ]
  );

  // 处理边连接（复用 useWorkflowNodes 边逻辑，页面层只做历史记录）
  const onConnect = useCallback(
    (params: Connection) => {
      flushPendingDragRecord();
      recordImmediate(nodes, edges);
      baseOnConnect(params);
    },
    [nodes, edges, recordImmediate, flushPendingDragRecord, baseOnConnect]
  );

  // 添加节点（复用 useWorkflowNodes.handleAddNode，页面层处理 UI 与历史）
  const handleAddNode = useCallback(
    (nodeType: NodeType) => {
      const newNode = createNode(nodeType);
      if (!newNode) return;

      // Start 节点无需配置，直接添加到画布
      if (nodeType === 'start') {
        flushPendingDragRecord();
        recordImmediate(nodes, edges);

        const reactFlowNode: Node<NodeData> = {
          id: newNode.id,
          type: 'start',
          position: newNode.position,
          data: { label: newNode.name, config: newNode.config, status: 'idle' },
        };
        setNodes((nds) => [...nds, reactFlowNode]);
        setShowNodeTypeSelector(false);
        setShowResultPanel(false);
        setSelectedNodeForResult(null);
        return;
      }

      setSelectedNode(newNode);
      setSelectedNodeType(nodeType);
      setConfigPanelFocus(null); // New node always shows full config
      setShowConfigPanel(true);
      setShowNodeTypeSelector(false);
      setShowResultPanel(false);
      setSelectedNodeForResult(null);
    },
    [createNode, setNodes, recordImmediate, nodes, edges, flushPendingDragRecord]
  );

  // 双击节点编辑（复用 buildWorkflowNodeFromReactFlow）
  const handleNodeDoubleClick = useCallback(
    (_event: React.MouseEvent, node: Node<NodeData>) => {
      const nodeConfig = nodes.find((n) => n.id === node.id);
      if (!nodeConfig) return;

      const nodeType = (nodeConfig.type || 'opencodeCli') as NodeType;
      if (nodeType === 'start') return; // Start 节点不可编辑

      const config = buildWorkflowNodeFromReactFlow(nodeConfig, nodeType);

      setSelectedNode(config);
      setSelectedNodeType(nodeType);
      setConfigPanelFocus(null); // Full config
      setShowConfigPanel(true);
      setShowResultPanel(false);
      setSelectedNodeForResult(null);
    },
    [nodes]
  );

  // Open MCP edit from node equip button
  const handleEquipMcp = useCallback(
    (nodeId: string) => {
      const nodeConfig = nodes.find((n) => n.id === nodeId);
      if (!nodeConfig) return;
      const nodeType = (nodeConfig.type || 'opencodeCli') as NodeType;
      if (nodeType !== 'opencodeCli') return;
      const config = buildWorkflowNodeFromReactFlow(nodeConfig, nodeType);
      setSelectedNode(config);
      setSelectedNodeType(nodeType);
      setConfigPanelFocus('mcp');
      setShowConfigPanel(true);
      setShowResultPanel(false);
      setSelectedNodeForResult(null);
    },
    [nodes]
  );

  // Open Skills edit from node equip button
  const handleEquipSkill = useCallback(
    (nodeId: string) => {
      const nodeConfig = nodes.find((n) => n.id === nodeId);
      if (!nodeConfig) return;
      const nodeType = (nodeConfig.type || 'opencodeCli') as NodeType;
      if (nodeType !== 'opencodeCli') return;
      const config = buildWorkflowNodeFromReactFlow(nodeConfig, nodeType);
      setSelectedNode(config);
      setSelectedNodeType(nodeType);
      setConfigPanelFocus('skills');
      setShowConfigPanel(true);
      setShowResultPanel(false);
      setSelectedNodeForResult(null);
    },
    [nodes]
  );

  // 保存节点配置（复用 useWorkflowNodes.handleSaveNode，页面层处理历史与 UI）
  // 已有节点：优先使用画布上的 label（用户可能在打开配置面板时已内联修改过名称）
  const handleSaveNode = useCallback(
    (node: WorkflowNode) => {
      const isNewNode = !nodes.some((n) => n.id === node.id);

      if (isNewNode) {
        flushPendingDragRecord();
        recordImmediate(nodes, edges);
      }

      const canvasNode = nodes.find((n) => n.id === node.id);
      const effectiveName = isNewNode ? node.name : (canvasNode?.data?.label ?? node.name);

      saveNodeToCanvas({ ...node, name: effectiveName });

      setShowConfigPanel(false);
      setSelectedNode(null);
      setSelectedNodeType(null);
      setConfigPanelFocus(null);
    },
    [saveNodeToCanvas, nodes, edges, recordImmediate, flushPendingDragRecord]
  );

  // 执行选中节点（使用 useOnSelectionChange 同步的 selectedNodes）
  const handleExecuteSelected = useCallback(async () => {
    const toExecute = selectedNodes.length > 0 ? selectedNodes : nodes.filter((n) => n.selected);
    if (toExecute.length === 0) {
      addNotification({ type: 'warning', title: 'Please select nodes to execute first' });
      return;
    }

    const result = await executeSelectedNodes(toExecute.map((n) => n.id));
    notifySelectionOrDownstreamExecution(addNotification, result);
  }, [selectedNodes, nodes, executeSelectedNodes, addNotification]);

  // 执行下游节点（使用 useOnSelectionChange 同步的 selectedNodes）
  const handleExecuteDownstream = useCallback(async () => {
    const toExecute = selectedNodes.length > 0 ? selectedNodes : nodes.filter((n) => n.selected);
    if (toExecute.length === 0) {
      addNotification({ type: 'warning', title: 'Please select nodes to execute first' });
      return;
    }

    if (toExecute.length > 1) {
      addNotification({ type: 'warning', title: 'Please select only one start node' });
      return;
    }

    const firstNode = toExecute[0];
    if (!firstNode) return;
    const result = await executeDownstream(firstNode.id);
    notifySelectionOrDownstreamExecution(addNotification, result);
  }, [selectedNodes, nodes, executeDownstream, addNotification]);

  // 执行工作流
  const handleExecuteWorkflow = useCallback(async () => {
    if (nodes.length === 0) {
      addNotification({ type: 'warning', title: 'Workflow is empty, cannot execute' });
      return;
    }

    const result = await executeWorkflow();
    notifyFullWorkflowExecution(addNotification, result);
  }, [nodes, executeWorkflow, addNotification]);

  // 从暂停状态继续执行
  const handleResumeExecution = useCallback(async () => {
    const result = await resumeExecution();
    notifyResumeExecution(addNotification, result);
  }, [resumeExecution, addNotification]);

  // 完全初始化工作流空间（重置为镜像默认）
  const handleReinitializeWorkspace = useCallback(async () => {
    const wfId = workflowIdForContainer ?? currentWorkflow?.id ?? workflowIdParam;
    if (!wfId) {
      addNotification({ type: 'warning', title: 'No workflow selected' });
      return;
    }
    const ok = await confirm({
      title: 'Reinitialize workspace',
      message: `This will overwrite all files in the workspace with the image defaults. This cannot be undone. To confirm, type the workflow ID below.`,
      confirmLabel: 'Reinitialize',
      cancelLabel: 'Cancel',
      variant: 'danger',
      confirmValue: wfId,
      confirmValueLabel: 'Type the workflow ID to confirm',
    });
    if (!ok) return;
    const container = currentWorkflow?.executionContainers?.find(
      (c) => c.id === selectedContainerId
    );
    const workspace = container?.workspaces?.[0];
    try {
      await apiReinitializeWorkspace(
        wfId,
        undefined, // executorImageId: use system default
        selectedContainerId || undefined,
        workspace?.id
      );
      addNotification({ type: 'success', title: 'Workspace reinitialized from image' });
    } catch (err) {
      addNotification({
        type: 'error',
        title: 'Reinitialize failed',
        message: err instanceof Error ? err.message : 'Unknown error',
      });
    }
  }, [
    workflowIdForContainer,
    currentWorkflow,
    workflowIdParam,
    selectedContainerId,
    addNotification,
    confirm,
  ]);

  // 新建容器，保留现有工作空间
  const handleRecreateContainer = useCallback(async () => {
    const wfId = workflowIdForContainer ?? currentWorkflow?.id ?? workflowIdParam;
    if (!wfId) {
      addNotification({ type: 'warning', title: 'No workflow selected' });
      return;
    }
    const ok = await confirm({
      title: 'New container (keep files)',
      message: `This will create a new executor container while keeping your existing workspace files. To confirm, type the workflow ID below.`,
      confirmLabel: 'Create container',
      cancelLabel: 'Cancel',
      variant: 'default',
      confirmValue: wfId,
      confirmValueLabel: 'Type the workflow ID to confirm',
    });
    if (!ok) return;
    const recreateContainer = currentWorkflow?.executionContainers?.find(
      (c) => c.id === selectedContainerId
    );
    const recreateWorkspace = recreateContainer?.workspaces?.[0];
    try {
      await apiRecreateContainer(
        wfId,
        undefined, // executorImageId: use system default
        selectedContainerId || undefined,
        recreateWorkspace?.id
      );
      addNotification({ type: 'success', title: 'Container recreated with existing workspace' });
    } catch (err) {
      addNotification({
        type: 'error',
        title: 'Recreate container failed',
        message: err instanceof Error ? err.message : 'Unknown error',
      });
    }
  }, [
    workflowIdForContainer,
    currentWorkflow,
    workflowIdParam,
    selectedContainerId,
    addNotification,
    confirm,
  ]);

  // 另存为：发布为新的工作流并跳转编辑
  const handleSaveWorkflowAs = useCallback(async () => {
    const baseName = (workflowName || 'Untitled workflow').trim() || 'Untitled workflow';
    const defaultName = baseName.endsWith(' (copy)') ? baseName : `${baseName} (copy)`;
    const inputName = window.prompt('Enter workflow name:', defaultName);
    if (inputName === null) return;
    const newName = (inputName.trim() || 'Untitled workflow').slice(0, 256);
    const newId = workflowManager.getOrGenerateWorkflowId(undefined);

    const workflow: Workflow = {
      id: newId,
      name: newName,
      description: workflowDescription || undefined,
      executionContainers: executionContainers.length > 0 ? executionContainers : undefined,
      nodes: nodes.map(serializeNode),
      edges: edges.map(serializeEdge),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    try {
      const { publishWorkflow } = await import('../../services/workflowApi');
      const w = await publishWorkflow(workflow, { workspaceMode: 'fresh' });
      lastSavedSnapshotRef.current = JSON.stringify({
        nodes: workflow.nodes ?? [],
        edges: workflow.edges ?? [],
        name: workflow.name ?? '',
        description: workflow.description ?? '',
      });
      await refreshWorkflows();
      addNotification({ type: 'success', title: `Saved as "${newName}"` });
      navigate(`/workflow/${w.id}/edit`, { replace: true });
    } catch (err) {
      addNotification({
        type: 'error',
        title: 'Save as failed',
        message: err instanceof Error ? err.message : 'Unknown error',
      });
    }
  }, [
    workflowName,
    workflowDescription,
    executionContainers,
    nodes,
    edges,
    refreshWorkflows,
    addNotification,
    navigate,
  ]);

  // 保存工作流（需先弹出 comment 弹窗）
  const handleSaveWorkflow = useCallback(() => {
    setShowSaveCommentDialog(true);
  }, []);

  // 用户确认 comment 后执行实际保存
  const handleSaveWithComment = useCallback(
    async (comment: string) => {
      const name = workflowName.trim() || 'Untitled workflow';

      if (!workflowServerId.current) return;

      try {
        const { serializeNode, serializeEdge } = await import('../../utils/workflowSerializers');
        const workflowId = workflowServerId.current;
        const workflow: Workflow = {
          id: workflowId,
          name,
          description: workflowDescription || undefined,
          executionContainers: executionContainers.length > 0 ? executionContainers : undefined,
          nodes: nodes.map(serializeNode),
          edges: edges.map(serializeEdge),
          createdAt: currentWorkflow?.createdAt || new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          version: currentWorkflow?.version,
        };

        await apiUpdateWorkflow(workflowServerId.current, workflow, comment);
        setCurrentWorkflow(workflow);
        lastSavedSnapshotRef.current = JSON.stringify({
          nodes: workflow.nodes ?? [],
          edges: workflow.edges ?? [],
          name: workflow.name ?? '',
          description: workflow.description ?? '',
        });
        refreshWorkflows();
        addNotification({ type: 'success', title: 'Workflow saved' });
      } catch (err) {
        addNotification({
          type: 'error',
          title: 'Save failed',
          message: err instanceof Error ? err.message : 'Unknown error',
        });
      }
      setShowSaveCommentDialog(false);
    },
    [
      workflowName,
      workflowDescription,
      executionContainers,
      currentWorkflow,
      nodes,
      edges,
      setCurrentWorkflow,
      refreshWorkflows,
      addNotification,
    ]
  );

  // 版本恢复后加载到画布
  const handleRestoreFromVersion = useCallback(
    (restored: Workflow) => {
      refreshWorkflows();
      loadWorkflowIntoCanvas(restored);
      setCurrentWorkflow(restored);
      setWorkflowName(restored.name || 'Untitled workflow');
      setExecutionContainers(restored.executionContainers ?? []);
      setSelectedContainerId((prev) => {
        const containers = restored.executionContainers ?? [];
        if (containers.length === 0) return null;
        if (prev && containers.some((c) => c.id === prev)) return prev;
        return containers[0]?.id ?? null;
      });
      addNotification({ type: 'success', title: 'Restored to version' });
    },
    [loadWorkflowIntoCanvas, refreshWorkflows, addNotification]
  );

  // 工作流名称变更（仅更新内存状态，不落盘；落盘需用户点击 Save）
  const handleSaveWorkflowName = useCallback(
    (newName: string) => {
      if (!newName.trim()) {
        setWorkflowName(currentWorkflow?.name || 'Untitled workflow');
        return;
      }
      setWorkflowName(newName.trim());
      if (currentWorkflow) {
        setCurrentWorkflow({
          ...currentWorkflow,
          name: newName.trim(),
          updatedAt: new Date().toISOString(),
        });
      }
    },
    [currentWorkflow]
  );

  // 工作流描述变更（仅更新内存状态，不落盘；落盘需用户点击 Save）
  const handleSaveWorkflowDescription = useCallback(
    (newDescription: string) => {
      setWorkflowDescription(newDescription);
      if (currentWorkflow) {
        setCurrentWorkflow({
          ...currentWorkflow,
          description: newDescription || undefined,
          updatedAt: new Date().toISOString(),
        });
      }
    },
    [currentWorkflow]
  );

  // 导出工作流
  const handleExportWorkflow = useCallback(() => {
    if (nodes.length === 0) {
      addNotification({ type: 'warning', title: 'Workflow is empty, cannot export' });
      return;
    }
    exportWorkflow();
  }, [nodes, exportWorkflow, addNotification]);

  // 导出节点（使用 useOnSelectionChange 同步的 selectedNodes）
  const handleExportNode = useCallback(() => {
    const toExport = selectedNodes.length > 0 ? selectedNodes : nodes.filter((n) => n.selected);
    if (toExport.length === 0) {
      addNotification({ type: 'warning', title: 'Please select nodes to export first' });
      return;
    }
    if (toExport.length > 1) {
      addNotification({ type: 'warning', title: 'Only one node can be exported at a time' });
      return;
    }
    if (!exportNode(toExport)) {
      addNotification({ type: 'error', title: 'Export failed. Please try again.' });
    }
  }, [selectedNodes, nodes, exportNode, addNotification]);

  // 导入节点
  const handleImportNode = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      if (!file) return;

      importNode(file)
        .then(() => {
          addNotification({ type: 'success', title: 'Node imported successfully' });
        })
        .catch((error: unknown) => {
          addNotification({
            type: 'error',
            title: 'Node import failed',
            message: getErrorMessage(error),
          });
        });

      event.target.value = '';
    },
    [importNode, addNotification]
  );

  // 导入工作流（替换当前画布）
  const handleImportWorkflow = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      if (!file) return;

      cancelPendingDragRecord();
      importWorkflow(file)
        .then(() => {
          addNotification({ type: 'success', title: 'Workflow imported successfully!' });
        })
        .catch((error: unknown) => {
          addNotification({
            type: 'error',
            title: 'Import failed',
            message: getErrorMessage(error),
          });
        });

      event.target.value = '';
    },
    [importWorkflow, cancelPendingDragRecord, addNotification]
  );

  // 合并导入工作流（追加到当前画布）— 先解析文件，弹出 workspace 模式选择，再 prepare + merge
  const handleMergeImportWorkflow = useCallback(
    async (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      if (!file) return;
      event.target.value = '';

      try {
        const workflow = await workflowManager.importWorkflow(file);
        flushPendingDragRecord();
        recordImmediate(nodes, edges);
        setPendingMergeFromFile(workflow);
      } catch (error: unknown) {
        addNotification({
          type: 'error',
          title: 'Merge import failed',
          message: getErrorMessage(error),
        });
      }
    },
    [recordImmediate, nodes, edges, flushPendingDragRecord, addNotification]
  );

  // 合并导入 workspace 模式选择确认（Copy / Fresh）
  const handleMergeFromFileWorkspaceChoice = useCallback(
    async (mode: 'copy' | 'fresh') => {
      const workflow = pendingMergeFromFile;
      if (!workflow) return;

      const currentWorkflowId =
        currentWorkflow?.id ?? workflowManager.getOrGenerateWorkflowId(undefined);

      try {
        await apiPrepareMergeWorkspace(currentWorkflowId, mode, {
          incomingWorkflowId: mode === 'copy' ? workflow.id : undefined,
          workflow: mode === 'fresh' ? workflow : undefined,
        });
      } catch (err) {
        addNotification({
          type: 'error',
          title: 'Prepare merge workspace failed',
          message: err instanceof Error ? err.message : 'Unknown error',
        });
        setPendingMergeFromFile(null);
        return;
      }

      const { mergedNodeIds, mergedExecutionContainers } = mergeWorkflow(workflow, {
        currentWorkflowId,
      });
      pendingPostOpSnapshot.current = {};
      setPendingMergeFromFile(null);

      if (!currentWorkflow?.id) {
        setCurrentWorkflow((prev) => ({
          id: currentWorkflowId,
          name: prev?.name ?? workflowName ?? 'Untitled workflow',
          description: prev?.description ?? workflowDescription ?? '',
          nodes: prev?.nodes ?? [],
          edges: prev?.edges ?? [],
          executionContainers: mergedExecutionContainers,
          createdAt: prev?.createdAt ?? new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        }));
      }

      addNotification({
        type: 'success',
        title: `Merged ${mergedNodeIds.length} node(s) into the canvas`,
      });
    },
    [
      pendingMergeFromFile,
      currentWorkflow?.id,
      workflowName,
      mergeWorkflow,
      addNotification,
      setCurrentWorkflow,
    ]
  );

  // 清空画布
  const handleClearCanvas = useCallback(async () => {
    if (nodes.length === 0 && edges.length === 0) return;

    const message = isDirty
      ? 'You have unsaved changes. Clear entire canvas? All changes will be lost.'
      : 'Clear entire canvas? This will remove all nodes and edges.';

    const ok = await confirm({
      title: 'Clear canvas',
      message,
      confirmLabel: 'Clear',
      cancelLabel: 'Cancel',
      variant: 'danger',
    });
    if (ok) {
      flushPendingDragRecord();
      // 清空前记录快照（State A），附带 currentWorkflow 以便 Undo 恢复工作流关联
      recordImmediate(nodes, edges, { currentWorkflow });

      setNodes([]);
      setEdges([]);
      setSelectedNodes([]);
      setCurrentWorkflow(null);
      setWorkflowName('Untitled workflow');
      setWorkflowDescription('');
      setExecutionContainers([]);
      setSelectedContainerId(null);
      setFollowUpResultsByNode({});
      setShowConfigPanel(false);
      setSelectedNode(null);
      setSelectedNodeType(null);
      setConfigPanelFocus(null);
      setShowResultPanel(false);
      setSelectedNodeForResult(null);

      // State B 也需要记录 currentWorkflow: null，以便 Redo 重新清除关联
      pendingPostOpSnapshot.current = { currentWorkflow: null };

      // 若当前从 URL 打开某工作流（/workflow/:id），清空后导航到 /workflow
      if (workflowIdParam) {
        navigate('/workflow/new', { replace: true });
      }
    }
  }, [
    nodes,
    edges,
    isDirty,
    setNodes,
    setEdges,
    setSelectedNodes,
    recordImmediate,
    currentWorkflow,
    flushPendingDragRecord,
    workflowIdParam,
    navigate,
    confirm,
  ]);

  // 处理查看节点结果
  const handleShowNodeResult = useCallback((nodeId: string) => {
    setSelectedNodeForResult(nodeId);
    setShowResultPanel(true);
    // 关闭配置面板，避免两个右侧面板重叠
    setShowConfigPanel(false);
    setSelectedNode(null);
    setSelectedNodeType(null);
    setConfigPanelFocus(null);
  }, []);

  // 跟进对话完成时，将结果持久化到父组件 state（按节点 ID 存储，关闭面板后仍可恢复）
  const handleFollowUpComplete = useCallback((nodeId: string, fr: FollowUpResult) => {
    setFollowUpResultsByNode((prev) => ({
      ...prev,
      [nodeId]: [...(prev[nodeId] ?? []), fr],
    }));
  }, []);

  /**
   * 发起跟进对话，流式逻辑由 WorkflowEditor 持有，不传 AbortSignal，关闭面板后仍持续接收（与 Raccoon 一致）
   */
  const streamingNodeIdsRef = useRef<Set<string>>(new Set());
  const handleStartFollowUp = useCallback(
    (nodeId: string, prompt: string) => {
      if (streamingNodeIdsRef.current.has(nodeId)) return;
      streamingNodeIdsRef.current.add(nodeId);
      const node = nodes.find((n) => n.id === nodeId);
      if (!node?.data?.result) {
        streamingNodeIdsRef.current.delete(nodeId);
        return;
      }

      const result = node.data.result;
      const hasStdout = Boolean(result.stdout?.trim());
      const isOpenCodeCli = hasStdout && looksLikeOpenCodeOutput(result.stdout);
      const sessionId =
        result.sessionId ??
        (isOpenCodeCli ? parseOpenCodeOutput(result.stdout).sessionId : undefined);
      if (!sessionId) {
        streamingNodeIdsRef.current.delete(nodeId);
        return;
      }

      const opencodeCliConfig = getOpenCodeCliConfig(node);
      const executionContainerId =
        opencodeCliConfig?.executionContainerId?.trim() && opencodeCliConfig?.workspaceId?.trim()
          ? opencodeCliConfig.executionContainerId.trim()
          : undefined;
      const workspace = result.cwd?.trim();

      setStreamingFollowUpByNode((prev) => ({ ...prev, [nodeId]: { prompt, output: '' } }));

      let accumulatedOutput = '';

      const execOptions = {
        sessionId,
        cwd: workspace,
        workspace,
        executorImageId:
          opencodeCliConfig?.executorImageId?.trim() ||
          executionContainers
            .find((c) => c.id === (executionContainerId ?? selectedContainerId ?? ''))
            ?.executorImageId?.trim() ||
          undefined,
        executionContainerId: executionContainerId ?? selectedContainerId ?? undefined,
        workflowId: workflowIdForContainer ?? currentWorkflow?.id ?? workflowIdParam ?? undefined,
        model: DEFAULT_MODEL,
        timeout:
          typeof opencodeCliConfig?.timeout === 'number' && opencodeCliConfig.timeout > 0
            ? opencodeCliConfig.timeout
            : undefined,
        mcpPluginIds: opencodeCliConfig?.mcpPluginIds?.length
          ? opencodeCliConfig.mcpPluginIds
          : undefined,
        mcpPluginVars:
          opencodeCliConfig?.mcpPluginVars &&
          Object.keys(opencodeCliConfig.mcpPluginVars ?? {}).length > 0
            ? opencodeCliConfig.mcpPluginVars
            : undefined,
      };

      executeOpenCodeCommandStream(
        prompt,
        (chunk: string) => {
          accumulatedOutput += chunk;
          setStreamingFollowUpByNode((prev) => {
            const cur = prev[nodeId];
            if (!cur) return prev;
            return { ...prev, [nodeId]: { ...cur, output: cur.output + chunk } };
          });
        },
        execOptions
        // intentionally no AbortSignal - stream continues when panel closes
      )
        .then(({ result: res }) => {
          handleFollowUpComplete(nodeId, {
            prompt,
            stdout: res.stdout || '',
            success: res.success ?? true,
            sessionId: res.sessionId,
          });
        })
        .catch((err) => {
          const message = err instanceof Error ? err.message : String(err);
          addNotification({
            type: 'error',
            title: 'Follow-up failed',
            message: message.length > 80 ? `${message.substring(0, 80)}...` : message,
          });
          handleFollowUpComplete(nodeId, {
            prompt,
            stdout: accumulatedOutput,
            success: false,
          });
        })
        .finally(() => {
          streamingNodeIdsRef.current.delete(nodeId);
          setStreamingFollowUpByNode((prev) => {
            if (!(nodeId in prev)) return prev;
            const next = { ...prev };
            delete next[nodeId];
            return next;
          });
        });
    },
    [
      nodes,
      executionContainers,
      selectedContainerId,
      workflowIdForContainer,
      currentWorkflow,
      workflowIdParam,
      handleFollowUpComplete,
      addNotification,
    ]
  );

  /** 供 NodeResultPanel 调用的封装，绑定当前选中节点 */
  const handlePanelStartFollowUp = useCallback(
    (prompt: string) => {
      if (selectedNodeForResult) handleStartFollowUp(selectedNodeForResult, prompt);
    },
    [selectedNodeForResult, handleStartFollowUp]
  );

  // 获取选中节点的结果（简化版：直接透传节点数据，状态由子组件处理）
  // opencodeCli 节点会附带 config，供 View details 内继续对话时继承 timeout、MCP 等；执行请求中 model 固定为默认 minimax/MiniMax-M2.7
  const selectedNodeResultData = useMemo(() => {
    if (!selectedNodeForResult) return null;
    const node = nodes.find((n) => n.id === selectedNodeForResult);
    if (!node) return null;

    const status = node.data.status || 'idle';
    const result = node.data.result || {
      success: status === 'success',
      stdout: '',
      stderr: '',
      exitCode: status === 'success' ? 0 : status === 'error' ? 1 : -1,
      logs: [],
    };

    const opencodeCliConfig = getOpenCodeCliConfig(node);
    const executionContainerId =
      opencodeCliConfig?.executionContainerId?.trim() && opencodeCliConfig?.workspaceId?.trim()
        ? opencodeCliConfig.executionContainerId.trim()
        : undefined;

    return {
      nodeName: node.data.label,
      result,
      status: status as 'idle' | 'running' | 'success' | 'error' | 'skipped',
      startedAt: node.data.startedAt as number | undefined,
      opencodeCliConfig,
      executionContainerId,
    };
  }, [selectedNodeForResult, nodes]);

  // React Flow 原生删除前的确认（键盘 Delete/Backspace）
  const handleBeforeDelete = useCallback(
    async ({
      nodes: nodesToDelete,
      edges: edgesToDelete,
    }: {
      nodes: Node<NodeData>[];
      edges: Edge[];
    }) => {
      const count = nodesToDelete.length + edgesToDelete.length;
      if (count === 0) return true;
      return confirm({
        title: 'Delete elements',
        message: `Delete ${count} selected element(s)?`,
        confirmLabel: 'Delete',
        cancelLabel: 'Cancel',
        variant: 'danger',
      });
    },
    [confirm]
  );

  // 关闭配置面板
  const handleCloseConfigPanel = useCallback(() => {
    setShowConfigPanel(false);
    setSelectedNode(null);
    setSelectedNodeType(null);
    setConfigPanelFocus(null);
  }, []);

  // 关闭结果面板（useCallback 稳定引用，避免子组件 keydown effect 因 onClose 变化而反复执行）
  const handleCloseResultPanel = useCallback(() => {
    setShowResultPanel(false);
    setSelectedNodeForResult(null);
  }, []);

  // ========== 键盘快捷键（Delete/Backspace 由 React Flow 原生处理，避免闭包延迟） ==========
  const shortcuts = useMemo(
    () =>
      createWorkflowShortcuts({
        onUndo: handleUndo,
        onRedo: handleRedo,
        onSave: handleSaveWorkflow,
      }),
    [handleUndo, handleRedo, handleSaveWorkflow]
  );

  useKeyboardShortcuts({
    enabled: !showConfigPanel && !showNodeTypeSelector, // 配置面板/选择器打开时禁用
    shortcuts,
  });

  return (
    <div className="workflow-editor">
      <WorkflowHeader
        workflowName={workflowName}
        onNameChange={handleSaveWorkflowName}
        workflowDescription={workflowDescription}
        onDescriptionChange={handleSaveWorkflowDescription}
      />

      <div className="workflow-body">
        <ExecutionContainersPanel
          containers={executionContainers}
          selectedContainerId={selectedContainerId}
          onContainersChange={(next) => {
            setExecutionContainers(next);
            if (currentWorkflow) {
              setCurrentWorkflow({
                ...currentWorkflow,
                executionContainers: next,
                updatedAt: new Date().toISOString(),
              });
            }
          }}
          onSelectionChange={setSelectedContainerId}
          collapsed={panelsCollapsed.executionContainers}
          onToggleCollapsed={() =>
            setPanelsCollapsed((p) => ({ ...p, executionContainers: !p.executionContainers }))
          }
          workflowId={workflowIdForContainer ?? currentWorkflow?.id ?? workflowIdParam ?? null}
        />
        <div className="workflow-canvas" ref={canvasContainerRef}>
          <ReactFlow
            nodes={nodes.map((node) => ({
              ...node,
              data: {
                ...node.data,
                onShowResult: handleShowNodeResult,
                onLabelChange: handleLabelChange,
                ...(node.type === 'opencodeCli' && {
                  onEquipMcp: handleEquipMcp,
                  onEquipSkill: handleEquipSkill,
                }),
              },
            }))}
            edges={edges}
            onNodesChange={wrappedOnNodesChange}
            onEdgesChange={wrappedOnEdgesChange}
            onConnect={onConnect}
            onNodeDoubleClick={handleNodeDoubleClick}
            nodeTypes={nodeTypes}
            deleteKeyCode={['Delete', 'Backspace']}
            onBeforeDelete={handleBeforeDelete}
            fitView
          >
            <SelectionSync onSelectionChange={setSelectedNodes} />
            <AddNodeCenterUpdater
              containerRef={canvasContainerRef}
              getCenterRef={getCenterPositionRef}
            />
            <Background variant={BackgroundVariant.Dots} gap={16} size={1} />
            <Controls />
            <MiniMap
              nodeColor={(node) => {
                switch (node.type) {
                  case 'start':
                    return '#4caf50';
                  case 'opencodeCli':
                    return '#2563eb';
                  case 'condition':
                    return '#ff9800';
                  case 'loop':
                    return '#9c27b0';
                  default:
                    return '#2563eb';
                }
              }}
              maskColor="rgba(0, 0, 0, 0.1)"
              maskStrokeColor="rgba(0, 0, 0, 0.2)"
              maskStrokeWidth={1}
              nodeStrokeColor="#ffffff"
              nodeStrokeWidth={2}
            />

            <WorkflowToolbar
              onAddNode={() => setShowNodeTypeSelector(true)}
              onExecuteSelected={handleExecuteSelected}
              onExecuteDownstream={handleExecuteDownstream}
              onExportNode={handleExportNode}
              onImportNode={handleImportNode}
              onExecuteWorkflow={handleExecuteWorkflow}
              onSaveWorkflow={handleSaveWorkflow}
              onSaveWorkflowAs={handleSaveWorkflowAs}
              onExportWorkflow={handleExportWorkflow}
              onImportWorkflow={handleImportWorkflow}
              onMergeImportWorkflow={handleMergeImportWorkflow}
              onClearCanvas={handleClearCanvas}
              onShowVersionHistory={
                workflowServerId.current ? () => setShowVersionHistoryPanel(true) : undefined
              }
              onShowExecutionHistory={() => setShowExecutionHistoryPanel(true)}
              onReinitializeWorkspace={handleReinitializeWorkspace}
              onRecreateContainer={handleRecreateContainer}
              executionStatus={executionStatus}
              onPauseExecution={pauseExecution}
              onCancelExecution={cancelExecution}
              onResumeExecution={() => void handleResumeExecution()}
            />
          </ReactFlow>
        </div>
      </div>

      <SaveCommentDialog
        isOpen={showSaveCommentDialog}
        onClose={() => setShowSaveCommentDialog(false)}
        onConfirm={handleSaveWithComment}
        title="Save workflow"
        placeholder="e.g. Added condition node, fixed loop config"
      />

      {pendingMergeFromFile && (
        <MergeImportWorkspaceDialog
          workflow={pendingMergeFromFile}
          onChooseCopy={() => handleMergeFromFileWorkspaceChoice('copy')}
          onChooseFresh={() => handleMergeFromFileWorkspaceChoice('fresh')}
          onCancel={() => setPendingMergeFromFile(null)}
        />
      )}

      <ExecutionHistoryPanel
        isOpen={showExecutionHistoryPanel}
        onClose={() => setShowExecutionHistoryPanel(false)}
        workflowId={workflowServerId.current ?? workflowIdParam ?? null}
        workflowName={workflowName}
      />

      <VersionHistoryPanel
        isOpen={showVersionHistoryPanel}
        onClose={() => setShowVersionHistoryPanel(false)}
        workflowId={workflowServerId.current ?? ''}
        workflowName={workflowName}
        currentSnapshot={getWorkflowSnapshot()?.workflow ?? null}
        onRestore={handleRestoreFromVersion}
        listVersions={listWorkflowVersions}
        restoreWorkflow={
          workflowServerId.current
            ? (id, opts) => apiRestoreWorkflow(id, opts).then((w) => w.workflow)
            : undefined
        }
        deleteVersion={deleteWorkflowVersion}
      />

      {/* Node Type Selector Modal */}
      <NodeTypeSelector
        isOpen={showNodeTypeSelector}
        onClose={() => setShowNodeTypeSelector(false)}
        onSelectType={handleAddNode}
      />

      {/* Config Panels */}
      <ConfigPanels
        isOpen={showConfigPanel}
        node={selectedNode}
        nodeType={selectedNodeType}
        configPanelFocus={configPanelFocus}
        executionContainers={executionContainers}
        onSave={handleSaveNode}
        onClose={handleCloseConfigPanel}
      />

      {/* Result Panel */}
      {showResultPanel && selectedNodeResultData && selectedNodeForResult && (
        <NodeResultPanel
          key={selectedNodeForResult}
          nodeName={selectedNodeResultData.nodeName}
          result={selectedNodeResultData.result}
          status={selectedNodeResultData.status}
          startedAt={selectedNodeResultData.startedAt}
          followUpResults={followUpResultsByNode[selectedNodeForResult] ?? []}
          streamingFollowUp={streamingFollowUpByNode[selectedNodeForResult] ?? null}
          onStartFollowUp={handlePanelStartFollowUp}
          onClose={handleCloseResultPanel}
        />
      )}
    </div>
  );
};

export default WorkflowEditor;
