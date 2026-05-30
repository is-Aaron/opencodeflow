/**
 * Chain execution utility
 */

import type { ExecutorContext } from '../types.js';

export async function executeNodeChain(
  nodeId: string,
  executorContext: ExecutorContext,
  visited: Set<string> = new Set()
): Promise<void> {
  if (executorContext.aborted) return;
  if (visited.has(nodeId)) return;
  visited.add(nodeId);

  await executorContext.executeNode(nodeId);
  if (executorContext.aborted) return;

  const normalOutgoingEdges = executorContext.workflow.edges.filter(
    (e) => e.source === nodeId && (!e.edgeType || e.edgeType === 'normal')
  );

  for (const edge of normalOutgoingEdges) {
    if (executorContext.aborted) return;
    await executeNodeChain(edge.target, executorContext, visited);
  }
}
