/**
 * 循环体执行器
 */

import { isConditionNode } from '@workspace/shared/workflow';

import { findConditionEdge } from '../ConditionNodeExecutor.js';

import { NormalEdgeProcessor, ConditionEdgeProcessor } from './EdgeProcessor.js';

import type { EdgeProcessor } from './EdgeProcessor.js';
import type { ExecutorContext } from '../../types.js';
import type { WorkflowNode, NodeExecutionResult, WorkflowEdge } from '@workspace/shared/workflow';

export interface LoopBodyExecutionResult {
  result: NodeExecutionResult;
  nodeIds: Set<string>;
}

export class LoopBodyExecutor {
  private edgeProcessors: Map<string, EdgeProcessor> = new Map();

  constructor() {
    this.edgeProcessors.set('condition', new ConditionEdgeProcessor());
  }

  async execute(
    loopNodeId: string,
    entryNodes: string[],
    context: ExecutorContext
  ): Promise<LoopBodyExecutionResult> {
    const executedNodes = new Set<string>();
    const results: NodeExecutionResult[] = [];
    const queue: string[] = [...entryNodes];
    const visited = new Set<string>();

    while (queue.length > 0) {
      const nodeId = queue.shift();
      if (!nodeId || visited.has(nodeId) || nodeId === loopNodeId) continue;

      visited.add(nodeId);
      const node = context.getNode(nodeId);
      if (!node) continue;

      try {
        await context.executeNode(nodeId);
        executedNodes.add(nodeId);

        const nodeResult = context.context.nodeResults.get(nodeId);
        if (nodeResult) {
          results.push(nodeResult);
        } else {
          results.push({
            success: true,
            stdout: `Node ${nodeId} executed but no result available`,
            stderr: '',
            exitCode: 0,
          });
        }

        const originalOutgoingEdges = this.getOutgoingEdges(nodeId, loopNodeId, visited, context);
        this.handleSpecialNodes(
          node,
          nodeId,
          originalOutgoingEdges,
          visited,
          executedNodes,
          results,
          context
        );
        const outgoingEdges = this.processEdges(
          node,
          nodeId,
          originalOutgoingEdges,
          loopNodeId,
          visited,
          context
        );

        for (const edge of outgoingEdges) {
          if (!queue.includes(edge.target)) queue.push(edge.target);
        }
      } catch (error: unknown) {
        this.handleError(nodeId, error, executedNodes, results, context);
      }
    }

    return {
      result: this.buildResult(results, executedNodes.size),
      nodeIds: executedNodes,
    };
  }

  private getOutgoingEdges(
    nodeId: string,
    loopNodeId: string,
    visited: Set<string>,
    context: ExecutorContext
  ): WorkflowEdge[] {
    return context.workflow.edges.filter(
      (e) =>
        e.source === nodeId &&
        e.edgeType !== 'loop_exit' &&
        e.target !== loopNodeId &&
        !visited.has(e.target)
    );
  }

  private processEdges(
    node: WorkflowNode,
    nodeId: string,
    outgoingEdges: WorkflowEdge[],
    loopNodeId: string,
    visited: Set<string>,
    context: ExecutorContext
  ): WorkflowEdge[] {
    const processor = this.edgeProcessors.get(node.type) || new NormalEdgeProcessor();
    return processor.processEdges(node, nodeId, outgoingEdges, loopNodeId, visited, context);
  }

  /**
   * For condition nodes: mark the targets of branches we're NOT taking as visited,
   * so they are skipped. We must NOT mark the selected branch target - that node
   * must be executed via the queue.
   */
  private handleSpecialNodes(
    node: WorkflowNode,
    nodeId: string,
    originalOutgoingEdges: WorkflowEdge[],
    visited: Set<string>,
    executedNodes: Set<string>,
    results: NodeExecutionResult[],
    context: ExecutorContext
  ): void {
    if (isConditionNode(node)) {
      const conditionResult = context.context.variables.get(`${nodeId}_result`);
      const selectedEdge = findConditionEdge(originalOutgoingEdges, Boolean(conditionResult));
      if (selectedEdge) {
        const selectedTarget = selectedEdge.target;
        for (const edge of originalOutgoingEdges) {
          if (edge.edgeType === 'conditional' && edge.target !== selectedTarget) {
            this.markNodeAsVisited(edge.target, visited, executedNodes, results, context);
          }
        }
      }
    }
  }

  private markNodeAsVisited(
    nodeId: string,
    visited: Set<string>,
    executedNodes: Set<string>,
    results: NodeExecutionResult[],
    context: ExecutorContext
  ): void {
    if (!visited.has(nodeId)) {
      visited.add(nodeId);
      executedNodes.add(nodeId);
      const result = context.context.nodeResults.get(nodeId);
      if (result) {
        results.push(result);
      } else {
        results.push({
          success: true,
          stdout: `Node ${nodeId} visited but no result available`,
          stderr: '',
          exitCode: 0,
        });
      }
    }
  }

  private handleError(
    nodeId: string,
    error: unknown,
    executedNodes: Set<string>,
    results: NodeExecutionResult[],
    context: ExecutorContext
  ): void {
    const errorResult: NodeExecutionResult = {
      success: false,
      stdout: '',
      stderr: error instanceof Error ? error.message : String(error),
      exitCode: 1,
    };
    context.context.nodeResults.set(nodeId, errorResult);
    executedNodes.add(nodeId);
    results.push(errorResult);
  }

  private buildResult(results: NodeExecutionResult[], executedCount: number): NodeExecutionResult {
    const success = results.length === 0 ? true : results.every((r) => r.success);
    const lastResult = results[results.length - 1] || {
      success: true,
      stdout: 'No nodes executed in loop body',
      stderr: '',
      exitCode: 0,
    };
    return {
      ...lastResult,
      success,
      stdout:
        results.length === 0
          ? 'Loop body iteration completed. No nodes executed.'
          : `Loop body iteration completed. Executed ${executedCount} nodes. ` +
            `Successful: ${results.filter((r) => r.success).length}, ` +
            `Failed: ${results.filter((r) => !r.success).length}`,
      iterationResults: results,
    };
  }
}
