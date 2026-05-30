/**
 * 依赖图构建工具
 */

import type { Workflow, DependencyGraph } from '@workspace/shared/workflow';

/**
 * 构建依赖图
 */
export function buildDependencyGraph(workflow: Workflow): DependencyGraph {
  const graph: DependencyGraph = new Map();

  for (const node of workflow.nodes) {
    graph.set(node.id, []);
  }

  for (const edge of workflow.edges) {
    const deps = graph.get(edge.source) || [];
    deps.push({
      target: edge.target,
      edgeType: edge.edgeType || 'normal',
      condition: edge.condition,
    });
    graph.set(edge.source, deps);
  }

  return graph;
}
