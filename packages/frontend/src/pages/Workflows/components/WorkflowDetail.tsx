/**
 * 工作流详情组件
 */

import React from 'react';

import { FALLBACK_NODE_ICON, NODE_TYPE_ICONS } from '@workspace/shared';

import { formatDateTime, getNodeTypeLabel } from '../utils';

import type { StoredWorkflow } from '@workspace/shared/workflow';

export interface WorkflowDetailProps {
  workflow: StoredWorkflow;
  onBack: () => void;
  onOpen: (id: string) => void;
  onDelete: (id: string) => void;
}

export const WorkflowDetail: React.FC<WorkflowDetailProps> = ({
  workflow: w,
  onBack,
  onOpen,
  onDelete,
}) => {
  const { id, workflow, publishedAt, updatedAt } = w;

  return (
    <div className="wf-detail">
      <div className="wf-detail__header">
        <button type="button" className="wf-detail__back-btn" onClick={onBack}>
          &larr; Back to list
        </button>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button type="button" className="wf-btn wf-btn--primary" onClick={() => onOpen(id)}>
            Open in editor
          </button>
          <button type="button" className="wf-btn wf-btn--danger" onClick={() => onDelete(id)}>
            Delete workflow
          </button>
        </div>
      </div>

      <div className="wf-detail__info">
        <h2>{workflow.name}</h2>
        <p className="wf-detail__desc">{workflow.description || 'No description'}</p>
        <div className="wf-detail__meta">
          <span>Published: {formatDateTime(publishedAt)}</span>
          <span>Updated: {formatDateTime(updatedAt)}</span>
          <span>{workflow.nodes.length} nodes</span>
        </div>
      </div>

      <div className="wf-detail__section">
        <h3>Node list</h3>
        <div className="wf-detail__node-list">
          {workflow.nodes.length === 0 ? (
            <p className="wf-detail__muted">No nodes</p>
          ) : (
            workflow.nodes.map((node, idx) => (
              <div key={node.id} className="wf-detail__node-item">
                <span className="wf-detail__node-icon" aria-hidden="true">
                  {NODE_TYPE_ICONS[node.type] ?? FALLBACK_NODE_ICON}
                </span>
                <div className="wf-detail__node-content">
                  <div className="wf-detail__node-name">{node.name || `Node ${idx + 1}`}</div>
                  <div className="wf-detail__node-type">{getNodeTypeLabel(node.type)}</div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {workflow.edges.length > 0 && (
        <div className="wf-detail__section">
          <h3>Connections</h3>
          <p className="wf-detail__muted">{workflow.edges.length} edges</p>
        </div>
      )}
    </div>
  );
};
