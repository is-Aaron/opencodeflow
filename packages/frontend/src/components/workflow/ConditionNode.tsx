/**
 * 条件节点组件
 */
import React, { memo, useState, useRef, useEffect, useCallback } from 'react';

import {
  CONDITION_RESULT_ICONS,
  NODE_STATUS_ICONS,
  NODE_TYPE_ICONS,
  NODE_TYPES,
  UI_ICONS,
} from '@workspace/shared';
import { Handle, Position } from '@xyflow/react';

import {
  copyToClipboard,
  COPY_FEEDBACK_DURATION,
  COPY_ERROR_FEEDBACK_DURATION,
} from '../../utils/clipboard';
import { IMEAwareInput } from '../IMEAwareFields';

import type { TypedNodeData, ConditionNodeConfig } from '../../types/workflow';
import type { NodeProps } from '@xyflow/react';
import '../../styles/ConditionNode.css';

interface ConditionNodeProps extends NodeProps {
  data: TypedNodeData<ConditionNodeConfig> & {
    onShowResult?: (nodeId: string) => void;
    onLabelChange?: (nodeId: string, newLabel: string) => void;
  };
}

const ConditionNode: React.FC<ConditionNodeProps> = ({ id, data, selected }) => {
  const [showNodeId, setShowNodeId] = useState(false);
  const [copyStatus, setCopyStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [isEditingLabel, setIsEditingLabel] = useState(false);
  const [editLabelValue, setEditLabelValue] = useState('');
  const labelInputRef = useRef<HTMLInputElement>(null);
  const copyTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const config = data.config;

  const startEditLabel = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      e.preventDefault();
      setEditLabelValue(data.label || '');
      setIsEditingLabel(true);
      setTimeout(() => labelInputRef.current?.select(), 0);
    },
    [data.label]
  );

  const commitLabelEdit = useCallback(() => {
    const trimmed = editLabelValue.trim();
    if (trimmed) {
      data.onLabelChange?.(id, trimmed);
    }
    setIsEditingLabel(false);
  }, [editLabelValue, id, data.onLabelChange]);

  const cancelLabelEdit = useCallback(() => {
    setIsEditingLabel(false);
  }, []);

  useEffect(() => {
    if (isEditingLabel) {
      labelInputRef.current?.focus();
    }
  }, [isEditingLabel]);

  useEffect(() => {
    return () => {
      if (copyTimeoutRef.current) clearTimeout(copyTimeoutRef.current);
    };
  }, []);

  // 复制节点ID到剪贴板
  const handleCopyNodeId = useCallback(
    (e: React.MouseEvent<HTMLSpanElement>) => {
      e.stopPropagation();
      if (copyTimeoutRef.current) {
        clearTimeout(copyTimeoutRef.current);
        copyTimeoutRef.current = null;
      }
      copyToClipboard(id)
        .then((ok) => {
          if (ok) {
            setCopyStatus('success');
            copyTimeoutRef.current = setTimeout(() => {
              setCopyStatus('idle');
              copyTimeoutRef.current = null;
            }, COPY_FEEDBACK_DURATION);
          } else {
            console.error('复制失败');
            setCopyStatus('error');
            copyTimeoutRef.current = setTimeout(() => {
              setCopyStatus('idle');
              copyTimeoutRef.current = null;
            }, COPY_ERROR_FEEDBACK_DURATION);
          }
        })
        .catch((err) => {
          console.error('复制失败:', err);
          setCopyStatus('error');
          copyTimeoutRef.current = setTimeout(() => {
            setCopyStatus('idle');
            copyTimeoutRef.current = null;
          }, COPY_ERROR_FEEDBACK_DURATION);
        });
    },
    [id]
  );

  const getStatusIcon = (status?: string) => {
    switch (status) {
      case 'running':
        return NODE_STATUS_ICONS.running;
      case 'success':
        return data.evaluationResult ? CONDITION_RESULT_ICONS.true : CONDITION_RESULT_ICONS.false;
      case 'error':
        return NODE_STATUS_ICONS.error;
      default:
        return NODE_TYPE_ICONS[NODE_TYPES.CONDITION];
    }
  };

  const getStatusClass = (status?: string) => {
    switch (status) {
      case 'running':
        return 'condition-node-running';
      case 'success':
        return data.evaluationResult ? 'condition-node-true' : 'condition-node-false';
      case 'error':
        return 'condition-node-error';
      default:
        return 'condition-node-idle';
    }
  };

  // 获取条件描述
  const getConditionDescription = () => {
    if (!config?.condition) return 'Not configured';

    const condition = config.condition;
    if (condition.mode === 'simple' && condition.simple) {
      const simple = condition.simple;
      return `${simple.field} ${simple.operator} ${simple.value}`;
    } else if (condition.mode === 'expression' && condition.expression) {
      return condition.expression.length > 50
        ? `${condition.expression.substring(0, 50)}...`
        : condition.expression;
    }
    return 'Not configured';
  };

  return (
    <div className={`condition-node ${getStatusClass(data.status)} ${selected ? 'selected' : ''}`}>
      {/* 输入连接点 */}
      <Handle type="target" position={Position.Top} className="node-handle" />

      {/* 节点头部 */}
      <div className="condition-node-header">
        <span className="condition-node-icon">{getStatusIcon(data.status)}</span>
        {isEditingLabel ? (
          <IMEAwareInput
            ref={labelInputRef}
            type="text"
            className="condition-node-title-input nodrag nopan"
            value={editLabelValue}
            onChange={(e) => setEditLabelValue(e.target.value)}
            onBlur={commitLabelEdit}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'Enter') commitLabelEdit();
              else if (e.key === 'Escape') cancelLabelEdit();
            }}
            onClick={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
          />
        ) : (
          <span
            className="condition-node-title condition-node-title-editable nodrag nopan"
            onClick={startEditLabel}
            onDoubleClick={(e) => e.stopPropagation()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                startEditLabel(e as unknown as React.MouseEvent);
              }
            }}
          >
            {data.label}
          </span>
        )}
        <span
          className={`node-id-badge nodrag nopan${copyStatus === 'success' ? ' copied' : ''}${copyStatus === 'error' ? ' copy-error' : ''}`}
          title={`Node ID: ${id}\nClick to copy`}
          onClick={handleCopyNodeId}
          onMouseEnter={() => setShowNodeId(true)}
          onMouseLeave={() => setShowNodeId(false)}
        >
          {copyStatus === 'success'
            ? `${UI_ICONS.copied} Copied`
            : copyStatus === 'error'
              ? `${UI_ICONS.remove} Failed`
              : `${UI_ICONS.nodeId}${showNodeId ? ` ${id.length > 12 ? `${id.substring(0, 12)}...` : id}` : ''}`}
        </span>
      </div>

      {/* 节点内容 */}
      <div className="condition-node-content">
        <div className="condition-node-info">
          <div className="info-item">
            <span className="info-label">Condition:</span>
            <span className="info-value" title={getConditionDescription()}>
              {getConditionDescription()}
            </span>
          </div>

          {config?.condition?.mode && (
            <div className="info-item">
              <span className="info-label">Mode:</span>
              <span className="info-value">
                {config.condition.mode === 'simple' ? 'Simple' : 'Expression'}
              </span>
            </div>
          )}

          {config?.description && (
            <div className="info-item">
              <span className="info-label">Description:</span>
              <span className="info-value">{config.description}</span>
            </div>
          )}
        </div>

        {/* 评估结果 */}
        {data.status === 'success' && data.evaluationResult !== undefined && (
          <div className="condition-node-result">
            <div
              className={`result-badge ${data.evaluationResult ? 'result-true' : 'result-false'}`}
            >
              {data.evaluationResult ? CONDITION_RESULT_ICONS.true : CONDITION_RESULT_ICONS.false}
            </div>
          </div>
        )}
      </div>

      {/* True 分支输出 */}
      <Handle
        type="source"
        position={Position.Bottom}
        id="true"
        className="node-handle handle-true"
        style={{ left: '30%' }}
      />
      <div className="branch-label branch-label-true">True</div>

      {/* False 分支输出 */}
      <Handle
        type="source"
        position={Position.Bottom}
        id="false"
        className="node-handle handle-false"
        style={{ left: '70%' }}
      />
      <div className="branch-label branch-label-false">False</div>
    </div>
  );
};

export default memo(ConditionNode);
