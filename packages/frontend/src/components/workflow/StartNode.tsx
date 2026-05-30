/**
 * 开始节点组件
 * 用于标记工作流的入口点
 */

import React, { memo, useState, useCallback, useRef, useEffect } from 'react';

import { NODE_TYPE_ICONS, NODE_TYPES, UI_ICONS } from '@workspace/shared';
import { Handle, Position, type NodeProps } from '@xyflow/react';

import {
  copyToClipboard,
  COPY_FEEDBACK_DURATION,
  COPY_ERROR_FEEDBACK_DURATION,
} from '../../utils/clipboard';
import { IMEAwareInput } from '../IMEAwareFields';

import type { NodeData } from '../../types/workflow';
import './StartNode.css';

/**
 * 开始节点 Props 接口
 */
interface StartNodeProps extends NodeProps {
  data: NodeData & {
    onLabelChange?: (nodeId: string, newLabel: string) => void;
  };
}

/**
 * 开始节点内部实现
 */
const StartNodeComponent: React.FC<StartNodeProps> = ({ id, data, selected }) => {
  const [showNodeId, setShowNodeId] = useState(false);
  const [copyStatus, setCopyStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [isEditingLabel, setIsEditingLabel] = useState(false);
  const [editLabelValue, setEditLabelValue] = useState('');
  const labelInputRef = useRef<HTMLInputElement>(null);
  const copyTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const startEditLabel = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      e.preventDefault();
      setEditLabelValue(data.label || 'Start');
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

  return (
    <div className={`start-node ${selected ? 'selected' : ''}`}>
      <div className="start-node-icon">{NODE_TYPE_ICONS[NODE_TYPES.START]}</div>
      {isEditingLabel ? (
        <IMEAwareInput
          ref={labelInputRef}
          type="text"
          className="start-node-label-input nodrag nopan"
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
        <div
          className="start-node-label start-node-label-editable nodrag nopan"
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
          {data.label || 'Start'}
        </div>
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
      <Handle type="source" position={Position.Right} id="output" style={{ background: '#555' }} />
    </div>
  );
};

/**
 * 使用 memo 包装以优化渲染性能
 * 只有当 props 变化时才重新渲染
 */
const StartNode = memo(StartNodeComponent) as React.FC<StartNodeProps>;
StartNode.displayName = 'StartNode';

export default StartNode;
