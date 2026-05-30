/**
 * Workflow Serialization Utilities
 *
 * Shared functions for converting between React Flow nodes/edges
 * and domain Workflow types. Centralizes this logic to prevent
 * DRY violations and data loss across export, save, and store operations.
 */

import { generateId } from '@workspace/shared';
import { NodeTypeSchema } from '@workspace/shared/workflow';

import { getOpenCodeCliConfig } from '../types/workflow';

import type {
  Workflow,
  WorkflowNode,
  WorkflowEdge,
  NodeType,
  NodeData,
  EdgeData,
} from '../types/workflow';
import type { Node, Edge } from '@xyflow/react';

/**
 * Valid node type values for fast runtime lookup (avoids Zod parse overhead in hot paths).
 */
const VALID_NODE_TYPES: ReadonlySet<string> = new Set(NodeTypeSchema.options);

/**
 * Convert a React Flow node to a domain WorkflowNode.
 * Validates that `node.type` is a known NodeType at runtime.
 *
 * @throws {Error} if node.type is not a valid NodeType
 */
export function serializeNode(node: Node<NodeData>): WorkflowNode {
  const nodeType = node.type;
  if (!nodeType || !VALID_NODE_TYPES.has(nodeType)) {
    throw new Error(
      `Invalid node type: "${nodeType ?? 'undefined'}". ` +
        `Expected one of: ${[...VALID_NODE_TYPES].join(', ')}`
    );
  }
  const config = node.data.config;
  let normalizedConfig = config;
  if (nodeType === 'opencodeCli') {
    const cliConfig = getOpenCodeCliConfig(node);
    if (cliConfig) {
      const wd =
        typeof cliConfig.workingDirectory === 'string'
          ? cliConfig.workingDirectory.trim().replace(/\/+/g, '/') || undefined
          : cliConfig.workingDirectory;
      normalizedConfig = { ...cliConfig, workingDirectory: wd };
      // 剔除已废弃字段，保持导出 JSON 干净
      if ('includeGitChanges' in normalizedConfig) {
        delete (normalizedConfig as Record<string, unknown>).includeGitChanges;
      }
    }
  }
  return {
    id: node.id,
    name: node.data.label,
    type: nodeType as NodeType,
    config: normalizedConfig,
    position: node.position,
  } as WorkflowNode;
}

/**
 * Convert a React Flow edge to a domain WorkflowEdge.
 * Preserves all data fields including condition and priority.
 */
export function serializeEdge(edge: Edge): WorkflowEdge {
  const edgeData = edge.data as EdgeData | undefined;
  return {
    id: edge.id,
    source: edge.source,
    target: edge.target,
    type: edge.type,
    edgeType: edgeData?.edgeType || 'normal',
    label: typeof edge.label === 'string' ? edge.label : undefined,
    condition: edgeData?.condition,
    priority: edgeData?.priority,
  };
}

/**
 * Derive sourceHandle from WorkflowEdge for React Flow (condition/loop nodes).
 * Returns undefined for normal edges.
 */
function deriveSourceHandle(edge: WorkflowEdge): string | undefined {
  if (edge.edgeType === 'loop_body') return 'loop_body';
  if (edge.edgeType === 'loop_exit') return 'loop_exit';
  if (edge.edgeType === 'conditional') return edge.label === 'false' ? 'false' : 'true';
  return undefined;
}

/**
 * Convert a WorkflowEdge to a React Flow Edge.
 * Handles sourceHandle derivation for condition/loop nodes.
 */
export function workflowEdgeToReactFlowEdge(edge: WorkflowEdge): Edge {
  return {
    id: edge.id,
    source: edge.source,
    target: edge.target,
    sourceHandle: deriveSourceHandle(edge),
    type: edge.type || 'default',
    label: edge.label,
    animated: edge.edgeType === 'loop_body',
    style: {
      strokeDasharray: edge.edgeType === 'conditional' ? '5 5' : undefined,
      stroke:
        edge.edgeType === 'loop_body'
          ? '#ff9800'
          : edge.edgeType === 'loop_exit'
            ? '#2196f3'
            : undefined,
    },
    data: {
      edgeType: edge.edgeType || 'normal',
      condition: edge.condition,
      priority: edge.priority,
    },
  };
}

/**
 * Generate a unique edge ID, deduplicating against an existing set.
 * Adds the resulting ID to the set for subsequent calls.
 */
export function deduplicateEdgeId(
  edgeId: string,
  _source: string,
  _target: string,
  edgeIdSet: Set<string>
): string {
  let id = edgeId;
  if (edgeIdSet.has(id)) {
    id = generateId('edge');
  }
  edgeIdSet.add(id);
  return id;
}

/**
 * 将持久化工作流转为只读画布用的 React Flow 节点与边（与导入画布逻辑一致）。
 */
export function workflowToReactFlowNodesAndEdges(workflow: Workflow): {
  nodes: Node<NodeData>[];
  edges: Edge[];
} {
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

  const nodeIds = new Set(reactFlowNodes.map((n) => n.id));
  const edgeIdSet = new Set<string>();
  const validEdges: Edge[] = [];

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

  return { nodes: reactFlowNodes, edges: validEdges };
}
