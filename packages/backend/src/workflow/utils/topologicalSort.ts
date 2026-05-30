/**
 * 拓扑排序工具
 */

import type { DependencyGraph, ExecutionPlan } from '@workspace/shared/workflow';

/**
 * 拓扑排序（支持循环和起始节点）
 */
export function topologicalSort(graph: DependencyGraph, startNodeId?: string): ExecutionPlan {
  const inDegree = new Map<string, number>();

  for (const nodeId of graph.keys()) {
    inDegree.set(nodeId, 0);
  }

  for (const [_sourceNodeId, deps] of graph.entries()) {
    for (const dep of deps) {
      if (
        dep.edgeType === 'loop_body' ||
        dep.edgeType === 'conditional' ||
        dep.edgeType === 'loop_exit'
      ) {
        continue;
      }
      const currentInDegree = inDegree.get(dep.target) || 0;
      inDegree.set(dep.target, currentInDegree + 1);
    }
  }

  const specialEdgeTargets = new Set<string>();
  const normalEdgeTargets = new Set<string>();
  for (const [_sourceNodeId, deps] of graph.entries()) {
    for (const dep of deps) {
      if (
        dep.edgeType === 'loop_exit' ||
        dep.edgeType === 'conditional' ||
        dep.edgeType === 'loop_body'
      ) {
        specialEdgeTargets.add(dep.target);
      } else {
        normalEdgeTargets.add(dep.target);
      }
    }
  }

  const specialEdgeOnlyNodes = new Set<string>();
  for (const target of specialEdgeTargets) {
    if (!normalEdgeTargets.has(target)) {
      specialEdgeOnlyNodes.add(target);
    }
  }

  const queue: string[] = [];
  if (startNodeId) {
    queue.push(startNodeId);
    inDegree.set(startNodeId, 0);
  } else {
    for (const [nodeId, degree] of inDegree.entries()) {
      if (degree === 0 && !specialEdgeOnlyNodes.has(nodeId)) {
        queue.push(nodeId);
      }
    }
  }

  const levels: string[][] = [];

  while (queue.length > 0) {
    const currentLevel = [...queue];
    queue.length = 0;
    levels.push(currentLevel);

    for (const nodeId of currentLevel) {
      const children = graph.get(nodeId) || [];
      for (const child of children) {
        if (
          child.edgeType === 'loop_body' ||
          child.edgeType === 'conditional' ||
          child.edgeType === 'loop_exit'
        ) {
          continue;
        }
        if (specialEdgeOnlyNodes.has(child.target)) continue;

        const deg = inDegree.get(child.target);
        if (deg === undefined) continue;
        const degree = deg - 1;
        inDegree.set(child.target, degree);

        if (
          degree === 0 &&
          !queue.includes(child.target) &&
          !specialEdgeOnlyNodes.has(child.target)
        ) {
          queue.push(child.target);
        }
      }
    }
  }

  return { levels };
}
