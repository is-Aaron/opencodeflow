/**
 * OpenCode CLI 节点执行器
 */

import {
  isOpenCodeCliNode,
  isConditionNode,
  isLoopNode,
  type OpenCodeCliNode,
  type NodeExecutionResult,
} from '@workspace/shared/workflow';

import { findConditionEdge } from './ConditionNodeExecutor.js';

import type { ExecutorContext } from '../types.js';

/**
 * 从上游节点递归查找 sessionId（支持 Condition/Loop 控制节点）
 */
function getSessionFromUpstream(
  nodeId: string,
  executorContext: ExecutorContext,
  visited: Set<string> = new Set()
): string | undefined {
  if (visited.has(nodeId)) return undefined;
  visited.add(nodeId);

  const { workflow, context, getNode } = executorContext;
  const node = getNode(nodeId);
  if (!node) return undefined;

  if (isOpenCodeCliNode(node)) {
    return context.sessions.get(nodeId) ?? context.nodeResults.get(nodeId)?.sessionId;
  }

  if (isLoopNode(node)) {
    const loopState = context.loopStates.get(nodeId);
    const results = loopState?.results ?? [];
    for (let i = results.length - 1; i >= 0; i--) {
      const sessionId = results[i]?.sessionId;
      if (sessionId) return sessionId;
    }
    return undefined;
  }

  if (isConditionNode(node)) {
    const conditionResult = context.variables.get(`${nodeId}_result`);
    const edges = (workflow.edges ?? []).filter(
      (e) => e.source === nodeId && e.edgeType === 'conditional'
    );
    const selectedEdge = findConditionEdge(edges, Boolean(conditionResult));
    if (selectedEdge) {
      const session = getSessionFromUpstream(selectedEdge.target, executorContext, visited);
      if (session) return session;
    }
  }

  return undefined;
}

/**
 * 解析 inheritSessionId：从所有上游节点获取 sessionId
 * 支持 OpenCodeCli、Loop、Condition 作为上游，多条入边时依次尝试
 */
function resolveInheritedSessionId(
  node: OpenCodeCliNode,
  executorContext: ExecutorContext
): string | undefined {
  if (!node.config.inheritSessionId) return undefined;

  const { workflow } = executorContext;
  const upstreamEdges = (workflow.edges ?? []).filter((e) => e.target === node.id);
  if (upstreamEdges.length === 0) return undefined;

  for (const edge of upstreamEdges) {
    const session = getSessionFromUpstream(edge.source, executorContext);
    if (session) return session;
  }

  return undefined;
}

/**
 * 从上游节点递归查找 executorImageId
 */
function getInheritedExecutorImageId(
  nodeId: string,
  executorContext: ExecutorContext,
  visited: Set<string> = new Set()
): string | undefined {
  if (visited.has(nodeId)) return undefined;
  visited.add(nodeId);

  const { workflow, getNode } = executorContext;

  const upstreamEdges = (workflow.edges ?? []).filter((e) => e.target === nodeId);
  for (const edge of upstreamEdges) {
    const sourceNode = getNode(edge.source);
    if (!sourceNode) continue;

    if (isOpenCodeCliNode(sourceNode) && sourceNode.config.executorImageId) {
      return sourceNode.config.executorImageId;
    }

    const inherited = getInheritedExecutorImageId(edge.source, executorContext, visited);
    if (inherited) return inherited;
  }

  return undefined;
}

/**
 * 执行 CLI 节点（底层 OpenCode）
 * 委托给 NodeExecutor 的实际实现（后端使用 DockerNodeExecutor）
 */
export async function executeOpenCodeCliNode(
  node: OpenCodeCliNode,
  executorContext: ExecutorContext
): Promise<void> {
  const startTime = Date.now();

  let nodeToExecute = node;
  const inheritedSessionId = resolveInheritedSessionId(node, executorContext);

  const effectiveImageId =
    node.config.executorImageId ?? getInheritedExecutorImageId(node.id, executorContext);

  nodeToExecute = {
    ...node,
    config: {
      ...node.config,
      ...(inheritedSessionId ? { sessionId: inheritedSessionId } : {}),
      executorImageId: effectiveImageId,
    },
  };

  try {
    const result = await executorContext.nodeExecutor.executeOpenCodeCliNode(
      nodeToExecute,
      executorContext.context
    );
    result.duration = Date.now() - startTime;

    executorContext.context.nodeResults.set(node.id, result);

    if (result.sessionId) {
      executorContext.context.sessions.set(node.id, result.sessionId);
    }

    if (result.variables) {
      for (const [key, value] of Object.entries(result.variables)) {
        executorContext.context.variables.set(key, value);
      }
    }

    executorContext.onNodeStateUpdate?.(node.id, result.success ? 'success' : 'error', result);
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    const errorResult: NodeExecutionResult = {
      success: false,
      stdout: '',
      stderr: errorMessage,
      exitCode: 1,
      duration: Date.now() - startTime,
    };
    executorContext.context.nodeResults.set(node.id, errorResult);
    executorContext.onNodeStateUpdate?.(node.id, 'error', errorResult);
    throw error;
  }
}
