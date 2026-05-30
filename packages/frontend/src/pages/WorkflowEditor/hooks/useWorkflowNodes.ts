/**
 * 工作流节点管理 Hook
 * 处理节点的添加、删除、更新等操作
 */

import { useCallback, type Dispatch, type SetStateAction } from 'react';

import { addEdge, getOutgoers } from '@xyflow/react';

import { workflowManager } from '../../../utils/workflowManager';

import type {
  NodeData,
  WorkflowNode,
  NodeType,
  OpenCodeCliNode,
  ConditionNode,
  LoopNode,
  StartNode,
} from '../../../types/workflow';
import type { Node, Edge, Connection } from '@xyflow/react';

interface UseWorkflowNodesProps {
  nodes: Node<NodeData>[];
  edges: Edge[];
  setNodes: Dispatch<SetStateAction<Node<NodeData>[]>>;
  setEdges: Dispatch<SetStateAction<Edge[]>>;
  /** 获取新节点放置位置，返回画布视口中央的 flow 坐标；未提供或返回 null 时使用随机位置 */
  getPositionForNewNode?: () => { x: number; y: number } | null;
}

interface UseWorkflowNodesReturn {
  handleAddNode: (nodeType: NodeType) => WorkflowNode | undefined;
  handleSaveNode: (node: WorkflowNode) => void;
  updateNodeLabel: (nodeId: string, newLabel: string) => void;
  onConnect: (params: Connection) => void;
  getDownstreamNodes: (startNodeId: string) => Node<NodeData>[];
}

export function useWorkflowNodes({
  nodes,
  edges,
  setNodes,
  setEdges,
  getPositionForNewNode,
}: UseWorkflowNodesProps): UseWorkflowNodesReturn {
  /**
   * 添加指定类型的节点
   * 优先使用视口中央位置，确保新节点出现在用户视野内
   */
  const handleAddNode = useCallback(
    (nodeType: NodeType): WorkflowNode | undefined => {
      const basePosition = getPositionForNewNode?.() ?? {
        x: Math.random() * 400 + 100,
        y: Math.random() * 300 + 100,
      };

      let newNode: WorkflowNode;

      switch (nodeType) {
        case 'opencodeCli':
          newNode = {
            id: workflowManager.generateId('opencodeCli'),
            name: 'New OpenCode CLI node',
            type: 'opencodeCli',
            config: {
              prompt: '',
            },
            position: basePosition,
          } as OpenCodeCliNode;
          break;

        case 'condition':
          newNode = {
            id: workflowManager.generateId('condition'),
            name: 'New condition node',
            type: 'condition',
            config: {
              condition: {
                mode: 'simple',
                simple: {
                  field: 'exitCode',
                  operator: '==',
                  value: 0,
                },
              },
            },
            position: basePosition,
          } as ConditionNode;
          break;

        case 'loop':
          newNode = {
            id: workflowManager.generateId('loop'),
            name: 'New loop node',
            type: 'loop',
            config: {
              loopType: 'fixed',
              maxIterations: 3,
            },
            position: basePosition,
          } as LoopNode;
          break;

        case 'start':
          newNode = {
            id: workflowManager.generateId('start'),
            name: 'Start',
            type: 'start',
            config: {},
            position: basePosition,
          } as StartNode;
          break;

        default:
          return undefined;
      }

      return newNode;
    },
    [getPositionForNewNode]
  );

  /**
   * 保存节点配置到画布状态（工作流保存到 API）
   */
  const handleSaveNode = useCallback(
    (node: WorkflowNode) => {
      const reactFlowNode: Node<NodeData> = {
        id: node.id,
        type: node.type === 'opencodeCli' ? 'opencodeCli' : node.type,
        position: node.position,
        data: {
          label: node.name,
          config: node.config,
          status: 'idle',
        },
      };

      setNodes((nds) => {
        const existingIndex = nds.findIndex((n) => n.id === node.id);
        if (existingIndex >= 0) {
          const updated = [...nds];
          updated[existingIndex] = reactFlowNode;
          return updated;
        } else {
          return [...nds, reactFlowNode];
        }
      });
    },
    [setNodes]
  );

  /**
   * 更新节点标签（画布上直接编辑，无需打开配置面板）
   */
  const updateNodeLabel = useCallback(
    (nodeId: string, newLabel: string) => {
      const trimmed = newLabel.trim();
      if (!trimmed) return;
      setNodes((nds) =>
        nds.map((n) => (n.id === nodeId ? { ...n, data: { ...n.data, label: trimmed } } : n))
      );
    },
    [setNodes]
  );

  /**
   * 处理节点连接
   */
  const onConnect = useCallback(
    (params: Connection) => {
      const sourceNode = nodes.find((n) => n.id === params.source);

      let edgeType: 'normal' | 'conditional' | 'loop_body' | 'loop_exit' = 'normal';
      let label: string | undefined;

      if (sourceNode?.type === 'condition') {
        edgeType = 'conditional';
        label = params.sourceHandle || 'true';
      } else if (sourceNode?.type === 'loop') {
        edgeType = params.sourceHandle === 'loop_body' ? 'loop_body' : 'loop_exit';
      }

      // Include sourceHandle in the ID to avoid collisions when multiple edges
      // connect the same source-target pair (e.g. condition true/false to same node).
      const handleSuffix = params.sourceHandle ? `-${params.sourceHandle}` : '';
      const newEdge: Edge = {
        ...params,
        id: `e${params.source}-${params.target}${handleSuffix}`,
        type: 'default',
        label,
        animated: edgeType === 'loop_body',
        style: {
          strokeDasharray: edgeType === 'conditional' ? '5 5' : undefined,
          stroke:
            edgeType === 'loop_body' ? '#ff9800' : edgeType === 'loop_exit' ? '#2196f3' : undefined,
        },
        data: {
          edgeType,
        },
      };

      setEdges((eds) => addEdge(newEdge, eds));
    },
    [setEdges, nodes]
  );

  /**
   * 获取指定节点的所有下游节点（基于 React Flow getOutgoers）
   */
  const getDownstreamNodes = useCallback(
    (startNodeId: string): Node<NodeData>[] => {
      const startNode = nodes.find((n) => n.id === startNodeId);
      if (!startNode) return [];

      const visited = new Set<string>();
      const result: Node<NodeData>[] = [];

      const dfs = (node: Node<NodeData>) => {
        if (visited.has(node.id)) return;
        visited.add(node.id);
        result.push(node);
        getOutgoers(node, nodes, edges).forEach(dfs);
      };

      dfs(startNode);
      return result;
    },
    [nodes, edges]
  );

  return {
    handleAddNode,
    handleSaveNode,
    updateNodeLabel,
    onConnect,
    getDownstreamNodes,
  };
}

/**
 * 从节点配置构建 WorkflowNode 对象
 */
export function buildWorkflowNodeFromReactFlow(
  nodeConfig: Node<NodeData>,
  nodeType: NodeType
): WorkflowNode {
  switch (nodeType) {
    case 'opencodeCli':
      return {
        id: nodeConfig.id,
        name: nodeConfig.data.label,
        type: 'opencodeCli',
        config: nodeConfig.data.config,
        position: nodeConfig.position,
      } as OpenCodeCliNode;

    case 'condition':
      return {
        id: nodeConfig.id,
        name: nodeConfig.data.label,
        type: 'condition',
        config: nodeConfig.data.config,
        position: nodeConfig.position,
      } as ConditionNode;

    case 'loop':
      return {
        id: nodeConfig.id,
        name: nodeConfig.data.label,
        type: 'loop',
        config: nodeConfig.data.config,
        position: nodeConfig.position,
      } as LoopNode;

    case 'start':
      return {
        id: nodeConfig.id,
        name: nodeConfig.data.label,
        type: 'start',
        config: nodeConfig.data.config,
        position: nodeConfig.position,
      } as StartNode;

    default:
      return {
        id: nodeConfig.id,
        name: nodeConfig.data.label,
        type: 'opencodeCli',
        config: nodeConfig.data.config,
        position: nodeConfig.position,
      } as OpenCodeCliNode;
  }
}

export { getErrorMessage } from '../../../utils/errors';
