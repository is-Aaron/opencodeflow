/**
 * 工作流流式执行事件类型
 *
 * 与前端 workflowRunApi 约定一致，供 workflowRunner 与 controllers 使用
 */

/** 流式事件联合类型 */
export type WorkflowStreamEvent =
  | { type: 'execution_start'; executionId: string }
  | { type: 'node_start'; nodeId: string; nodeName: string }
  | { type: 'node_output'; nodeId: string; chunk: string }
  | { type: 'node_complete'; nodeId: string; result: Record<string, unknown> }
  | {
      type: 'workflow_complete';
      success: boolean;
      executedNodes: string[];
      failedNodes: string[];
      skippedNodes: string[];
      totalDuration: number;
      context: Record<string, unknown>;
    }
  | {
      type: 'workflow_paused';
      executionId: string;
      executedNodes: string[];
      failedNodes: string[];
      totalDuration: number;
      context: Record<string, unknown>;
      /** 供 Resume 使用 */
      workflow: import('@workspace/shared/workflow').Workflow;
      workflowIdForContainer: string | undefined;
      startNodeId: string | undefined;
      /** 暂停时使用的执行容器 ID，恢复时沿用 */
      executionContainerId?: string;
      /** 暂停时使用的工作空间 ID，恢复时沿用 */
      workspaceId?: string;
    }
  | {
      type: 'workflow_cancelled';
      executionId: string;
      executedNodes: string[];
      failedNodes: string[];
      skippedNodes: string[];
      totalDuration: number;
      context: Record<string, unknown>;
    }
  | { type: 'error'; message: string; nodeId?: string };
