/**
 * 循环节点组件
 */
import React, { memo, useState, useRef, useEffect, useCallback } from 'react';

import { NODE_STATUS_ICONS, NODE_TYPE_ICONS, NODE_TYPES, UI_ICONS } from '@workspace/shared';
import { Handle, Position } from '@xyflow/react';

import {
  copyToClipboard,
  COPY_FEEDBACK_DURATION,
  COPY_ERROR_FEEDBACK_DURATION,
} from '../../utils/clipboard';
import { IMEAwareInput } from '../IMEAwareFields';

import type { TypedNodeData, LoopNodeConfig } from '../../types/workflow';
import type { NodeProps } from '@xyflow/react';
import '../../styles/LoopNode.css';

interface LoopNodeProps extends NodeProps {
  data: TypedNodeData<LoopNodeConfig> & {
    onShowResult?: (nodeId: string) => void;
    onLabelChange?: (nodeId: string, newLabel: string) => void;
  };
}

const LoopNode: React.FC<LoopNodeProps> = ({ id, data, selected }) => {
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
        return NODE_STATUS_ICONS.success;
      case 'error':
        return NODE_STATUS_ICONS.error;
      default:
        return NODE_TYPE_ICONS[NODE_TYPES.LOOP];
    }
  };

  const getStatusClass = (status?: string) => {
    switch (status) {
      case 'running':
        return 'loop-node-running';
      case 'success':
        return 'loop-node-success';
      case 'error':
        return 'loop-node-error';
      default:
        return 'loop-node-idle';
    }
  };

  // 获取循环描述
  const getLoopDescription = () => {
    if (!data.config) return 'Not configured';

    if (config.loopType === 'fixed') {
      return `Fixed ${config.maxIterations || 1} iterations`;
    } else if (config.loopType === 'condition') {
      return 'Condition loop';
    }
    return 'Not configured';
  };

  // 获取迭代进度
  const getIterationProgress = () => {
    if (data.currentIteration && data.maxIterations) {
      return `${data.currentIteration}/${data.maxIterations}`;
    } else if (data.currentIteration) {
      return `${data.currentIteration}`;
    }
    return null;
  };

  const iterationProgress = getIterationProgress();

  return (
    <div className={`loop-node ${getStatusClass(data.status)} ${selected ? 'selected' : ''}`}>
      {/* 输入连接点 */}
      <Handle type="target" position={Position.Top} className="node-handle" />

      {/* 节点头部 */}
      <div className="loop-node-header">
        <span className="loop-node-icon">{getStatusIcon(data.status)}</span>
        {isEditingLabel ? (
          <IMEAwareInput
            ref={labelInputRef}
            type="text"
            className="loop-node-title-input nodrag nopan"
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
            className="loop-node-title loop-node-title-editable nodrag nopan"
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
      <div className="loop-node-content">
        <div className="loop-node-info">
          <div className="info-item">
            <span className="info-label">Type:</span>
            <span className="info-value">{getLoopDescription()}</span>
          </div>

          {config?.iteratorVar && (
            <div className="info-item">
              <span className="info-label">Variable:</span>
              <span className="info-value">{config.iteratorVar}</span>
            </div>
          )}

          {config?.continueCondition && config.loopType === 'condition' && (
            <div className="info-item">
              <span className="info-label">Condition:</span>
              <span className="info-value" title="Condition loop">
                Custom condition
              </span>
            </div>
          )}
        </div>

        {/* 迭代进度 */}
        {iterationProgress && (
          <div className="loop-node-progress">
            <div className="progress-label">Iteration progress</div>
            <div className="progress-value">{iterationProgress}</div>
          </div>
        )}

        {/* 执行结果 */}
        {data.result && (
          <div className="loop-node-result">
            <div className={`result-badge ${data.result.success ? 'success' : 'error'}`}>
              {data.result.success ? 'Done' : 'Failed'}
            </div>
            {data.result.iterationResults && (
              <div className="iteration-summary">
                {data.result.iterationResults.length} iterations
              </div>
            )}
            {data.result.stderr && (
              <div className="error-message" title={data.result.stderr}>
                {data.result.stderr}
              </div>
            )}
          </div>
        )}
      </div>

      {/* 循环体输出（指向循环内部的节点） */}
      <Handle
        type="source"
        position={Position.Right}
        id="loop_body"
        className="node-handle handle-loop-body"
      />
      <div className="handle-label handle-label-body">Loop body</div>

      {/* 退出输出（循环结束后的节点） */}
      <Handle
        type="source"
        position={Position.Bottom}
        id="loop_exit"
        className="node-handle handle-loop-exit"
      />
      <div className="handle-label handle-label-exit">Exit</div>
    </div>
  );
};

export default memo(LoopNode);
