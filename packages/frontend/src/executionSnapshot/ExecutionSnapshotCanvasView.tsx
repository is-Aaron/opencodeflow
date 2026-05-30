/**
 * 历史快照只读画布：按 workflowId 拉取工作流布局，叠加快照中的节点状态与结果；
 * 点击节点在侧栏展示与编辑器一致的 NodeResultPanel（含 prompt、迭代等扩展区）。
 */

import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { CONTENT_BLOCK_ICONS } from '@workspace/shared';
import {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  ReactFlow,
  useEdgesState,
  useNodesState,
  useReactFlow,
  type Edge,
  type Node,
  type NodeMouseHandler,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';

import ConditionNode from '../components/workflow/ConditionNode';
import LoopNode from '../components/workflow/LoopNode';
import NodeResultPanel from '../components/workflow/NodeResultPanel';
import { ContentBlock } from '../components/workflow/NodeResultPanel/components/ContentBlock';
import OpenCodeCliNode from '../components/workflow/OpenCodeCliNode';
import StartNode from '../components/workflow/StartNode';
import { getWorkflow } from '../services/workflowApi';
import { workflowToReactFlowNodesAndEdges } from '../utils/workflowSerializers';

import { isAbortError } from './api';
import {
  applySnapshotExecutionToNodes,
  deriveNodeStatusForSnapshot,
  parseNodeResultFromSnapshot,
} from './snapshotNodeResult';

import type { ExecutionSnapshotDetail } from './types';
import type { NodeData, NodeExecutionResult, NodeStatus } from '../types/workflow';

const nodeTypes = {
  opencodeCli: OpenCodeCliNode,
  condition: ConditionNode,
  loop: LoopNode,
  start: StartNode,
} as const;

const EMPTY_NODE_RESULT: NodeExecutionResult = {
  success: false,
  stdout: '',
  stderr: '',
  exitCode: 0,
};

function minimapNodeColor(node: Node): string {
  switch (node.type) {
    case 'start':
      return '#4caf50';
    case 'opencodeCli':
      return '#6366f1';
    case 'condition':
      return '#f59e0b';
    case 'loop':
      return '#8b5cf6';
    default:
      return '#94a3b8';
  }
}

function FitViewWhenNodesReady({ nodeCount }: { nodeCount: number }) {
  const { fitView } = useReactFlow();
  useEffect(() => {
    if (nodeCount === 0) return;
    const id = requestAnimationFrame(() => {
      fitView({ padding: 0.18, duration: 220 });
    });
    return () => cancelAnimationFrame(id);
  }, [nodeCount, fitView]);
  return null;
}

const SnapshotIterationBlocks = memo(function SnapshotIterationBlocks({
  results,
  depth = 0,
}: {
  results: NodeExecutionResult[];
  depth?: number;
}) {
  if (results.length === 0) return null;
  return (
    <div className="exec-snapshot-extra__iterations" style={{ marginLeft: depth > 0 ? 12 : 0 }}>
      {results.map((r, i) => (
        <div key={i} className="exec-snapshot-extra__iter-block">
          <div className="exec-snapshot-extra__iter-label">
            {depth === 0 ? `Iteration ${i + 1}` : `Sub-iteration ${i + 1}`}
            {r.success ? ' · ok' : ' · failed'}
          </div>
          {Boolean(r.stdout?.trim()) && (
            <ContentBlock
              content={r.stdout}
              variant="output"
              title="Stdout"
              icon={CONTENT_BLOCK_ICONS.output}
            />
          )}
          {Boolean(r.stderr?.trim()) && (
            <ContentBlock
              content={r.stderr}
              variant="error"
              title="Stderr"
              icon={CONTENT_BLOCK_ICONS.error}
            />
          )}
          {r.iterationResults && r.iterationResults.length > 0 && (
            <SnapshotIterationBlocks results={r.iterationResults} depth={depth + 1} />
          )}
        </div>
      ))}
    </div>
  );
});

const SnapshotNodeExtraDetails = memo(function SnapshotNodeExtraDetails({
  result,
}: {
  result: NodeExecutionResult;
}) {
  const promptText = result.prompt?.trim() ?? '';
  const hasPrompt = Boolean(promptText);
  const iterationResults = result.iterationResults;
  const hasIterations = Boolean(iterationResults && iterationResults.length > 0);
  if (!hasPrompt && !hasIterations) return null;
  return (
    <div className="exec-snapshot-extra">
      {hasPrompt && (
        <ContentBlock
          content={promptText}
          variant="output"
          title="Prompt"
          icon={CONTENT_BLOCK_ICONS.output}
        />
      )}
      {hasIterations && iterationResults && (
        <div className="exec-snapshot-extra__section">
          <h4 className="exec-snapshot-extra__heading">Iterations</h4>
          <SnapshotIterationBlocks results={iterationResults} />
        </div>
      )}
    </div>
  );
});

export type SnapshotCanvasLayoutState = 'loading' | 'ok' | 'error';

export interface ExecutionSnapshotCanvasViewProps {
  detail: ExecutionSnapshotDetail;
  onLayoutStateChange?: (state: SnapshotCanvasLayoutState) => void;
}

export function ExecutionSnapshotCanvasView({
  detail,
  onLayoutStateChange,
}: ExecutionSnapshotCanvasViewProps) {
  const workflowId = detail.workflowId;
  const detailRef = useRef(detail);
  detailRef.current = detail;

  const [nodes, setNodes, onNodesChange] = useNodesState<Node<NodeData>>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
  const [loadState, setLoadState] = useState<SnapshotCanvasLayoutState>('loading');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);

  useEffect(() => {
    onLayoutStateChange?.(loadState);
  }, [loadState, onLayoutStateChange]);

  useEffect(() => {
    setSelectedNodeId(null);
  }, [detail.id]);

  /** 与编辑器一致：节点内「View details」需绑定，否则按钮无回调（快照画布此前未注入） */
  const handleShowNodeResult = useCallback((nodeId: string) => {
    setSelectedNodeId(nodeId);
  }, []);

  useEffect(() => {
    if (!workflowId) {
      setLoadState('error');
      setLoadError('No workflow linked to this snapshot; canvas layout is unavailable.');
      setNodes([]);
      setEdges([]);
      return;
    }

    const ac = new AbortController();
    setLoadState('loading');
    setLoadError(null);

    getWorkflow(workflowId, ac.signal)
      .then((stored) => {
        const { nodes: n, edges: e } = workflowToReactFlowNodesAndEdges(stored.workflow);
        const merged = applySnapshotExecutionToNodes(n, detailRef.current);
        const withUi = merged.map((node) => ({
          ...node,
          data: {
            ...node.data,
            onShowResult: handleShowNodeResult,
          },
        }));
        setNodes(withUi);
        setEdges(e);
        setLoadState('ok');
      })
      .catch((err: unknown) => {
        if (isAbortError(err)) return;
        setLoadState('error');
        setLoadError(err instanceof Error ? err.message : 'Failed to load workflow');
        setNodes([]);
        setEdges([]);
      });

    return () => ac.abort();
  }, [workflowId, detail.id, setNodes, setEdges, handleShowNodeResult]);

  const selectedNode = useMemo(
    () => (selectedNodeId ? nodes.find((n) => n.id === selectedNodeId) : null),
    [nodes, selectedNodeId]
  );

  const selectedLabel = (selectedNode?.data?.label as string) || selectedNodeId || '';

  const nodeResults = detail.context?.nodeResults;
  const panelResult: NodeExecutionResult | null = useMemo(() => {
    if (!selectedNodeId) return null;
    const fromNode = selectedNode?.data?.result as NodeExecutionResult | undefined;
    if (fromNode) return fromNode;
    const raw = nodeResults?.[selectedNodeId];
    return raw !== undefined ? parseNodeResultFromSnapshot(raw) : null;
  }, [selectedNodeId, selectedNode, nodeResults]);

  const panelStatus: NodeStatus | undefined = useMemo(() => {
    if (!selectedNodeId) return undefined;
    return deriveNodeStatusForSnapshot(selectedNodeId, detail, panelResult);
  }, [selectedNodeId, detail, panelResult]);

  const onNodeClick: NodeMouseHandler = useCallback((_e, node) => {
    setSelectedNodeId(node.id);
  }, []);

  const onPaneClick = useCallback(() => {
    setSelectedNodeId(null);
  }, []);

  const closePanel = useCallback(() => setSelectedNodeId(null), []);

  if (loadState === 'loading') {
    return (
      <div className="exec-snapshot-canvas__loading" role="status">
        Loading workflow layout…
      </div>
    );
  }

  if (loadState === 'error') {
    return (
      <div className="exec-snapshot-canvas__error" role="alert">
        {loadError ?? 'Failed to load workflow layout.'}
      </div>
    );
  }

  if (loadState === 'ok' && nodes.length === 0) {
    return (
      <div className="exec-snapshot-canvas__empty" role="status">
        No nodes to display.
      </div>
    );
  }

  return (
    <div className="exec-snapshot-canvas-layout">
      <div className="exec-snapshot-canvas-main">
        <div className="exec-snapshot-canvas-wrap">
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onNodeClick={onNodeClick}
            onPaneClick={onPaneClick}
            nodeTypes={nodeTypes}
            nodesDraggable={false}
            nodesConnectable={false}
            elementsSelectable
            panOnScroll
            zoomOnScroll
            minZoom={0.2}
            maxZoom={1.5}
            proOptions={{ hideAttribution: true }}
          >
            <FitViewWhenNodesReady nodeCount={nodes.length} />
            <Background variant={BackgroundVariant.Dots} gap={16} size={1} />
            <Controls showInteractive={false} />
            <MiniMap nodeColor={minimapNodeColor} pannable zoomable />
          </ReactFlow>
        </div>
        {!selectedNodeId && (
          <p className="exec-snapshot-canvas-hint">
            Click a node to view full execution details (stdout, stderr, logs, variables, files).
          </p>
        )}
      </div>

      {selectedNodeId && (
        <div className="exec-snapshot-canvas-detail">
          <NodeResultPanel
            nodeName={selectedLabel}
            result={panelResult ?? { ...EMPTY_NODE_RESULT }}
            status={panelStatus}
            embedded
            onClose={closePanel}
          />
          {panelResult && <SnapshotNodeExtraDetails result={panelResult} />}
        </div>
      )}
    </div>
  );
}
