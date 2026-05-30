/**
 * Loop 节点执行器
 */

import { executeNodeChain } from '../utils/chainExecutor.js';

import { LoopBodyExecutor } from './loop/LoopBodyExecutor.js';
import { LoopStateManager } from './loop/LoopStateManager.js';
import { createLoopStrategy } from './loop/LoopStrategy.js';

import type { ExecutorContext } from '../types.js';
import type { LoopNode, NodeExecutionResult, LoopState } from '@workspace/shared/workflow';

export async function executeLoopNode(
  node: LoopNode,
  executorContext: ExecutorContext
): Promise<void> {
  const stateManager = new LoopStateManager();
  const bodyExecutor = new LoopBodyExecutor();

  const state: LoopState = {
    nodeId: node.id,
    currentIteration: 0,
    maxIterations: node.config.maxIterations,
    shouldContinue: true,
    results: [],
    startTime: Date.now(),
  };

  const safetyLimit = node.config.maxSafetyIterations || 1000;

  if (node.config.loopType === 'fixed') {
    if (!node.config.maxIterations || node.config.maxIterations <= 0) {
      throw new Error(
        `Loop node ${node.id}: Fixed loop requires maxIterations > 0. Current value: ${node.config.maxIterations}`
      );
    }
  } else if (node.config.loopType === 'condition') {
    if (!node.config.continueCondition) {
      throw new Error(`Loop node ${node.id}: Condition loop requires continueCondition to be set.`);
    }
  }

  const loopBodyEdges = executorContext.workflow.edges.filter(
    (e) => e.source === node.id && e.edgeType === 'loop_body'
  );

  if (loopBodyEdges.length === 0) {
    throw new Error(
      `Loop node ${node.id} has no loop_body edges. Please connect the loop body from the right handle.`
    );
  }

  const loopBodyEntryNodes = loopBodyEdges.map((e) => e.target);

  stateManager.saveVariables(executorContext.context, node.config.iteratorVar);

  let loopBodyNodes: Set<string> | null = null;

  executorContext.onNodeStateUpdate?.(node.id, 'running');

  while (state.shouldContinue && !executorContext.aborted) {
    state.currentIteration++;

    const iterationProgressResult: NodeExecutionResult = {
      success: true,
      stdout: `Iteration ${state.currentIteration}/${node.config.maxIterations || '∞'}`,
      stderr: '',
      exitCode: 0,
      iterationResults: state.results,
      variables: {
        currentIteration: state.currentIteration,
        maxIterations: node.config.maxIterations,
      },
    };
    executorContext.onNodeStateUpdate?.(node.id, 'running', iterationProgressResult);

    if (loopBodyNodes) {
      stateManager.cleanLoopBodyNodes(executorContext.context, loopBodyNodes);
    }

    stateManager.setIterationVariables(
      executorContext.context,
      state.currentIteration,
      node.config.iteratorVar
    );

    try {
      const { result: iterationResult, nodeIds } = await bodyExecutor.execute(
        node.id,
        loopBodyEntryNodes,
        executorContext
      );

      if (!loopBodyNodes) loopBodyNodes = nodeIds;

      state.results.push(iterationResult);

      const completedIterationResult: NodeExecutionResult = {
        success: true,
        stdout: `Iteration ${state.currentIteration}/${node.config.maxIterations || '∞'} completed`,
        stderr: '',
        exitCode: 0,
        iterationResults: state.results,
        variables: {
          currentIteration: state.currentIteration,
          maxIterations: node.config.maxIterations,
        },
      };
      executorContext.onNodeStateUpdate?.(node.id, 'running', completedIterationResult);
    } catch (error: unknown) {
      state.results.push({
        success: false,
        stdout: '',
        stderr: error instanceof Error ? error.message : String(error),
        exitCode: 1,
      });
    }

    executorContext.context.loopStates.set(node.id, state);

    if (node.config.loopType === 'fixed') {
      const max = node.config.maxIterations ?? 0;
      state.shouldContinue = state.currentIteration < max;
    } else if (node.config.loopType === 'condition') {
      const cond = node.config.continueCondition;
      if (!cond) {
        state.shouldContinue = false;
      } else {
        try {
          const strategy = createLoopStrategy(node.config.loopType, cond);
          state.shouldContinue = strategy.shouldContinue(state, executorContext);
        } catch {
          state.shouldContinue = false;
        }
      }
    }

    if (state.currentIteration >= safetyLimit) {
      throw new Error(`Loop exceeded maximum iterations (${safetyLimit}) at node ${node.id}`);
    }
  }

  stateManager.restoreVariables(executorContext.context, node.config.iteratorVar);
  executorContext.context.loopStates.set(node.id, state);

  const allIterationsFailed = state.results.length > 0 && state.results.every((r) => !r.success);
  const successfulCount = state.results.filter((r) => r.success).length;
  const failedCount = state.results.filter((r) => !r.success).length;

  const result: NodeExecutionResult = {
    success: !allIterationsFailed,
    stdout: `Loop completed ${state.currentIteration} iterations. Successful: ${successfulCount}, Failed: ${failedCount}`,
    stderr: allIterationsFailed
      ? `All ${state.currentIteration} iterations failed. Check iteration results for details.`
      : '',
    exitCode: allIterationsFailed ? 1 : 0,
    iterationResults: state.results,
  };

  executorContext.context.nodeResults.set(node.id, result);
  executorContext.onNodeStateUpdate?.(node.id, allIterationsFailed ? 'error' : 'success', result);

  const exitEdges = executorContext.workflow.edges.filter(
    (e) => e.source === node.id && e.edgeType === 'loop_exit'
  );
  for (const edge of exitEdges) {
    await executeNodeChain(edge.target, executorContext);
  }
}
