/**
 * 工作流执行引擎
 * 支持拓扑排序、并行执行、循环控制和条件判断
 */

import {
  isOpenCodeCliNode,
  isConditionNode,
  isLoopNode,
  isStartNode,
} from '@workspace/shared/workflow';

import { WorkflowNodeError } from './errors.js';
import { executeConditionNode } from './executors/ConditionNodeExecutor.js';
import { executeLoopNode } from './executors/LoopNodeExecutor.js';
import { executeOpenCodeCliNode } from './executors/OpenCodeCliNodeExecutor.js';
import { ConditionEvaluator } from './utils/conditionEvaluator.js';
import { buildDependencyGraph } from './utils/dependencyGraph.js';
import { topologicalSort } from './utils/topologicalSort.js';

import type { NodeStateUpdateCallback, NodeExecutor, ExecutorContext } from './types.js';
import type {
  Condition,
  Workflow,
  WorkflowNode,
  ExecutionContext,
  ExecutionResult,
  NodeExecutionResult,
} from '@workspace/shared/workflow';

/** 执行控制（Pause/Cancel 信号） */
export interface ExecutionControl {
  getPaused: () => boolean;
  getCancelled: () => boolean;
}

export class WorkflowExecutor {
  private workflow: Workflow;
  private context: ExecutionContext;
  private nodeExecutor: NodeExecutor;
  private onNodeStateUpdate?: NodeStateUpdateCallback;
  private abortState = { aborted: false };
  private control?: ExecutionControl;
  private conditionEvaluator: ConditionEvaluator;
  private executorContext: ExecutorContext;
  private nodeMap: Map<string, WorkflowNode>;

  constructor(
    workflow: Workflow,
    nodeExecutor: NodeExecutor,
    onNodeStateUpdate?: NodeStateUpdateCallback,
    options?: { initialContext?: ExecutionContext; control?: ExecutionControl }
  ) {
    this.workflow = workflow;
    this.nodeExecutor = nodeExecutor;
    this.onNodeStateUpdate = onNodeStateUpdate;
    this.control = options?.control;

    this.nodeMap = new Map(workflow.nodes.map((n) => [n.id, n]));
    this.context = options?.initialContext ?? {
      variables: new Map(),
      nodeResults: new Map(),
      loopStates: new Map(),
      sessions: new Map(),
    };
    this.conditionEvaluator = new ConditionEvaluator(this.context);

    const abortState = this.abortState;
    const control = this.control;
    const nodeMap = this.nodeMap;
    this.executorContext = {
      workflow: this.workflow,
      context: this.context,
      nodeExecutor: this.nodeExecutor,
      onNodeStateUpdate: this.onNodeStateUpdate,
      get aborted() {
        return abortState.aborted || (control?.getCancelled() ?? false);
      },
      executeNode: this.executeNode.bind(this),
      evaluateCondition: this.evaluateCondition.bind(this),
      getNode: (id: string) => nodeMap.get(id),
    } as ExecutorContext;
  }

  async execute(startNodeId?: string): Promise<ExecutionResult> {
    const startTime = Date.now();
    const executedNodes: string[] = [];
    const failedNodes: string[] = [];
    const skippedNodes: string[] = [];

    const graph = buildDependencyGraph(this.workflow);
    const plan = topologicalSort(graph, startNodeId);

    for (let levelIdx = 0; levelIdx < plan.levels.length; levelIdx++) {
      const level = plan.levels[levelIdx];
      if (!level) continue;
      if (this.abortState.aborted || this.control?.getCancelled()) break;
      if (this.control?.getPaused()) break;

      await this.executeLevel(level);

      for (const nodeId of level) {
        const result = this.context.nodeResults.get(nodeId);
        if (result) {
          executedNodes.push(nodeId);
          if (!result.success) failedNodes.push(nodeId);
        }
      }
    }

    const allNodeIds = this.workflow.nodes.map((n) => n.id);
    const specialEdgeOnlyNodes = new Set<string>();
    for (const edge of this.workflow.edges) {
      if (
        edge.edgeType === 'loop_body' ||
        edge.edgeType === 'loop_exit' ||
        edge.edgeType === 'conditional'
      ) {
        specialEdgeOnlyNodes.add(edge.target);
      }
    }

    for (const nodeId of allNodeIds) {
      if (!executedNodes.includes(nodeId) && !specialEdgeOnlyNodes.has(nodeId)) {
        skippedNodes.push(nodeId);
      }
    }

    const totalDuration = Date.now() - startTime;
    const base = {
      success: failedNodes.length === 0,
      executedNodes,
      failedNodes,
      skippedNodes,
      totalDuration,
      context: this.context,
    };
    if (this.control?.getPaused()) {
      return { ...base, paused: true } as ExecutionResult & { paused: true };
    }
    if (this.control?.getCancelled() || this.abortState.aborted) {
      return { ...base, cancelled: true } as ExecutionResult & { cancelled: true };
    }
    return base;
  }

  abort(): void {
    this.abortState.aborted = true;
  }

  private async executeLevel(nodeIds: string[]): Promise<void> {
    const settled = await Promise.allSettled(nodeIds.map((id) => this.executeNode(id)));
    const firstRejection = settled.find((r): r is PromiseRejectedResult => r.status === 'rejected');
    if (firstRejection) {
      throw firstRejection.reason;
    }
  }

  private async executeNode(nodeId: string): Promise<void> {
    if (this.abortState.aborted || this.control?.getCancelled() || this.control?.getPaused())
      return;

    const node = this.nodeMap.get(nodeId);
    if (!node) return;

    if (this.context.nodeResults.has(nodeId)) {
      return;
    }

    this.onNodeStateUpdate?.(nodeId, 'running');

    try {
      if (isOpenCodeCliNode(node)) {
        await executeOpenCodeCliNode(node, this.executorContext);
      } else if (isConditionNode(node)) {
        await executeConditionNode(node, this.executorContext);
      } else if (isLoopNode(node)) {
        await executeLoopNode(node, this.executorContext);
      } else if (isStartNode(node)) {
        const startResult: NodeExecutionResult = {
          success: true,
          stdout: 'Start node (workflow entry point)',
          stderr: '',
          exitCode: 0,
        };
        this.context.nodeResults.set(nodeId, startResult);
        this.onNodeStateUpdate?.(nodeId, 'success', startResult);
      } else {
        const _exhaustive: never = node;
        throw new Error(`Unsupported node type: ${(_exhaustive as WorkflowNode).type}`);
      }
    } catch (error) {
      if (!this.context.nodeResults.has(nodeId)) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        const errorResult: NodeExecutionResult = {
          success: false,
          stdout: '',
          stderr: errorMessage,
          exitCode: 1,
        };
        this.context.nodeResults.set(nodeId, errorResult);
      }

      const savedResult = this.context.nodeResults.get(nodeId);
      this.onNodeStateUpdate?.(nodeId, 'error', savedResult);
      const err = error instanceof Error ? error : new Error(String(error));
      throw new WorkflowNodeError(err.message, nodeId, err);
    }
  }

  private evaluateCondition(condition: Condition): boolean {
    return this.conditionEvaluator.evaluate(condition);
  }

  getContext(): ExecutionContext {
    return this.context;
  }
}
