/**
 * 构建子工作流
 *
 * 从节点列表递归收集相关节点和边，构建可独立执行的子工作流。
 * 纯函数，无副作用，便于测试和复用。
 */

import { workflowManager } from '../../utils/workflowManager';
import { serializeNode, serializeEdge } from '../../utils/workflowSerializers';

import type { Workflow, WorkflowNode, NodeData, EdgeData } from '../../types/workflow';
import type { Node, Edge } from '@xyflow/react';

export interface BuildSubWorkflowParams {
  nodes: Node<NodeData>[];
  edges: Edge[];
  nodeIds: string[];
  options?: { includeExitNodes?: boolean; includeDownstream?: boolean };
  /** 执行容器列表，子工作流继承 */
  executionContainers?: Array<{
    id: string;
    name: string;
    executorImageId?: string | null;
    workspaces: Array<{ id: string; name?: string }>;
  }>;
}

/**
 * 从指定节点构建子工作流
 */
export function buildSubWorkflow(params: BuildSubWorkflowParams): Workflow {
  const { nodes, edges, nodeIds, options = {}, executionContainers } = params;
  const { includeExitNodes = true, includeDownstream = true } = options;

  const includedNodeIds = new Set<string>();
  const includedEdges: Edge[] = [];
  const loopNodeIds = new Set<string>();

  for (const nodeId of nodeIds) {
    const node = nodes.find((n) => n.id === nodeId);
    if (node?.type === 'loop') loopNodeIds.add(nodeId);
  }

  const collectNodesAndEdges = (
    nodeId: string,
    skipExitNodes = false,
    isInLoopBody = false,
    followNormalEdges = true
  ): void => {
    if (includedNodeIds.has(nodeId)) return;

    const node = nodes.find((n) => n.id === nodeId);
    if (!node) return;

    includedNodeIds.add(nodeId);

    if (node.type === 'loop') {
      const loopBodyEdges = edges.filter(
        (e) => e.source === nodeId && (e.data as EdgeData | undefined)?.edgeType === 'loop_body'
      );
      for (const edge of loopBodyEdges) {
        includedEdges.push(edge);
        collectNodesAndEdges(edge.target, false, true, true);
      }

      if (!skipExitNodes) {
        const loopExitEdges = edges.filter(
          (e) => e.source === nodeId && (e.data as EdgeData | undefined)?.edgeType === 'loop_exit'
        );
        for (const edge of loopExitEdges) {
          includedEdges.push(edge);
          collectNodesAndEdges(edge.target, false, false, followNormalEdges);
        }
      }
    }

    if (node.type === 'condition') {
      const conditionalEdges = edges.filter(
        (e) => e.source === nodeId && (e.data as EdgeData | undefined)?.edgeType === 'conditional'
      );
      for (const edge of conditionalEdges) {
        includedEdges.push(edge);
        collectNodesAndEdges(edge.target, skipExitNodes, isInLoopBody, followNormalEdges);
      }
    }

    const edgeData = (e: Edge) => e.data as EdgeData | undefined;
    const normalEdges = edges.filter(
      (e) =>
        e.source === nodeId &&
        (!edgeData(e)?.edgeType || edgeData(e)?.edgeType === 'normal') &&
        edgeData(e)?.edgeType !== 'loop_exit'
    );

    if (followNormalEdges) {
      for (const edge of normalEdges) {
        if (isInLoopBody) {
          if (loopNodeIds.has(edge.target)) {
            includedEdges.push(edge);
          } else {
            const targetNode = nodes.find((n) => n.id === edge.target);
            if (targetNode) {
              includedEdges.push(edge);
              collectNodesAndEdges(edge.target, skipExitNodes, isInLoopBody, followNormalEdges);
            }
          }
        } else {
          includedEdges.push(edge);
          collectNodesAndEdges(edge.target, skipExitNodes, isInLoopBody, followNormalEdges);
        }
      }
    }
  };

  for (const nodeId of nodeIds) {
    const node = nodes.find((n) => n.id === nodeId);
    const shouldSkipExitNodes = !includeExitNodes && node?.type === 'loop';
    collectNodesAndEdges(nodeId, shouldSkipExitNodes, false, includeDownstream);
  }

  const subWorkflowNodes = Array.from(includedNodeIds)
    .map((nodeId) => {
      const node = nodes.find((n) => n.id === nodeId);
      return node ? serializeNode(node) : null;
    })
    .filter((n): n is WorkflowNode => n !== null);

  const subWorkflowEdges = edges
    .filter((edge) => includedNodeIds.has(edge.source) && includedNodeIds.has(edge.target))
    .map(serializeEdge);

  return {
    id: workflowManager.generateId('sub-workflow'),
    name: `Sub-workflow: ${subWorkflowNodes.map((n) => n.name).join(', ')}`,
    description: 'Sub-workflow built from selected nodes',
    executionContainers:
      executionContainers && executionContainers.length > 0 ? executionContainers : undefined,
    nodes: subWorkflowNodes,
    edges: subWorkflowEdges,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}
