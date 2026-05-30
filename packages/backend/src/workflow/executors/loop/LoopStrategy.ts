/**
 * 循环策略接口和实现
 */

import type { ExecutorContext } from '../../types.js';
import type { LoopState, Condition } from '@workspace/shared/workflow';

export interface LoopStrategy {
  shouldContinue(state: LoopState, context: ExecutorContext): boolean;
}

export class FixedLoopStrategy implements LoopStrategy {
  shouldContinue(state: LoopState, _context: ExecutorContext): boolean {
    return state.currentIteration < (state.maxIterations || 1);
  }
}

export class ConditionLoopStrategy implements LoopStrategy {
  constructor(private continueCondition: Condition) {}

  shouldContinue(state: LoopState, context: ExecutorContext): boolean {
    const oldLoopNodeId = context.context.variables.get('$currentLoopNodeId');
    context.context.variables.set('$currentLoopNodeId', state.nodeId);
    try {
      return context.evaluateCondition(this.continueCondition);
    } finally {
      if (oldLoopNodeId !== undefined) {
        context.context.variables.set('$currentLoopNodeId', oldLoopNodeId);
      } else {
        context.context.variables.delete('$currentLoopNodeId');
      }
    }
  }
}

export function createLoopStrategy(
  loopType: 'fixed' | 'condition',
  continueCondition?: Condition
): LoopStrategy {
  if (loopType === 'fixed') {
    return new FixedLoopStrategy();
  } else if (loopType === 'condition') {
    if (!continueCondition) {
      throw new Error('Condition loop requires continueCondition');
    }
    return new ConditionLoopStrategy(continueCondition);
  }
  throw new Error(`Unknown loop type: ${loopType}`);
}
