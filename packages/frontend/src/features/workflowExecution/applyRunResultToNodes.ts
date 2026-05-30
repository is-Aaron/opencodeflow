/**
 * 将后端执行结果应用到节点状态
 *
 * 根据 executedNodes、skippedNodes 和 context 更新 React Flow 节点数据。
 */

import type { Dispatch, SetStateAction } from 'react';

import { getLoopConfig } from '../../types/workflow';

import type { WorkflowRunResult } from './types';
import type { NodeData, NodeExecutionResult, NodeStatus } from '../../types/workflow';
import type { Node } from '@xyflow/react';

export type SetNodesType = Dispatch<SetStateAction<Node<NodeData>[]>>;

/** 应用结果的函数签名 */
export type ApplyRunResultFn = (runResult: WorkflowRunResult, nodeIdFilter?: Set<string>) => void;

/**
 * 创建将执行结果应用到节点的更新函数
 */
export function createApplyRunResultToNodes(setNodes: SetNodesType): ApplyRunResultFn {
  return function applyRunResultToNodes(
    runResult: WorkflowRunResult,
    nodeIdFilter?: Set<string>
  ): void {
    const { executedNodes, skippedNodes, context } = runResult;
    const executedSet = new Set(executedNodes);
    const skippedSet = new Set(skippedNodes);
    const nodeResults = context.nodeResults;
    const loopStates = context.loopStates;

    setNodes((nds) =>
      nds.map((n) => {
        if (nodeIdFilter && !nodeIdFilter.has(n.id)) return n;

        if (executedSet.has(n.id)) {
          const result = nodeResults[n.id];
          if (result) {
            const loopState = loopStates[n.id];
            const nodeResult = result as NodeExecutionResult;
            return {
              ...n,
              data: {
                ...n.data,
                status: (nodeResult.success ? 'success' : 'error') as NodeStatus,
                result: nodeResult,
                ...(n.type === 'loop' && loopState
                  ? {
                      currentIteration: loopState.currentIteration,
                      maxIterations: getLoopConfig(n)?.maxIterations,
                    }
                  : {}),
              },
            };
          }
        }

        if (skippedSet.has(n.id)) {
          return { ...n, data: { ...n.data, status: 'skipped' as NodeStatus } };
        }

        return n;
      })
    );
  };
}
