/**
 * 边处理器接口和实现
 */

import { findConditionEdge } from '../ConditionNodeExecutor.js';

import type { ExecutorContext } from '../../types.js';
import type { WorkflowNode, ConditionNode, WorkflowEdge } from '@workspace/shared/workflow';

export interface EdgeProcessor {
  processEdges(
    node: WorkflowNode,
    nodeId: string,
    outgoingEdges: WorkflowEdge[],
    loopNodeId: string,
    visited: Set<string>,
    context: ExecutorContext
  ): WorkflowEdge[];
}

export class NormalEdgeProcessor implements EdgeProcessor {
  processEdges(
    _node: WorkflowNode,
    _nodeId: string,
    outgoingEdges: WorkflowEdge[],
    _loopNodeId: string,
    _visited: Set<string>,
    _context: ExecutorContext
  ): WorkflowEdge[] {
    return outgoingEdges;
  }
}

export class ConditionEdgeProcessor implements EdgeProcessor {
  processEdges(
    _node: ConditionNode,
    nodeId: string,
    outgoingEdges: WorkflowEdge[],
    loopNodeId: string,
    visited: Set<string>,
    context: ExecutorContext
  ): WorkflowEdge[] {
    const conditionResult = context.context.variables.get(`${nodeId}_result`);
    const selectedEdge = findConditionEdge(outgoingEdges, Boolean(conditionResult));
    if (!selectedEdge) return [];

    // Include selectedEdge so the selected branch's first node gets added to the queue
    const fromSelected = context.workflow.edges.filter(
      (e) =>
        e.source === selectedEdge.target &&
        e.edgeType !== 'loop_exit' &&
        e.target !== loopNodeId &&
        !visited.has(e.target)
    );
    return [selectedEdge, ...fromSelected];
  }
}
