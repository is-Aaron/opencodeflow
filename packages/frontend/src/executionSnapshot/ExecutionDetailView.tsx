/**
 * 执行快照详情：有 workflowId 时展示只读画布 + 节点详情；否则仅列表展示。
 */

import { memo, useEffect, useState } from 'react';

import {
  ExecutionSnapshotCanvasView,
  type SnapshotCanvasLayoutState,
} from './ExecutionSnapshotCanvasView';
import { formatDuration, formatDatetime } from './format';

import type { ExecutionSnapshotDetail, NodeExecutionResultSnapshot } from './types';

function NodeResultsListBody({
  nodeIds,
  nodeResults,
}: {
  nodeIds: string[];
  nodeResults: Record<string, NodeExecutionResultSnapshot>;
}) {
  if (nodeIds.length === 0) {
    return <p className="exec-history-detail__no-nodes">No node results recorded.</p>;
  }
  return (
    <>
      {nodeIds.map((nodeId) => {
        const result = nodeResults[nodeId];
        if (result == null) return null;
        return <NodeResultCard key={nodeId} nodeId={nodeId} result={result} />;
      })}
    </>
  );
}

export function ExecutionDetailView({ detail }: { detail: ExecutionSnapshotDetail }) {
  const nodeResults = detail.context?.nodeResults ?? {};
  const nodeIds = Object.keys(nodeResults);
  const hasCanvas = Boolean(detail.workflowId);
  const executedNodeIds = detail.executedNodes ?? [];
  const failedNodeIds = detail.failedNodes ?? [];
  const showExecutedFailedSummary = executedNodeIds.length > 0 || failedNodeIds.length > 0;

  const [canvasLayoutState, setCanvasLayoutState] = useState<SnapshotCanvasLayoutState>(() =>
    hasCanvas ? 'loading' : 'ok'
  );

  useEffect(() => {
    setCanvasLayoutState(hasCanvas ? 'loading' : 'ok');
  }, [detail.id, hasCanvas]);

  const showExpandedFallbackList = !hasCanvas || canvasLayoutState === 'error';
  const showCollapsibleRawList = hasCanvas && canvasLayoutState === 'ok' && nodeIds.length > 0;

  return (
    <div className={`exec-history-detail ${hasCanvas ? 'exec-history-detail--with-canvas' : ''}`}>
      {hasCanvas ? (
        <>
          <div
            className="exec-history-detail__summary exec-history-detail__summary--compact"
            title={`${detail.workflowName} · ${formatDatetime(detail.startedAt)} → ${formatDatetime(detail.finishedAt)}`}
          >
            <span
              className={`exec-history-panel__badge ${
                detail.success
                  ? 'exec-history-panel__badge--success'
                  : 'exec-history-panel__badge--fail'
              }`}
            >
              {detail.success ? 'Success' : 'Failed'}
            </span>
            <span className="exec-history-detail__summary-compact-name">{detail.workflowName}</span>
            <span className="exec-history-detail__summary-compact-sep" aria-hidden>
              ·
            </span>
            <span className="exec-history-detail__summary-compact-dur">
              {formatDuration(detail.totalDurationMs)}
            </span>
            <span className="exec-history-detail__summary-compact-sep" aria-hidden>
              ·
            </span>
            <span className="exec-history-detail__summary-compact-times">
              {formatDatetime(detail.startedAt)} — {formatDatetime(detail.finishedAt)}
            </span>
          </div>
          {showExecutedFailedSummary && (
            <div className="exec-history-detail__nodes-summary">
              {executedNodeIds.length > 0 && <>Executed: {executedNodeIds.join(', ')}</>}
              {executedNodeIds.length > 0 && failedNodeIds.length > 0 && <> · </>}
              {failedNodeIds.length > 0 && <>Failed: {failedNodeIds.join(', ')}</>}
            </div>
          )}
        </>
      ) : (
        <div className="exec-history-detail__summary">
          <div className="exec-history-detail__summary-row">
            <span
              className={`exec-history-panel__badge ${
                detail.success
                  ? 'exec-history-panel__badge--success'
                  : 'exec-history-panel__badge--fail'
              }`}
            >
              {detail.success ? 'Success' : 'Failed'}
            </span>
            <span>{detail.workflowName}</span>
            <span>{formatDuration(detail.totalDurationMs)}</span>
          </div>
          <div className="exec-history-detail__summary-meta">
            Started: {formatDatetime(detail.startedAt)} · Finished:{' '}
            {formatDatetime(detail.finishedAt)}
          </div>
          {showExecutedFailedSummary && (
            <div className="exec-history-detail__nodes-summary">
              {executedNodeIds.length > 0 && <>Executed: {executedNodeIds.join(', ')}</>}
              {executedNodeIds.length > 0 && failedNodeIds.length > 0 && <> · </>}
              {failedNodeIds.length > 0 && <>Failed: {failedNodeIds.join(', ')}</>}
            </div>
          )}
        </div>
      )}

      {hasCanvas && (
        <div className="exec-history-detail__canvas" aria-label="Workflow snapshot canvas">
          <ExecutionSnapshotCanvasView
            key={detail.id}
            detail={detail}
            onLayoutStateChange={setCanvasLayoutState}
          />
        </div>
      )}

      {showExpandedFallbackList && (
        <div className="exec-history-detail__nodes">
          <h4>
            {canvasLayoutState === 'error' ? 'Node results (layout unavailable)' : 'Node Results'}
          </h4>
          <NodeResultsListBody nodeIds={nodeIds} nodeResults={nodeResults} />
        </div>
      )}

      {showCollapsibleRawList && (
        <details className="exec-history-detail__raw-details">
          <summary className="exec-history-detail__raw-summary">
            Raw node list{' '}
            <span className="exec-history-detail__raw-hint">— quick stdout/stderr scan</span>
          </summary>
          <div className="exec-history-detail__nodes exec-history-detail__nodes--raw">
            <NodeResultsListBody nodeIds={nodeIds} nodeResults={nodeResults} />
          </div>
        </details>
      )}
    </div>
  );
}

const NodeResultCard = memo(function NodeResultCard({
  nodeId,
  result,
}: {
  nodeId: string;
  result: NodeExecutionResultSnapshot;
}) {
  const [expanded, setExpanded] = useState(false);
  const hasOutput = !!(result.stdout?.trim() || result.stderr?.trim());

  return (
    <div className={`exec-history-node ${result.success ? '' : 'exec-history-node--fail'}`}>
      <div
        className={`exec-history-node__header ${hasOutput ? 'exec-history-node__header--expandable' : ''}`}
        onClick={() => hasOutput && setExpanded((prev) => !prev)}
      >
        <span className="exec-history-node__status">{result.success ? '✓' : '✗'}</span>
        <span className="exec-history-node__id">{nodeId}</span>
        {result.duration !== undefined && (
          <span className="exec-history-node__duration">{formatDuration(result.duration)}</span>
        )}
        {hasOutput && <span className="exec-history-node__expand">{expanded ? '▼' : '▶'}</span>}
      </div>
      {expanded && hasOutput && (
        <div className="exec-history-node__output">
          {result.stdout?.trim() && (
            <div className="exec-history-node__stdout">
              <strong>stdout</strong>
              <pre>{result.stdout}</pre>
            </div>
          )}
          {result.stderr?.trim() && (
            <div className="exec-history-node__stderr">
              <strong>stderr</strong>
              <pre>{result.stderr}</pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
});
