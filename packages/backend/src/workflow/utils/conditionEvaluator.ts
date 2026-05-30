/**
 * 条件评估器
 */

import type {
  Condition,
  SimpleCondition,
  ExecutionContext,
  LoopState,
  ConditionOperator,
  ConditionValue,
  NodeExecutionResult,
  VariableValue,
} from '@workspace/shared/workflow';

export class ConditionEvaluator {
  private context: ExecutionContext;

  constructor(context: ExecutionContext) {
    this.context = context;
  }

  evaluate(condition: Condition): boolean {
    if (condition.mode === 'simple' && condition.simple) {
      return this.evaluateSimple(condition.simple);
    } else if (condition.mode === 'expression' && condition.expression) {
      return this.evaluateExpression(condition.expression);
    }
    return false;
  }

  private evaluateSimple(condition: SimpleCondition): boolean {
    const fieldValue = this.getFieldValue(condition.field) as ConditionValue;
    let result = this.compareValues(fieldValue, condition.operator, condition.value);

    if (condition.next) {
      const nextResult = this.evaluateSimple(condition.next);
      if (condition.logic === 'AND') {
        result = result && nextResult;
      } else if (condition.logic === 'OR') {
        result = result || nextResult;
      }
    }

    return result;
  }

  private compareValues(
    left: ConditionValue,
    operator: ConditionOperator | string,
    right: ConditionValue
  ): boolean {
    switch (operator) {
      case '==':
        return left === right;
      case '!=':
        return left !== right;
      case '>':
        return this.toNumber(left) > this.toNumber(right);
      case '<':
        return this.toNumber(left) < this.toNumber(right);
      case '>=':
        return this.toNumber(left) >= this.toNumber(right);
      case '<=':
        return this.toNumber(left) <= this.toNumber(right);
      case 'contains':
        return String(left).includes(String(right));
      case 'not_contains':
        return !String(left).includes(String(right));
      case 'exists':
        return left !== undefined && left !== null;
      case 'not_exists':
        return left === undefined || left === null;
      default:
        return false;
    }
  }

  private toNumber(value: ConditionValue): number {
    if (typeof value === 'number') return value;
    const num = Number(value);
    return isNaN(num) ? 0 : num;
  }

  private getFieldValue(field: string): unknown {
    if (field.startsWith('$.variables.')) {
      const varName = field.substring('$.variables.'.length);
      return this.context.variables.get(varName);
    }
    if (field === '$.iteration') {
      return this.context.variables.get('$iteration');
    }
    if (field.startsWith('$.loop.')) {
      return this.getLoopField(field);
    }
    if (field === '$.time.hour') return new Date().getHours();
    if (field === '$.time.minute') return new Date().getMinutes();
    if (field === '$.time.second') return new Date().getSeconds();
    if (field === '$.time.timestamp') return Date.now();
    if (field.startsWith('$.nodes.')) return this.getNodeResultField(field);
    if (field.startsWith('$.sessions.')) {
      const nodeId = field.substring('$.sessions.'.length);
      return this.context.sessions.get(nodeId);
    }
    return this.getFieldFromLastResult(field);
  }

  private getLoopField(field: string): unknown {
    const currentLoopNodeId = this.context.variables.get('$currentLoopNodeId');
    if (!currentLoopNodeId) {
      const loopStates = Array.from(this.context.loopStates.values());
      const first = loopStates[0];
      if (!first) return undefined;
      return this.getLoopFieldValue(field, first);
    }
    const loopState = this.context.loopStates.get(String(currentLoopNodeId));
    if (!loopState) return undefined;
    return this.getLoopFieldValue(field, loopState);
  }

  private getLoopFieldValue(field: string, loopState: LoopState): unknown {
    const parts = field.split('.');
    if (parts.length < 2) return undefined;
    const fieldName = parts[2];

    switch (fieldName) {
      case 'currentIteration':
        return loopState.currentIteration;
      case 'maxIterations':
        return loopState.maxIterations;
      case 'lastResult':
        if (loopState.results && loopState.results.length > 0) {
          const lastResult = loopState.results[loopState.results.length - 1];
          if (parts.length > 3) {
            const subField = parts.slice(3).join('.');
            return this.getNestedValue(lastResult, subField);
          }
          return lastResult;
        }
        return undefined;
      case 'results':
        return loopState.results || [];
      case 'successCount':
        return loopState.results
          ? loopState.results.filter((r: NodeExecutionResult) => r.success).length
          : 0;
      case 'failedCount':
        return loopState.results
          ? loopState.results.filter((r: NodeExecutionResult) => !r.success).length
          : 0;
      case 'nodeId':
        return loopState.nodeId;
      case 'startTime':
        return loopState.startTime;
      case 'duration':
      case 'elapsedTime':
        return loopState.startTime ? Date.now() - loopState.startTime : 0;
      default:
        if (parts.length > 2) {
          const subField = parts.slice(2).join('.');
          return this.getNestedValue(loopState, subField);
        }
        return undefined;
    }
  }

  private getNodeResultField(path: string): unknown {
    const parts = path.split('.');
    if (parts.length < 3) return undefined;
    const nodeId = parts[2];
    if (!nodeId) return undefined;
    const fieldPath = parts.slice(3).join('.');
    const result = this.context.nodeResults.get(nodeId);
    if (!result) return undefined;
    if (!fieldPath) return result;
    return this.getNestedValue(result, fieldPath);
  }

  private getFieldFromLastResult(field: string): unknown {
    const results = Array.from(this.context.nodeResults.values());
    if (results.length === 0) return undefined;
    const lastResult = results[results.length - 1];
    return this.getNestedValue(lastResult, field);
  }

  private getNestedValue(obj: unknown, path: string): unknown {
    if (!path) return obj;
    const parts = path.split('.');
    let current: unknown = obj;
    for (const part of parts) {
      if (current && typeof current === 'object' && part in (current as Record<string, unknown>)) {
        current = (current as Record<string, unknown>)[part];
      } else {
        return undefined;
      }
    }
    return current;
  }

  private static readonly DANGEROUS_PATTERNS: RegExp[] = [
    /constructor/i,
    /prototype/i,
    /__proto__/i,
    /\beval\b/i,
    /\bFunction\b/,
    /\bimport\b/i,
    /\brequire\b/i,
    /\bprocess\b/i,
    /\bglobal(?:This)?\b/i,
    /\bwindow\b/i,
    /\bdocument\b/i,
    /\bfetch\b/i,
    /\bXMLHttpRequest\b/i,
  ];

  private isExpressionSafe(expression: string): boolean {
    for (const pattern of ConditionEvaluator.DANGEROUS_PATTERNS) {
      if (pattern.test(expression)) return false;
    }
    return expression.length <= 1000;
  }

  private evaluateExpression(expression: string): boolean {
    try {
      const processedExpr = this.replaceVariables(expression);
      if (!this.isExpressionSafe(processedExpr)) return false;
      const safeContext = this.createSafeContext();
      /* eslint-disable-next-line no-new-func, no-restricted-globals -- safe dynamic expression eval with sanitized context */
      const func = new Function(...Object.keys(safeContext), `return ${processedExpr}`);
      return Boolean(func(...Object.values(safeContext)));
    } catch {
      return false;
    }
  }

  private createSafeContext(): Record<string, unknown> {
    const context: Record<string, unknown> = {};
    for (const [key, value] of this.context.variables.entries()) {
      if (this.isSimpleType(value)) context[key] = value;
    }
    const lastResult = Array.from(this.context.nodeResults.values()).pop();
    if (lastResult) {
      context.exitCode = lastResult.exitCode;
      context.success = lastResult.success;
      context.duration = lastResult.duration;
      context.stdout = lastResult.stdout;
      context.stderr = lastResult.stderr;
    }
    context.iteration = this.context.variables.get('$iteration') || 0;
    const currentLoopNodeId = this.context.variables.get('$currentLoopNodeId');
    if (currentLoopNodeId) {
      const loopState = this.context.loopStates.get(String(currentLoopNodeId));
      if (loopState) {
        const startTime = loopState.startTime;
        const dur = startTime ? Date.now() - startTime : 0;
        let safeLastResult: Record<string, unknown> | undefined;
        if (loopState.results && loopState.results.length > 0) {
          const lr = loopState.results[loopState.results.length - 1];
          if (lr) {
            safeLastResult = Object.freeze({
              success: lr.success,
              exitCode: lr.exitCode,
              stdout: lr.stdout,
              stderr: lr.stderr,
              duration: lr.duration,
            });
          }
        }
        context.loop = Object.freeze({
          currentIteration: loopState.currentIteration,
          maxIterations: loopState.maxIterations,
          successCount: loopState.results
            ? loopState.results.filter((r: NodeExecutionResult) => r.success).length
            : 0,
          failedCount: loopState.results
            ? loopState.results.filter((r: NodeExecutionResult) => !r.success).length
            : 0,
          resultsCount: loopState.results ? loopState.results.length : 0,
          lastResult: safeLastResult,
          nodeId: loopState.nodeId,
          startTime: startTime,
          duration: dur,
          elapsedTime: dur,
        });
      }
    }
    const now = new Date();
    context.now = Date.now();
    context.time = Object.freeze({
      hour: now.getHours(),
      minute: now.getMinutes(),
      second: now.getSeconds(),
      timestamp: now.getTime(),
    });
    context.math = Object.freeze({
      abs: Math.abs,
      ceil: Math.ceil,
      floor: Math.floor,
      round: Math.round,
      min: Math.min,
      max: Math.max,
      pow: Math.pow,
      sqrt: Math.sqrt,
      PI: Math.PI,
    });
    return context;
  }

  private isSimpleType(value: VariableValue): boolean {
    const type = typeof value;
    return (
      type === 'string' ||
      type === 'number' ||
      type === 'boolean' ||
      value === null ||
      value === undefined
    );
  }

  private replaceVariables(expression: string): string {
    let result = expression;
    result = result.replace(/\$\.variables\.(\w+)/g, (_, varName) => {
      const value = this.context.variables.get(varName);
      return this.serializeValue(value);
    });
    result = result.replace(/\$\.iteration/g, () => {
      return String(this.context.variables.get('$iteration') || 0);
    });
    result = result.replace(/\$\.loop\.(\w+)(\.[\w.]+)?/g, (_, fieldName, subPath) => {
      const loopField = `$.loop.${fieldName}${subPath || ''}`;
      return this.serializeValue(this.getLoopField(loopField));
    });
    result = result.replace(/\$\.time\.(hour|minute|second|timestamp)/g, (_, field) => {
      const now = new Date();
      switch (field) {
        case 'hour':
          return String(now.getHours());
        case 'minute':
          return String(now.getMinutes());
        case 'second':
          return String(now.getSeconds());
        case 'timestamp':
          return String(now.getTime());
        default:
          return 'undefined';
      }
    });
    result = result.replace(/\$\.nodes\.(\w+)\.(\w+)/g, (_, nodeId, field) => {
      const nodeResult = this.context.nodeResults.get(nodeId);
      if (nodeResult && field in nodeResult) {
        const value = nodeResult[field as keyof NodeExecutionResult];
        return this.serializeValue(value as VariableValue);
      }
      return 'undefined';
    });
    return result;
  }

  private serializeValue(value: unknown): string {
    if (value === undefined || value === null) return String(value);
    if (typeof value === 'string') return JSON.stringify(value);
    if (typeof value === 'number' || typeof value === 'boolean') return String(value);
    try {
      return JSON.stringify(value);
    } catch {
      return 'undefined';
    }
  }
}
