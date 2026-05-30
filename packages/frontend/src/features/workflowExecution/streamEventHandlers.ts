/**
 * 流式事件处理器
 *
 * 将后端 NDJSON 流事件转换为节点状态更新，与 React Flow 解耦。
 */

import type { Dispatch, SetStateAction } from 'react';

import type { ApplyRunResultFn } from './applyRunResultToNodes';
import type { WorkflowStreamEvent } from './types';
import type { NodeData, NodeExecutionResult } from '../../types/workflow';
import type { Node } from '@xyflow/react';

export type SetNodesType = Dispatch<SetStateAction<Node<NodeData>[]>>;

export interface CreateStreamHandlersParams {
  setNodes: SetNodesType;
  applyRunResultToNodes: ApplyRunResultFn;
  /** 当前执行涉及的节点 ID 集合 */
  nodeIds: Set<string>;
  /** 节点开始执行时的回调（用于清空该节点的继续对话历史等） */
  onNodeStart?: (nodeId: string) => void;
}

/**
 * 创建流式事件处理函数
 *
 * 根据事件类型更新对应节点状态，供 runWorkflowStream 的 onEvent 回调使用。
 */
export function createStreamEventHandlers(
  params: CreateStreamHandlersParams
): (event: WorkflowStreamEvent) => void {
  const { setNodes, applyRunResultToNodes, nodeIds, onNodeStart } = params;

  return function handleStreamEvent(event: WorkflowStreamEvent): void {
    switch (event.type) {
      case 'node_start': {
        onNodeStart?.(event.nodeId);
        const startedAt = Date.now();
        setNodes((nds) =>
          nds.map((n) =>
            n.id === event.nodeId
              ? {
                  ...n,
                  data: {
                    ...n.data,
                    status: 'running' as const,
                    startedAt,
                    result: { success: false, stdout: '', stderr: '', exitCode: -1 },
                  },
                }
              : n
          )
        );
        break;
      }

      case 'node_output':
        setNodes((nds) =>
          nds.map((n) =>
            n.id === event.nodeId && n.data.result
              ? {
                  ...n,
                  data: {
                    ...n.data,
                    result: {
                      ...n.data.result,
                      stdout: n.data.result.stdout + event.chunk,
                    },
                  },
                }
              : n
          )
        );
        break;

      case 'node_complete': {
        const success = Boolean(event.result.success);
        const nodeResult: NodeExecutionResult = {
          success,
          stdout: String(event.result.stdout ?? ''),
          stderr: String(event.result.stderr ?? ''),
          exitCode: Number(event.result.exitCode ?? 0),
          sessionId: event.result.sessionId as string | undefined,
          duration: event.result.duration as number | undefined,
          /** 过滤空字符串，保持 nodeResult 与 resolveWorkspacePath 语义一致 */
          cwd:
            typeof event.result.cwd === 'string' && event.result.cwd.trim()
              ? event.result.cwd.trim()
              : undefined,
        };
        setNodes((nds) =>
          nds.map((n) => {
            if (n.id !== event.nodeId) return n;
            return {
              ...n,
              data: {
                ...n.data,
                status: success ? ('success' as const) : ('error' as const),
                result: {
                  ...nodeResult,
                  stdout: nodeResult.stdout || n.data.result?.stdout || '',
                },
              },
            };
          })
        );
        break;
      }

      case 'workflow_complete':
        applyRunResultToNodes(
          {
            success: event.success,
            executedNodes: event.executedNodes,
            failedNodes: event.failedNodes,
            skippedNodes: event.skippedNodes,
            totalDuration: event.totalDuration,
            context: event.context,
          },
          nodeIds
        );
        break;

      case 'workflow_paused': {
        applyRunResultToNodes(
          {
            success: true,
            executedNodes: event.executedNodes,
            failedNodes: event.failedNodes,
            skippedNodes: [],
            totalDuration: event.totalDuration,
            context: event.context,
          },
          nodeIds
        );
        // 将暂停时仍在 running 的节点标记为 skipped
        setNodes((nds) =>
          nds.map((n) =>
            nodeIds.has(n.id) && n.data.status === 'running'
              ? {
                  ...n,
                  data: {
                    ...n.data,
                    status: 'skipped' as const,
                    result: {
                      success: false,
                      stdout: n.data.result?.stdout ?? '',
                      stderr: 'Paused',
                      exitCode: 1,
                    },
                  },
                }
              : n
          )
        );
        break;
      }

      case 'workflow_cancelled': {
        setNodes((nds) =>
          nds.map((n) =>
            nodeIds.has(n.id) && n.data.status === 'running'
              ? {
                  ...n,
                  data: {
                    ...n.data,
                    status: 'skipped' as const,
                    result: {
                      success: false,
                      stdout: n.data.result?.stdout ?? '',
                      stderr: 'Execution cancelled',
                      exitCode: 1,
                    },
                  },
                }
              : n
          )
        );
        break;
      }

      case 'error': {
        // 错误只影响当前出问题的节点。该节点已通过 node_complete 获得正确结果。
        // 不将 event.message 应用到任何节点（避免把失败节点的错误扩散到并行/其他节点）。
        // 将仍为 running 的节点（如同层并行被中断的节点）标记为 skipped，使用通用提示。
        setNodes((nds) =>
          nds.map((n) =>
            nodeIds.has(n.id) && n.data.status === 'running'
              ? {
                  ...n,
                  data: {
                    ...n.data,
                    status: 'skipped' as const,
                    result: {
                      success: false,
                      stdout: n.data.result?.stdout ?? '',
                      stderr: 'Execution cancelled',
                      exitCode: 1,
                    },
                  },
                }
              : n
          )
        );
        break;
      }
    }
  };
}

/**
 * 创建将节点批量标记为 error 的函数（用于 catch 分支，如流中断、网络错误）
 * 仅更新 status 为 running 的节点，避免覆盖已通过 node_complete 获得正确结果的节点。
 * catch 时为全局失败（非某节点超时），使用实际错误信息（如 "Failed to fetch"）。
 */
export function createMarkNodesErrorHandler(
  setNodes: SetNodesType,
  nodeIds: Set<string>
): (errorMessage: string) => void {
  return function markNodesError(errorMessage: string): void {
    setNodes((nds) =>
      nds.map((n) =>
        nodeIds.has(n.id) && n.data.status === 'running'
          ? {
              ...n,
              data: {
                ...n.data,
                status: 'error' as const,
                result: {
                  success: false,
                  stdout: n.data.result?.stdout ?? '',
                  stderr: errorMessage,
                  exitCode: 1,
                },
              },
            }
          : n
      )
    );
  };
}
