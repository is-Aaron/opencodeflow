/**
 * 自定义 OpenCode CLI 节点组件（opencodeCli 类型）
 */
import React, { memo, useState, useRef, useEffect, useCallback } from 'react';

import {
  CONTENT_BLOCK_ICONS,
  DEFAULT_MODEL,
  FILE_TYPE_ICONS,
  MISC_ICONS,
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

import type { TypedNodeData, OpenCodeCliNodeConfig } from '../../types/workflow';
import type { NodeProps } from '@xyflow/react';
import '../../styles/OpenCodeCliNode.css';

interface OpenCodeCliNodeProps extends NodeProps {
  data: TypedNodeData<OpenCodeCliNodeConfig> & {
    onShowResult?: (nodeId: string) => void;
    onLabelChange?: (nodeId: string, newLabel: string) => void;
    onEquipMcp?: (nodeId: string) => void;
    onEquipSkill?: (nodeId: string) => void;
  };
}

const OpenCodeCliNode: React.FC<OpenCodeCliNodeProps> = ({ id, data, selected }) => {
  const [showPreview, setShowPreview] = useState(false);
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
        return NODE_TYPE_ICONS[NODE_TYPES.OPENCODE_CLI];
    }
  };

  const getStatusClass = (status?: string) => {
    switch (status) {
      case 'running':
        return 'node-running';
      case 'success':
        return 'node-success';
      case 'error':
        return 'node-error';
      default:
        return 'node-idle';
    }
  };

  // 获取输出摘要（前50个字符）
  const getOutputSummary = () => {
    if (!data.result) return null;
    const text = data.result.stdout || data.result.stderr || '';
    if (!text) return null;
    return text.length > 50 ? `${text.substring(0, 50)}...` : text;
  };

  // 获取预览内容（前200个字符）
  const getPreviewContent = () => {
    if (!data.result) return '';
    const text = data.result.stdout || data.result.stderr || '';
    return text.length > 200 ? `${text.substring(0, 200)}...` : text;
  };

  const outputSummary = getOutputSummary();

  return (
    <div
      className={`opencode-cli-node ${getStatusClass(data.status)} ${selected ? 'selected' : ''}`}
      onMouseEnter={() => data.result && setShowPreview(true)}
      onMouseLeave={() => setShowPreview(false)}
    >
      {/* 输入连接点 */}
      <Handle type="target" position={Position.Top} className="node-handle" />

      {/* 节点头部 */}
      <div className="node-header">
        <span className="node-icon">{getStatusIcon(data.status)}</span>
        {isEditingLabel ? (
          <IMEAwareInput
            ref={labelInputRef}
            type="text"
            className="node-title-input nodrag nopan"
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
            className="node-title node-title-editable nodrag nopan"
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
      <div className="node-content">
        <div className="node-info">
          <div className="info-item">
            <span className="info-label">Prompt:</span>
            <span className="info-value" title={config.prompt}>
              {config.prompt.length > 40 ? `${config.prompt.substring(0, 40)}...` : config.prompt}
            </span>
          </div>

          <div className="info-item">
            <span className="info-label">Model:</span>
            <span className="info-value">{DEFAULT_MODEL}</span>
          </div>

          {config.fileReferences && config.fileReferences.length > 0 && (
            <div className="info-item">
              <span className="info-label">Files:</span>
              <span className="info-value">{config.fileReferences.length}</span>
            </div>
          )}

          {/* Equip tool buttons: MCP and Skills */}
          <div className="node-equip-tools nodrag nopan">
            <button
              type="button"
              className={`btn-equip-tool ${(config.mcpPluginIds?.length ?? 0) > 0 ? 'equipped' : ''}`}
              title="Equip MCP plugins"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                data.onEquipMcp?.(id);
              }}
            >
              <span className="btn-equip-icon">🔌</span>
              <span className="btn-equip-label">
                MCP{' '}
                {config.mcpPluginIds && config.mcpPluginIds.length > 0
                  ? `(${config.mcpPluginIds.length})`
                  : ''}
              </span>
            </button>
            <button
              type="button"
              className={`btn-equip-tool ${(config.skillReferences?.length ?? 0) > 0 ? 'equipped' : ''}`}
              title="Equip Skills"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                data.onEquipSkill?.(id);
              }}
            >
              <span className="btn-equip-icon">{FILE_TYPE_ICONS.skill}</span>
              <span className="btn-equip-label">
                Skills{' '}
                {config.skillReferences && config.skillReferences.length > 0
                  ? `(${config.skillReferences.length})`
                  : ''}
              </span>
            </button>
          </div>

          {config.sessionId && (
            <div className="info-item">
              <span className="info-label">Session:</span>
              <span className="info-value" title={config.sessionId}>
                {config.sessionId.substring(0, 8)}...
              </span>
            </div>
          )}

          {config.inheritSessionId && (
            <div className="info-item">
              <span className="info-label">Session:</span>
              <span className="info-value" title="Inherit upstream node's session ID">
                {UI_ICONS.inherit} Inherit
              </span>
            </div>
          )}
        </div>

        {/* 执行中状态显示 */}
        {data.status === 'running' && (
          <div className="node-result">
            <div className="result-summary">
              <span className="result-badge running">Running</span>
              {data.result?.stdout && (
                <span className="result-output-indicator" title="Has live output">
                  {CONTENT_BLOCK_ICONS.output} Outputting...
                </span>
              )}
            </div>

            {/* 输出摘要（如果有流式输出） */}
            {outputSummary && (
              <div className="result-output-summary" title={outputSummary}>
                Output: {outputSummary}
              </div>
            )}

            {/* 查看详情按钮 - 执行中也可以查看 */}
            <button
              className="btn-view-details nodrag nopan"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                data.onShowResult?.(id);
              }}
            >
              View details →
            </button>
          </div>
        )}

        {/* 执行结果摘要（已完成） */}
        {data.result && data.status !== 'running' && (
          <div className="node-result">
            <div className="result-summary">
              <span className={`result-badge ${data.status === 'success' ? 'success' : 'error'}`}>
                {data.status === 'success' ? 'Success' : 'Failed'}
              </span>
              {data.result.duration && (
                <span className="result-duration">{(data.result.duration / 1000).toFixed(1)}s</span>
              )}
              {data.result.sessionId && (
                <span className="result-session" title={`Session ID: ${data.result.sessionId}`}>
                  {MISC_ICONS.sessionLink} {data.result.sessionId.substring(0, 6)}
                </span>
              )}
            </div>

            {/* 输出摘要 */}
            {outputSummary && (
              <div className="result-output-summary" title={outputSummary}>
                Output: {outputSummary}
              </div>
            )}

            {/* 查看详情按钮 */}
            <button
              className="btn-view-details nodrag nopan"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                data.onShowResult?.(id);
              }}
            >
              View details →
            </button>
          </div>
        )}
      </div>

      {/* 悬浮预览 */}
      {showPreview && data.result && (data.result.stdout || data.result.stderr) && (
        <div className="node-preview-tooltip">
          <div className="preview-header">{FILE_TYPE_ICONS.file} Output preview</div>
          <div className="preview-content">{getPreviewContent()}</div>
          <div className="preview-footer">Click "View details" for full output</div>
        </div>
      )}

      {/* 输出连接点 */}
      <Handle type="source" position={Position.Bottom} className="node-handle" />
    </div>
  );
};

export default memo(OpenCodeCliNode);
