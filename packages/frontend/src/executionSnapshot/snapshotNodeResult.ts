/**
 * 将快照中的 nodeResults 反序列化为 NodeExecutionResult，并推导节点状态。
 */

import type { ExecutionSnapshotDetail } from './types';
import type {
  NodeData,
  NodeExecutionResult,
  NodeStatus,
  LogEntry,
  VariableValue,
} from '../types/workflow';
import type { Node } from '@xyflow/react';

function parseLogEntries(raw: unknown): LogEntry[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: LogEntry[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const e = entry as Record<string, unknown>;
    out.push({
      level: typeof e.level === 'string' ? e.level : 'info',
      message: typeof e.message === 'string' ? e.message : '',
      timestamp: typeof e.timestamp === 'string' ? e.timestamp : '',
      data: e.data as Record<string, VariableValue> | undefined,
    });
  }
  return out.length > 0 ? out : undefined;
}

/**
 * 将后端持久化的节点结果 JSON 转为 NodeExecutionResult（含嵌套 iterationResults）。
 */
export function parseNodeResultFromSnapshot(raw: unknown): NodeExecutionResult | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;

  const iterationRaw = r.iterationResults;
  let iterationResults: NodeExecutionResult[] | undefined;
  if (Array.isArray(iterationRaw)) {
    const parsed = iterationRaw
      .map((item) => parseNodeResultFromSnapshot(item))
      .filter((x): x is NodeExecutionResult => x !== null);
    if (parsed.length > 0) iterationResults = parsed;
  }

  return {
    success: Boolean(r.success),
    stdout: typeof r.stdout === 'string' ? r.stdout : '',
    stderr: typeof r.stderr === 'string' ? r.stderr : '',
    exitCode: typeof r.exitCode === 'number' ? r.exitCode : 0,
    duration: typeof r.duration === 'number' ? r.duration : undefined,
    modifiedFiles: Array.isArray(r.modifiedFiles)
      ? (r.modifiedFiles as unknown[]).filter((f): f is string => typeof f === 'string')
      : undefined,
    sessionId: typeof r.sessionId === 'string' ? r.sessionId : undefined,
    cwd: typeof r.cwd === 'string' ? r.cwd : undefined,
    variables: r.variables as NodeExecutionResult['variables'],
    iterationResults,
    logs: parseLogEntries(r.logs),
    prompt: typeof r.prompt === 'string' ? r.prompt : undefined,
  };
}

export function deriveNodeStatusForSnapshot(
  nodeId: string,
  detail: ExecutionSnapshotDetail,
  parsedResult: NodeExecutionResult | null
): NodeStatus {
  const skipped = detail.skippedNodes ?? [];
  const failed = detail.failedNodes ?? [];
  if (skipped.includes(nodeId)) return 'skipped';
  if (parsedResult) return parsedResult.success ? 'success' : 'error';
  if (failed.includes(nodeId)) return 'error';
  const executed = detail.executedNodes ?? [];
  if (executed.includes(nodeId)) return 'success';
  return 'idle';
}

/**
 * 将快照执行状态合并到只读节点（status、result）。
 */
export function applySnapshotExecutionToNodes(
  nodes: Node<NodeData>[],
  detail: ExecutionSnapshotDetail
): Node<NodeData>[] {
  const nodeResults = detail.context?.nodeResults ?? {};
  return nodes.map((n) => {
    const raw = nodeResults[n.id];
    const parsed = raw !== undefined ? parseNodeResultFromSnapshot(raw) : null;
    const status = deriveNodeStatusForSnapshot(n.id, detail, parsed);
    return {
      ...n,
      data: {
        ...n.data,
        status,
        result: parsed ?? undefined,
      },
    };
  });
}
