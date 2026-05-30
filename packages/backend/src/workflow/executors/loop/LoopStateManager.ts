/**
 * 循环状态管理器
 */

import type { ExecutionContext, VariableValue } from '@workspace/shared/workflow';

export class LoopStateManager {
  private oldVariables: Map<string, VariableValue> = new Map();

  saveVariables(context: ExecutionContext, iteratorVar?: string): void {
    this.oldVariables.set('$iteration', context.variables.get('$iteration'));
    if (iteratorVar) {
      this.oldVariables.set(iteratorVar, context.variables.get(iteratorVar));
    }
  }

  setIterationVariables(context: ExecutionContext, iteration: number, iteratorVar?: string): void {
    context.variables.set('$iteration', iteration);
    if (iteratorVar) {
      context.variables.set(iteratorVar, iteration);
    }
  }

  restoreVariables(context: ExecutionContext, iteratorVar?: string): void {
    const oldIteration = this.oldVariables.get('$iteration');
    if (oldIteration !== undefined) {
      context.variables.set('$iteration', oldIteration);
    } else {
      context.variables.delete('$iteration');
    }
    if (iteratorVar) {
      const oldValue = this.oldVariables.get(iteratorVar);
      if (oldValue !== undefined) {
        context.variables.set(iteratorVar, oldValue);
      } else {
        context.variables.delete(iteratorVar);
      }
    }
  }

  cleanLoopBodyNodes(context: ExecutionContext, nodeIds: Set<string>): void {
    for (const nodeId of nodeIds) {
      context.nodeResults.delete(nodeId);
      context.variables.delete(`${nodeId}_result`);
    }
  }
}
