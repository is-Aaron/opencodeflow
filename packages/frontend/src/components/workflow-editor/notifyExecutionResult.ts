/**
 * 将 ExecutionResultSummary 转为与原先 WorkflowEditor 内联逻辑一致的通知
 */

import type { ExecutionResultSummary } from '../../features/workflowExecution';

export type AddWorkflowNotification = (n: {
  type: 'success' | 'error' | 'warning' | 'info';
  title: string;
  message?: string;
}) => void;

/** 与 handleExecuteSelected / handleExecuteDownstream 原逻辑一致 */
export function notifySelectionOrDownstreamExecution(
  addNotification: AddWorkflowNotification,
  result: ExecutionResultSummary
): void {
  if (result.error) {
    addNotification({
      type: 'error',
      title: 'Execution failed',
      message: result.error,
    });
  } else if (result.paused) {
    addNotification({
      type: 'info',
      title: 'Execution paused',
      message: 'You can resume when ready.',
    });
  } else if (result.cancelled) {
    addNotification({
      type: 'info',
      title: 'Execution cancelled',
      message: 'Execution was cancelled.',
    });
  } else if (result.success) {
    addNotification({
      type: 'success',
      title: 'Execution complete!',
      message: `Success: ${result.executedCount}, Failed: ${result.failedCount}`,
    });
  } else {
    addNotification({
      type: 'error',
      title: 'Execution failed',
      message: `Success: ${result.executedCount}, Failed: ${result.failedCount}`,
    });
  }
}

/** 与 handleExecuteWorkflow 原逻辑一致 */
export function notifyFullWorkflowExecution(
  addNotification: AddWorkflowNotification,
  result: ExecutionResultSummary
): void {
  if (result.error) {
    addNotification({
      type: 'error',
      title: 'Workflow execution failed',
      message: result.error,
    });
  } else if (result.paused) {
    addNotification({
      type: 'info',
      title: 'Workflow paused',
      message: 'Execution paused. You can resume when ready.',
    });
  } else if (result.cancelled) {
    addNotification({
      type: 'info',
      title: 'Workflow cancelled',
      message: 'Execution was cancelled.',
    });
  } else if (result.success) {
    addNotification({
      type: 'success',
      title: 'Workflow execution complete!',
      message: `Success: ${result.executedCount}, Skipped: ${result.skippedCount}`,
    });
  } else {
    addNotification({
      type: 'error',
      title: 'Workflow execution failed!',
      message: `Success: ${result.executedCount}, Failed: ${result.failedCount}`,
    });
  }
}

/** 与 handleResumeExecution 原逻辑一致 */
export function notifyResumeExecution(
  addNotification: AddWorkflowNotification,
  result: ExecutionResultSummary
): void {
  if (result.error) {
    addNotification({
      type: 'error',
      title: 'Resume failed',
      message: result.error,
    });
  } else if (result.paused) {
    addNotification({
      type: 'info',
      title: 'Workflow paused',
      message: 'Execution paused again. You can resume when ready.',
    });
  } else if (result.cancelled) {
    addNotification({
      type: 'info',
      title: 'Workflow cancelled',
      message: 'Execution was cancelled.',
    });
  } else if (result.success) {
    addNotification({
      type: 'success',
      title: 'Workflow resumed and completed!',
      message: `Success: ${result.executedCount}, Skipped: ${result.skippedCount}`,
    });
  } else {
    addNotification({
      type: 'error',
      title: 'Workflow execution failed!',
      message: `Success: ${result.executedCount}, Failed: ${result.failedCount}`,
    });
  }
}
