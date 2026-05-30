/**
 * 节点结果面板变量组件
 * 展示 NodeExecutionResult.variables 中的变量数据
 */
import React, { useMemo, useState, useCallback } from 'react';

import { SECTION_ICONS, UI_ICONS } from '@workspace/shared';

import { useCopy } from '../hooks/useCopy';
import '../styles/Variables.css';

interface NodeResultPanelVariablesProps {
  variables: Record<string, unknown>;
}

const formatValue = (value: unknown): string => {
  if (value === null) return 'null';
  if (value === undefined) return 'undefined';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return JSON.stringify(value, null, 2);
};

const isComplexValue = (value: unknown): boolean => {
  return typeof value === 'object' && value !== null;
};

const getTypeLabel = (value: unknown): string => {
  if (value === null) return 'null';
  if (value === undefined) return 'undefined';
  if (Array.isArray(value)) return `array[${value.length}]`;
  if (typeof value === 'object') return 'object';
  return typeof value;
};

export const NodeResultPanelVariables: React.FC<NodeResultPanelVariablesProps> = ({
  variables,
}) => {
  const { copy, copySuccess } = useCopy();
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(new Set());

  const entries = useMemo(() => Object.entries(variables), [variables]);

  const toggleExpand = useCallback((key: string) => {
    setExpandedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  }, []);

  const handleCopyAll = useCallback(() => {
    copy(JSON.stringify(variables, null, 2), 'variables');
  }, [copy, variables]);

  if (entries.length === 0) return null;

  return (
    <div className="content-section" role="region" aria-label="Execution variables">
      <div className="section-header">
        <div className="section-title">
          <span className="section-icon" aria-hidden="true">
            {SECTION_ICONS.variables}
          </span>
          <h3>Variables</h3>
          <span className="section-badge" aria-label={`${entries.length} variables`}>
            {entries.length}
          </span>
        </div>
        <button
          className={`btn-copy ${copySuccess === 'variables' ? 'copied' : ''}`}
          onClick={handleCopyAll}
          type="button"
          aria-label={copySuccess === 'variables' ? 'Copied' : 'Copy all variables'}
        >
          {copySuccess === 'variables' ? `${UI_ICONS.copied} Copied` : `${UI_ICONS.copy} Copy`}
        </button>
      </div>
      <div className="variables-list" role="list">
        {entries.map(([key, value]) => {
          const complex = isComplexValue(value);
          const expanded = expandedKeys.has(key);

          return (
            <div key={key} className="variable-item" role="listitem">
              <div
                className={`variable-header ${complex ? 'expandable' : ''}`}
                onClick={() => complex && toggleExpand(key)}
              >
                {complex && (
                  <span className="variable-expand-icon" aria-hidden="true">
                    {expanded ? UI_ICONS.expandDown : UI_ICONS.expandRight}
                  </span>
                )}
                <span className="variable-key">{key}</span>
                <span className="variable-type">{getTypeLabel(value)}</span>
                {!complex && (
                  <span className="variable-value-inline" title={formatValue(value)}>
                    {formatValue(value)}
                  </span>
                )}
              </div>
              {complex && expanded && (
                <pre className="variable-value-block">{formatValue(value)}</pre>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
