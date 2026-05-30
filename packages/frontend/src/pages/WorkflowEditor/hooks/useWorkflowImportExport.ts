/**
 * 工作流导入导出 Hook
 * 处理工作流和节点的导入导出操作
 *
 * 新增「合并导入」功能：
 * - handleMergeWorkflow: 将工作流的节点/边追加到当前画布（而非替换）
 * - 从文件合并导入由 WorkflowEditorPage 处理（含 workspace 模式选择）
 * - 自动重映射 ID 防冲突，自动计算位置偏移防重叠
 */

import { useCallback, type Dispatch, type SetStateAction } from 'react';

import { NODE_TYPES } from '@workspace/shared';
import { regenerateIdsForMerge, type ExecutionContainer } from '@workspace/shared/workflow';

import { workflowManager } from '../../../utils/workflowManager';
import {
  serializeNode,
  serializeEdge,
  deduplicateEdgeId,
  workflowEdgeToReactFlowEdge,
} from '../../../utils/workflowSerializers';

import type { Workflow, NodeData, WorkflowNode } from '../../../types/workflow';
import type { Node, Edge } from '@xyflow/react';

interface UseWorkflowImportExportProps {
  nodes: Node<NodeData>[];
  edges: Edge[];
  setNodes: Dispatch<SetStateAction<Node<NodeData>[]>>;
  setEdges: Dispatch<SetStateAction<Edge[]>>;
  currentWorkflow: Workflow | null;
  setCurrentWorkflow: Dispatch<SetStateAction<Workflow | null>>;
  /** 工作流名称（表单状态），用于快照与导出，与 currentWorkflow.name 可能暂不同步 */
  workflowName: string;
  setWorkflowName: Dispatch<SetStateAction<string>>;
  /** 工作流描述（表单状态），用于快照与导出 */
  workflowDescription?: string;
  /** 执行容器列表，用于导出/快照 */
  executionContainers?: import('@workspace/shared/workflow').ExecutionContainer[];
  /** 选中的执行容器 ID */
  selectedContainerId?: string | null;
  /** 导入时同步执行容器 */
  setExecutionContainers?: Dispatch<
    SetStateAction<import('@workspace/shared/workflow').ExecutionContainer[]>
  >;
  /** 导入时同步选中容器 */
  setSelectedContainerId?: Dispatch<SetStateAction<string | null>>;
  /** 完全替换导入完成后回调（用于 navigate、防 URL effect 覆盖，与 Raccoon Import 一致） */
  onWorkflowImported?: (workflow: Workflow) => void;
}

/** 方案 D：活跃工作流快照 */
export interface WorkflowSnapshot {
  id: string;
  name: string;
  workflow: Workflow;
}

interface UseWorkflowImportExportReturn {
  handleExportWorkflow: () => void;
  /** @param selectedNodesOverride 可选，用于解决 state 更新滞后时的选中判定（由 selectedNodesRef 传入） */
  handleExportNode: (selectedNodesOverride?: Node<NodeData>[]) => boolean;
  handleImportWorkflow: (file: File) => Promise<void>;
  handleImportNode: (file: File) => Promise<void>;
  /** 将工作流合并到当前画布（追加而非替换）；options.currentWorkflowId 可选，用于与 prepare 使用同一 id */
  handleMergeWorkflow: (
    workflow: Workflow,
    options?: { currentWorkflowId?: string }
  ) => { mergedNodeIds: string[]; mergedExecutionContainers: ExecutionContainer[] };
  /** 方案 D：从当前画布构建工作流快照，无有效工作流时返回 null */
  getWorkflowSnapshot: () => WorkflowSnapshot | null;
}

// =============================================================================
// 位置偏移计算
// =============================================================================

/**
 * 计算将新节点放置在现有节点右侧的偏移量
 * 如果画布为空，不做偏移
 */
function computePositionOffset(existingNodes: Node<NodeData>[]): { x: number; y: number } {
  if (existingNodes.length === 0) return { x: 0, y: 0 };

  const maxX = Math.max(...existingNodes.map((n) => n.position.x));
  const minY = Math.min(...existingNodes.map((n) => n.position.y));

  return {
    x: maxX + 300, // 在最右侧节点右边 300px
    y: minY, // 与现有节点顶部对齐
  };
}

/**
 * 计算导入节点自身的原点偏移（使导入的子工作流从 0,0 开始计算）
 */
function computeIncomingOrigin(incomingNodes: { position: { x: number; y: number } }[]): {
  x: number;
  y: number;
} {
  if (incomingNodes.length === 0) return { x: 0, y: 0 };
  const minX = Math.min(...incomingNodes.map((n) => n.position.x));
  const minY = Math.min(...incomingNodes.map((n) => n.position.y));
  return { x: minX, y: minY };
}

export function useWorkflowImportExport({
  nodes,
  edges,
  setNodes,
  setEdges,
  currentWorkflow,
  setCurrentWorkflow,
  workflowName,
  setWorkflowName,
  workflowDescription = '',
  executionContainers = [],
  setExecutionContainers,
  setSelectedContainerId,
  onWorkflowImported,
}: UseWorkflowImportExportProps): UseWorkflowImportExportReturn {
  /** 从当前画布构建 Workflow 对象（供导出与方案 D 快照复用） */
  const buildWorkflowFromCanvas = useCallback((): Workflow | null => {
    if (nodes.length === 0) return null;
    const edgeIdSet = new Set<string>();
    const fixedEdges = edges.map((edge) => {
      const serialized = serializeEdge(edge);
      return {
        ...serialized,
        id: deduplicateEdgeId(serialized.id, edge.source, edge.target, edgeIdSet),
      };
    });
    const exportId = workflowManager.getOrGenerateWorkflowId(currentWorkflow?.id);
    return {
      id: exportId,
      name: workflowName?.trim() || currentWorkflow?.name || 'Exported workflow',
      description: workflowDescription || currentWorkflow?.description,
      executionContainers: executionContainers.length > 0 ? executionContainers : undefined,
      nodes: nodes.map(serializeNode),
      edges: fixedEdges,
      createdAt: currentWorkflow?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }, [nodes, edges, currentWorkflow, workflowName, workflowDescription, executionContainers]);

  /**
   * 方案 D：从当前画布构建工作流快照
   */
  const getWorkflowSnapshot = useCallback((): WorkflowSnapshot | null => {
    const workflow = buildWorkflowFromCanvas();
    if (!workflow) return null;
    return { id: workflow.id, name: workflow.name, workflow };
  }, [buildWorkflowFromCanvas]);

  /**
   * 导出工作流
   */
  const handleExportWorkflow = useCallback(() => {
    const workflow = buildWorkflowFromCanvas();
    if (!workflow) return;

    const blob = workflowManager.exportWorkflow(workflow);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${workflow.name}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, [buildWorkflowFromCanvas]);

  /**
   * 导出选中的节点
   * @param selectedNodesOverride 可选， caller 传入时优先使用，避免 state 更新滞后
   * @returns 是否成功导出
   */
  const handleExportNode = useCallback(
    (selectedNodesOverride?: Node<NodeData>[]): boolean => {
      const selectedNodes =
        selectedNodesOverride && selectedNodesOverride.length > 0
          ? selectedNodesOverride
          : nodes.filter((n) => n.selected);
      if (selectedNodes.length === 0 || selectedNodes.length > 1) {
        return false;
      }

      const firstSelected = selectedNodes[0];
      if (!firstSelected) return false;
      const nodeConfig = serializeNode(firstSelected);

      const blob = workflowManager.exportNode(nodeConfig);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${nodeConfig.name}.node.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      return true;
    },
    [nodes]
  );

  /**
   * 导入工作流
   */
  const handleImportWorkflow = useCallback(
    async (file: File): Promise<void> => {
      const workflow = await workflowManager.importWorkflow(file);

      setCurrentWorkflow(workflow);
      setWorkflowName(workflow.name || 'Imported workflow');
      setExecutionContainers?.(workflow.executionContainers ?? []);
      setSelectedContainerId?.((prev) => {
        const containers = workflow.executionContainers ?? [];
        if (containers.length === 0) return null;
        if (prev && containers.some((c) => c.id === prev)) return prev;
        return containers[0]?.id ?? null;
      });

      const reactFlowNodes: Node<NodeData>[] = (workflow.nodes ?? []).map((node) => {
        let reactFlowType: string;
        const nodeType = node.type as string;
        if (nodeType === 'opencodeCli') {
          reactFlowType = 'opencodeCli';
        } else if (nodeType === 'condition') {
          reactFlowType = 'condition';
        } else if (nodeType === 'loop') {
          reactFlowType = 'loop';
        } else if (nodeType === 'start') {
          reactFlowType = 'start';
        } else {
          reactFlowType = 'opencodeCli';
        }

        const position = node.position || { x: 0, y: 0 };

        return {
          id: node.id,
          type: reactFlowType,
          position,
          data: {
            label: node.name || `Node ${node.id}`,
            config: node.config || {},
            status: 'idle' as const,
          },
        };
      });

      const reactFlowEdges: Edge[] = (workflow.edges ?? []).map(workflowEdgeToReactFlowEdge);

      if (reactFlowNodes.length === 0) {
        throw new Error('Imported workflow has no nodes');
      }

      const nodeIds = new Set(reactFlowNodes.map((n) => n.id));
      const validEdges: Edge[] = [];
      const edgeIdSet = new Set<string>();

      for (const edge of reactFlowEdges) {
        const edgeId = deduplicateEdgeId(edge.id, edge.source, edge.target, edgeIdSet);

        if (!nodeIds.has(edge.source) || !nodeIds.has(edge.target)) {
          continue;
        }
        validEdges.push({
          ...edge,
          id: edgeId,
        });
      }

      setNodes(reactFlowNodes);
      setEdges(validEdges);

      // Persist via onWorkflowImported (publishes to API and navigates)
      onWorkflowImported?.(workflow);
    },
    [
      setCurrentWorkflow,
      setWorkflowName,
      setNodes,
      setEdges,
      setExecutionContainers,
      setSelectedContainerId,
      onWorkflowImported,
    ]
  );

  /**
   * 导入节点
   */
  const handleImportNode = useCallback(
    async (file: File): Promise<void> => {
      const nodeConfig = await workflowManager.importNode(file);

      const newId = workflowManager.generateId('node');
      const posX = nodeConfig.position?.x ?? 0;
      const posY = nodeConfig.position?.y ?? 0;
      const newNode: WorkflowNode = {
        ...nodeConfig,
        id: newId,
        position: {
          x: posX + 50,
          y: posY + 50,
        },
      } as WorkflowNode;

      const reactFlowNode: Node<NodeData> = {
        id: newNode.id,
        type: newNode.type,
        position: newNode.position,
        data: {
          label: newNode.name,
          config: newNode.config,
          status: 'idle' as const,
        },
      };

      setNodes((nds) => [...nds, reactFlowNode]);
      // 节点配置随工作流保存，无需单独持久化到 localStorage
    },
    [setNodes]
  );

  // ===========================================================================
  // 合并导入功能
  // ===========================================================================

  /**
   * 将工作流的节点和边合并（追加）到当前画布
   * - 使用 regenerateIdsForMerge 重新生成并入资产的所有 ID（节点、边、容器、工作空间及引用）
   * - 自动计算位置偏移，放在现有节点右侧
   * - 返回新增节点的 ID 列表（供调用方自动选中）
   */
  const handleMergeWorkflow = useCallback(
    (
      incomingWorkflow: Workflow,
      options?: { currentWorkflowId?: string }
    ): { mergedNodeIds: string[]; mergedExecutionContainers: ExecutionContainer[] } => {
      const empty = { mergedNodeIds: [], mergedExecutionContainers: executionContainers };
      if (!incomingWorkflow.nodes || incomingWorkflow.nodes.length === 0) {
        return empty;
      }

      const currentWorkflowId =
        options?.currentWorkflowId ??
        currentWorkflow?.id ??
        workflowManager.getOrGenerateWorkflowId(undefined);

      // 1. 重新生成并入工作流的所有 ID（节点、边、执行容器、工作空间及 config 引用）
      const {
        nodes: regenNodes,
        edges: regenEdges,
        executionContainers: regenContainers,
      } = regenerateIdsForMerge(incomingWorkflow, currentWorkflowId);

      // 2. 计算位置偏移
      const canvasOffset = computePositionOffset(nodes);
      const incomingOrigin = computeIncomingOrigin(regenNodes);

      // 3. 构造新 React Flow 节点（应用偏移）
      const validTypes = new Set<string>([
        NODE_TYPES.OPENCODE_CLI,
        NODE_TYPES.CONDITION,
        NODE_TYPES.LOOP,
        NODE_TYPES.START,
      ]);
      const newNodes: Node<NodeData>[] = regenNodes.map((node) => {
        const safeType = validTypes.has(node.type ?? '') ? node.type : 'opencodeCli';
        const pos =
          node.position &&
          typeof node.position.x === 'number' &&
          typeof node.position.y === 'number'
            ? node.position
            : { x: 0, y: 0 };
        return {
          id: node.id,
          type: safeType,
          position: {
            x: pos.x - incomingOrigin.x + canvasOffset.x,
            y: pos.y - incomingOrigin.y + canvasOffset.y,
          },
          selected: true,
          data: {
            label: typeof node.name === 'string' ? node.name : `Node ${node.id}`,
            config: node.config ?? {},
            status: 'idle' as const,
          },
        };
      });

      // 4. 构造新边（仅保留两端均在新节点内的边，去重 ID）
      const mergedNodeIdSet = new Set(regenNodes.map((n) => n.id));
      const validEdges = regenEdges.filter(
        (e) => mergedNodeIdSet.has(e.source) && mergedNodeIdSet.has(e.target)
      );
      const edgeIdSet = new Set<string>(edges.map((e) => e.id));
      const newEdges: Edge[] = validEdges.map((edge) => {
        const baseEdge = workflowEdgeToReactFlowEdge(edge);
        const handleSuffix = baseEdge.sourceHandle ? `-${baseEdge.sourceHandle}` : '';
        const rawId = `e${edge.source}-${edge.target}${handleSuffix}`;
        const edgeId = deduplicateEdgeId(rawId, edge.source, edge.target, edgeIdSet);
        return { ...baseEdge, id: edgeId };
      });

      // 5. 更新画布并合并执行容器
      const mergedExecutionContainers = [...executionContainers, ...regenContainers];
      setNodes((prev) => [...prev.map((n) => ({ ...n, selected: false })), ...newNodes]);
      setEdges((prev) => [...prev, ...newEdges]);
      if (setExecutionContainers && regenContainers.length > 0) {
        setExecutionContainers((prev) => [...prev, ...regenContainers]);
      }

      return {
        mergedNodeIds: newNodes.map((n) => n.id),
        mergedExecutionContainers,
      };
    },
    [
      nodes,
      edges,
      executionContainers,
      currentWorkflow?.id,
      setNodes,
      setEdges,
      setExecutionContainers,
    ]
  );

  return {
    handleExportWorkflow,
    handleExportNode,
    handleImportWorkflow,
    handleImportNode,
    handleMergeWorkflow,
    getWorkflowSnapshot,
  };
}
