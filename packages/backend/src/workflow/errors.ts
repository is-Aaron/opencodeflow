/**
 * 工作流执行错误 - 携带失败节点 ID
 *
 * 用于在 error 事件中精确标识出问题的节点，前端据此只更新该节点，不扩散到其他节点。
 */
export class WorkflowNodeError extends Error {
  readonly nodeId: string;

  constructor(message: string, nodeId: string, cause?: Error) {
    super(message, cause ? { cause } : undefined);
    this.name = 'WorkflowNodeError';
    this.nodeId = nodeId;
    if (cause?.stack) {
      this.stack = cause.stack;
    }
    Object.setPrototypeOf(this, WorkflowNodeError.prototype);
  }
}

/** 检查错误是否为 WorkflowNodeError */
export function isWorkflowNodeError(err: unknown): err is WorkflowNodeError {
  return err instanceof WorkflowNodeError;
}
