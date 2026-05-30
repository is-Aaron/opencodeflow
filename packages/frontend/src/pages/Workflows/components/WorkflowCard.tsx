/**
 * 工作流卡片组件
 */

import React from 'react';

import { formatRelativeTime } from '../utils';

import type { WorkflowSummary } from '../../../services/workflowApi';

export interface WorkflowCardProps {
  workflow: WorkflowSummary;
  selected?: boolean;
  onSelect?: (id: string, checked: boolean) => void;
  onOpen: (id: string) => void;
  onViewDetail: (id: string) => void;
  onDelete: (id: string) => void;
}

function handleActivateKey(e: React.KeyboardEvent, handler: () => void) {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    handler();
  }
}

export const WorkflowCard: React.FC<WorkflowCardProps> = ({
  workflow,
  selected = false,
  onSelect,
  onOpen,
  onViewDetail,
  onDelete,
}) => {
  const handleCheckboxChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    e.stopPropagation();
    onSelect?.(workflow.id, e.target.checked);
  };

  const handleCheckboxClick = (e: React.MouseEvent) => {
    e.stopPropagation();
  };

  const handleCheckboxKeyDown = (e: React.KeyboardEvent) => {
    e.stopPropagation();
  };

  return (
    <div
      className={`wf-card ${selected ? 'wf-card--selected' : ''}`}
      onClick={() => onOpen(workflow.id)}
      onKeyDown={(e) => handleActivateKey(e, () => onOpen(workflow.id))}
      tabIndex={0}
      role="button"
      aria-label={`Open workflow: ${workflow.name}`}
    >
      <div className="wf-card__header">
        {onSelect && (
          <input
            type="checkbox"
            className="wf-card__checkbox"
            checked={selected}
            onChange={handleCheckboxChange}
            onClick={handleCheckboxClick}
            onKeyDown={handleCheckboxKeyDown}
            aria-label={`Select ${workflow.name}`}
          />
        )}
        <h3 className="wf-card__name">{workflow.name}</h3>
        <button
          type="button"
          className="wf-card__delete"
          onClick={(e) => {
            e.stopPropagation();
            onDelete(workflow.id);
          }}
          title="Delete"
          aria-label={`Delete ${workflow.name}`}
        >
          &times;
        </button>
      </div>
      <p className="wf-card__desc">{workflow.description || 'No description'}</p>
      <div className="wf-card__meta">
        <span>{workflow.nodeCount} nodes</span>
        <span>{formatRelativeTime(workflow.updatedAt)}</span>
      </div>
      <div
        className="wf-card__actions"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          className="wf-btn"
          onClick={(e) => {
            e.stopPropagation();
            onViewDetail(workflow.id);
          }}
        >
          View details
        </button>
      </div>
    </div>
  );
};
