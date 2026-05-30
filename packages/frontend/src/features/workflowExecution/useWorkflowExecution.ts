/**
 * 工作流执行 Hook
 *
 * 整合子工作流构建、流式执行、状态更新，对外提供执行入口。
 * 依赖 features/workflowExecution 各子模块。
 */

import { useCallback, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react';

import {
  runWorkflowStream,
  pauseExecution as apiPauseExecution,
  cancelExecution as apiCancelExecution,
} from '../../services/workflowRunApi';
import { getErrorMessage } from '../../utils/errors';
import { workflowManager } from '../../utils/workflowManager';
import { serializeNode, serializeEdge } from '../../utils/workflowSerializers';

import { createApplyRunResultToNodes } from './applyRunResultToNodes';
import { buildSubWorkflow } from './buildSubWorkflow';
import { createStreamEventHandlers, createMarkNodesErrorHandler } from './streamEventHandlers';

import type { ExecutionResultSummary, ResumeState, WorkflowStreamEvent } from './types';
import type { Workflow, NodeData, NodeStatus } from '../../types/workflow';
import type { Node, Edge } from '@xyflow/react';

export interface UseWorkflowExecutionProps {
  nodes: Node<NodeData>[];
  edges: Edge[];
  setNodes: Dispatch<SetStateAction<Node<NodeData>[]>>;
  currentWorkflow: Workflow | null;
  workflowName: string;
  /** 执行容器列表，构建 workflow 时包含 */
  executionContainers?: Array<{
    id: string;
    name: string;
    executorImageId?: string | null;
    workspaces: Array<{ id: string; name?: string }>;
  }>;
  /** 画布选中的执行容器 ID，执行时作为默认容器（节点未显式指定时使用） */
  selectedContainerId?: string | null;
  getDownstreamNodes: (startNodeId: string) => Node<NodeData>[];
  /** 节点开始执行时的回调（如清空该节点的继续对话历史） */
  onNodeStart?: (nodeId: string) => void;
  /** 全工作流执行前重置时调用（用于清除持久化执行状态，避免用户离开后返回看到旧状态） */
  onBeforeFullRunReset?: (workflowId: string) => void;
}

export type ExecutionStatus = 'idle' | 'running' | 'paused' | 'cancelled' | 'completed';

export interface UseWorkflowExecutionReturn {
  executeSelectedNodes: (selectedNodeIds: string[]) => Promise<ExecutionResultSummary>;
  executeDownstream: (startNodeId: string) => Promise<ExecutionResultSummary>;
  executeWorkflow: () => Promise<ExecutionResultSummary>;
  buildSubWorkflow: (
    nodeIds: string[],
    options?: { includeExitNodes?: boolean; includeDownstream?: boolean }
  ) => Workflow;
  /** 用于按工作流隔离容器的 ID，继续对话时需传入以沿用同一执行环境 */
  workflowIdForContainer: string | undefined;
  /** 当前执行状态 */
  executionStatus: ExecutionStatus;
  /** 当前执行 ID（running 或 paused 时有值） */
  executionId: string | null;
  /** 暂停状态（paused 时有值，用于 Resume） */
  pausedState: ResumeState | null;
  /** 暂停正在执行的流程 */
  pauseExecution: () => Promise<void>;
  /** 取消正在执行的流程 */
  cancelExecution: () => Promise<void>;
  /** 从暂停状态继续执行 */
  resumeExecution: () => Promise<ExecutionResultSummary>;
}

export function useWorkflowExecution({
  nodes,
  edges,
  setNodes,
  currentWorkflow,
  workflowName,
  executionContainers = [],
  selectedContainerId = null,
  getDownstreamNodes,
  onNodeStart,
  onBeforeFullRunReset,
}: UseWorkflowExecutionProps): UseWorkflowExecutionReturn {
  const applyRunResultToNodes = useCallback(createApplyRunResultToNodes(setNodes), [setNodes]);

  const [executionStatus, setExecutionStatus] = useState<ExecutionStatus>('idle');
  const [executionId, setExecutionId] = useState<string | null>(null);
  const [pausedState, setPausedState] = useState<ResumeState | null>(null);

  /** 包装事件处理，同时更新执行状态 */
  const wrapHandlerWithState = useCallback(
    (baseHandler: (e: WorkflowStreamEvent) => void) => (event: WorkflowStreamEvent) => {
      baseHandler(event);
      if (event.type === 'execution_start') {
        setExecutionId(event.executionId);
        setExecutionStatus('running');
        setPausedState(null);
      } else if (event.type === 'workflow_paused') {
        setPausedState({
          executionId: event.executionId,
          workflow: event.workflow,
          workflowIdForContainer: event.workflowIdForContainer,
          startNodeId: event.startNodeId,
          context: event.context,
          executedNodes: event.executedNodes,
          failedNodes: event.failedNodes,
          ...(event.executionContainerId
            ? { executionContainerId: event.executionContainerId }
            : {}),
          ...(event.workspaceId ? { workspaceId: event.workspaceId } : {}),
        });
        setExecutionStatus('paused');
      } else if (event.type === 'workflow_cancelled') {
        setExecutionStatus('cancelled');
        setExecutionId(null);
        setPausedState(null);
      } else if (event.type === 'workflow_complete') {
        setExecutionStatus('completed');
        setExecutionId(null);
        setPausedState(null);
      }
    },
    []
  );

  const pauseExecution = useCallback(async () => {
    if (!executionId) return;
    await apiPauseExecution(executionId);
  }, [executionId]);

  const cancelExecution = useCallback(async () => {
    if (!executionId) return;
    await apiCancelExecution(executionId);
  }, [executionId]);

  const resumeExecution = useCallback(async (): Promise<ExecutionResultSummary> => {
    if (!pausedState) {
      return {
        success: false,
        executedCount: 0,
        failedCount: 0,
        skippedCount: 0,
        error: 'No paused state to resume',
      };
    }
    const nodeIds = new Set(pausedState.workflow.nodes.map((n) => n.id));
    const handleStreamEvent = createStreamEventHandlers({
      setNodes,
      applyRunResultToNodes,
      nodeIds,
      onNodeStart,
    });
    const wrapped = wrapHandlerWithState(handleStreamEvent);
    const markNodesError = createMarkNodesErrorHandler(setNodes, nodeIds);
    try {
      const runResult = await runWorkflowStream(
        pausedState.workflow,
        wrapped,
        pausedState.startNodeId,
        pausedState.workflowIdForContainer,
        { resumeState: pausedState }
      );
      // 不在此处清空 pausedState：wrapHandlerWithState 已根据 workflow_complete/workflow_paused/workflow_cancelled 处理
      // 若 resume 过程中再次 pause，workflow_paused 会设置新的 pausedState，此处清空会错误覆盖
      if ('success' in runResult) {
        return {
          success: runResult.success,
          executedCount: runResult.executedNodes.length,
          failedCount: runResult.failedNodes.length,
          skippedCount: runResult.skippedNodes.length,
        };
      }
      if ('paused' in runResult && runResult.paused) {
        return {
          success: false,
          executedCount: 0,
          failedCount: 0,
          skippedCount: 0,
          paused: true,
        };
      }
      return {
        success: false,
        executedCount: 0,
        failedCount: 0,
        skippedCount: 0,
        cancelled: true,
      };
    } catch (error: unknown) {
      const errMsg = getErrorMessage(error);
      markNodesError(errMsg);
      return {
        success: false,
        executedCount: 0,
        failedCount: nodeIds.size,
        skippedCount: 0,
        error: errMsg,
      };
    }
  }, [pausedState, setNodes, applyRunResultToNodes, onNodeStart, wrapHandlerWithState]);

  /** 新建未保存工作流时的 session id，清空画布后重新生成，实现同次编辑会话内容器复用 */
  const sessionWorkflowIdRef = useRef<string | null>(null);

  /** 规范工作流 ID：已加载用其 id；新建未保存用 session id（清空画布时重置） */
  const canonicalWorkflowId = useMemo(() => {
    if (currentWorkflow?.id) return currentWorkflow.id;
    sessionWorkflowIdRef.current = null;
    const id = workflowManager.generateId('workflow');
    sessionWorkflowIdRef.current = id;
    return id;
  }, [currentWorkflow?.id]);

  /** 画布选中的容器与工作空间，用于执行时传给 run API（节点未显式指定时作为默认） */
  const runContainerOptions = useMemo(() => {
    if (!selectedContainerId?.trim()) return undefined;
    const container = executionContainers.find((c) => c.id === selectedContainerId);
    const workspaceId = container?.workspaces?.[0]?.id;
    return {
      executionContainerId: selectedContainerId.trim(),
      ...(workspaceId ? { workspaceId } : {}),
    };
  }, [selectedContainerId, executionContainers]);

  const executeSubWorkflowInternal = useCallback(
    async (
      subWorkflow: Workflow,
      startNodeIds: string[] = [],
      workflowIdForContainer?: string
    ): Promise<ExecutionResultSummary> => {
      const subWorkflowNodeIds = new Set(subWorkflow.nodes.map((n) => n.id));

      // 重置为 idle
      setNodes((nds) =>
        nds.map((n) =>
          subWorkflowNodeIds.has(n.id)
            ? {
                ...n,
                data: {
                  ...n.data,
                  status: 'idle' as const,
                  result: undefined,
                  ...(n.type === 'loop'
                    ? { currentIteration: undefined, maxIterations: undefined }
                    : {}),
                  ...(n.type === 'condition' ? { evaluationResult: undefined } : {}),
                },
              }
            : n
        )
      );

      const handleStreamEvent = createStreamEventHandlers({
        setNodes,
        applyRunResultToNodes,
        nodeIds: subWorkflowNodeIds,
        onNodeStart,
      });
      const wrappedHandler = wrapHandlerWithState(handleStreamEvent);

      const markNodesError = createMarkNodesErrorHandler(setNodes, subWorkflowNodeIds);

      try {
        const runResult = await runWorkflowStream(
          subWorkflow,
          wrappedHandler,
          startNodeIds[0],
          workflowIdForContainer,
          runContainerOptions
        );

        if ('success' in runResult) {
          return {
            success: runResult.success,
            executedCount: runResult.executedNodes.length,
            failedCount: runResult.failedNodes.length,
            skippedCount: runResult.skippedNodes.length,
          };
        }
        if ('paused' in runResult && runResult.paused) {
          return {
            success: false,
            executedCount: 0,
            failedCount: 0,
            skippedCount: 0,
            paused: true,
          };
        }
        return {
          success: false,
          executedCount: 0,
          failedCount: 0,
          skippedCount: 0,
          cancelled: true,
        };
      } catch (error: unknown) {
        const errMsg = getErrorMessage(error);
        markNodesError(errMsg);
        setExecutionStatus('completed');
        setExecutionId(null);
        setPausedState(null);
        return {
          success: false,
          executedCount: 0,
          failedCount: subWorkflowNodeIds.size,
          skippedCount: 0,
          error: errMsg,
        };
      }
    },
    [setNodes, applyRunResultToNodes, onNodeStart, wrapHandlerWithState, runContainerOptions]
  );

  const buildSubWorkflowFn = useCallback(
    (
      nodeIds: string[],
      options: { includeExitNodes?: boolean; includeDownstream?: boolean } = {}
    ): Workflow =>
      buildSubWorkflow({
        nodes,
        edges,
        nodeIds,
        options,
        executionContainers:
          executionContainers.length > 0
            ? executionContainers
            : currentWorkflow?.executionContainers,
      }),
    [nodes, edges, currentWorkflow, executionContainers]
  );

  const executeSelectedNodes = useCallback(
    async (selectedNodeIds: string[]): Promise<ExecutionResultSummary> => {
      const selectedNodes = nodes.filter((n) => selectedNodeIds.includes(n.id));
      const controlFlowNodes = selectedNodes.filter(
        (n) => n.type === 'loop' || n.type === 'condition'
      );

      if (controlFlowNodes.length > 0) {
        const firstSelected = selectedNodes[0];
        const isOnlyLoopNode = selectedNodes.length === 1 && firstSelected?.type === 'loop';
        const subWorkflow = buildSubWorkflowFn(selectedNodeIds, {
          includeExitNodes: !isOnlyLoopNode,
        });
        return executeSubWorkflowInternal(subWorkflow, selectedNodeIds, canonicalWorkflowId);
      }

      // 仅执行选中的节点，不包含其下游（与 Execute downstream 区分）
      const subWorkflow = buildSubWorkflowFn(selectedNodeIds, {
        includeDownstream: false,
      });
      return executeSubWorkflowInternal(subWorkflow, selectedNodeIds, canonicalWorkflowId);
    },
    [nodes, canonicalWorkflowId, buildSubWorkflowFn, executeSubWorkflowInternal]
  );

  const executeDownstream = useCallback(
    async (startNodeId: string): Promise<ExecutionResultSummary> => {
      const startNode = nodes.find((n) => n.id === startNodeId);
      if (!startNode) {
        return {
          success: false,
          executedCount: 0,
          failedCount: 0,
          skippedCount: 0,
          error: 'Start node not found',
        };
      }

      const isControlFlowNode = startNode.type === 'loop' || startNode.type === 'condition';

      if (isControlFlowNode) {
        const subWorkflow = buildSubWorkflowFn([startNodeId]);
        return executeSubWorkflowInternal(subWorkflow, [startNodeId], canonicalWorkflowId);
      }

      const nodesToExecute = getDownstreamNodes(startNodeId);
      if (nodesToExecute.length === 0) {
        return {
          success: false,
          executedCount: 0,
          failedCount: 0,
          skippedCount: 0,
          error: 'No nodes to execute',
        };
      }

      const downstreamNodeIds = nodesToExecute.map((n) => n.id);
      const subWorkflow = buildSubWorkflowFn(downstreamNodeIds);
      return executeSubWorkflowInternal(subWorkflow, [startNodeId], canonicalWorkflowId);
    },
    [nodes, canonicalWorkflowId, getDownstreamNodes, buildSubWorkflowFn, executeSubWorkflowInternal]
  );

  const executeWorkflow = useCallback(async (): Promise<ExecutionResultSummary> => {
    if (nodes.length === 0) {
      return {
        success: false,
        executedCount: 0,
        failedCount: 0,
        skippedCount: 0,
        error: 'Workflow is empty',
      };
    }

    const startNode = nodes.find((n) => n.type === 'start');
    const startNodeId = startNode?.id;

    const executionId = workflowManager.getOrGenerateWorkflowId(currentWorkflow?.id);
    onBeforeFullRunReset?.(executionId);

    const workflow: Workflow = {
      id: executionId,
      name: workflowName || 'Untitled workflow',
      description: currentWorkflow?.description,
      executionContainers:
        executionContainers.length > 0 ? executionContainers : currentWorkflow?.executionContainers,
      nodes: nodes.map(serializeNode),
      edges: edges.map(serializeEdge),
      createdAt: currentWorkflow?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    // 重置所有节点为 idle
    setNodes((nds) =>
      nds.map((n) => ({
        ...n,
        data: {
          ...n.data,
          status: 'idle' as NodeStatus,
          result: undefined,
          ...(n.type === 'loop' ? { currentIteration: undefined, maxIterations: undefined } : {}),
          ...(n.type === 'condition' ? { evaluationResult: undefined } : {}),
        },
      }))
    );

    const allNodeIds = new Set(nodes.map((n) => n.id));
    const handleStreamEvent = createStreamEventHandlers({
      setNodes,
      applyRunResultToNodes,
      nodeIds: allNodeIds,
      onNodeStart,
    });
    const wrappedHandler = wrapHandlerWithState(handleStreamEvent);

    const markNodesError = createMarkNodesErrorHandler(setNodes, allNodeIds);

    try {
      const runResult = await runWorkflowStream(
        workflow,
        wrappedHandler,
        startNodeId,
        executionId,
        runContainerOptions
      );

      if ('success' in runResult) {
        return {
          success: runResult.success,
          executedCount: runResult.executedNodes.length,
          failedCount: runResult.failedNodes.length,
          skippedCount: runResult.skippedNodes.length,
        };
      }
      if ('paused' in runResult && runResult.paused) {
        return {
          success: false,
          executedCount: 0,
          failedCount: 0,
          skippedCount: 0,
          paused: true,
        };
      }
      return {
        success: false,
        executedCount: 0,
        failedCount: 0,
        skippedCount: 0,
        cancelled: true,
      };
    } catch (error: unknown) {
      const errMsg = getErrorMessage(error);
      markNodesError(errMsg);
      setExecutionStatus('completed');
      setExecutionId(null);
      setPausedState(null);
      return {
        success: false,
        executedCount: 0,
        failedCount: nodes.length,
        skippedCount: 0,
        error: errMsg,
      };
    }
  }, [
    nodes,
    edges,
    currentWorkflow,
    workflowName,
    executionContainers,
    setNodes,
    applyRunResultToNodes,
    onNodeStart,
    onBeforeFullRunReset,
    wrapHandlerWithState,
    runContainerOptions,
  ]);

  return {
    executeSelectedNodes,
    executeDownstream,
    executeWorkflow,
    buildSubWorkflow: buildSubWorkflowFn,
    workflowIdForContainer: canonicalWorkflowId,
    executionStatus,
    executionId,
    pausedState,
    pauseExecution,
    cancelExecution,
    resumeExecution,
  };
}
