/**
 * Condition 节点执行器
 */

import { executeNodeChain } from '../utils/chainExecutor.js';

import type { ExecutorContext } from '../types.js';
import type { ConditionNode, NodeExecutionResult, WorkflowEdge } from '@workspace/shared/workflow';

export function findConditionEdge(
  edges: WorkflowEdge[],
  evaluationResult: boolean
): WorkflowEdge | undefined {
  const expected = evaluationResult ? 'true' : 'false';
  const matched = edges.find((e) => e.label?.toLowerCase() === expected);
  if (matched) return matched;
  const conditionalEdges = edges.filter((e) => e.edgeType === 'conditional');
  if (conditionalEdges.length === 1) return conditionalEdges[0];
  return undefined;
}

export async function executeConditionNode(
  node: ConditionNode,
  executorContext: ExecutorContext
): Promise<void> {
  const evaluationResult = executorContext.evaluateCondition(node.config.condition);

  const result: NodeExecutionResult = {
    success: true,
    stdout: `Condition evaluated to: ${evaluationResult}`,
    stderr: '',
    exitCode: 0,
    variables: { conditionResult: evaluationResult },
  };

  executorContext.context.nodeResults.set(node.id, result);
  executorContext.context.variables.set(`${node.id}_result`, evaluationResult);

  const edges = executorContext.workflow.edges.filter((e) => e.source === node.id);
  const targetEdge = findConditionEdge(edges, evaluationResult);

  if (targetEdge) {
    await executeNodeChain(targetEdge.target, executorContext);
  }

  executorContext.onNodeStateUpdate?.(node.id, 'success', result);
}
