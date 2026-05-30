/**
 * 节点类型选择器组件
 * 显示可用的节点类型供用户选择
 */

import React from 'react';

import { NODE_TYPES, NODE_TYPE_ICONS, UI_ICONS } from '@workspace/shared';

import type { NodeType } from '../../../types/workflow';

interface NodeTypeSelectorProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectType: (type: NodeType) => void;
}

const NODE_TYPE_OPTIONS: Array<{
  type: NodeType;
  name: string;
  description: string;
}> = [
  {
    type: NODE_TYPES.OPENCODE_CLI as NodeType,
    name: 'OpenCode CLI node',
    description: 'Execute OpenCode CLI tasks',
  },
  {
    type: NODE_TYPES.CONDITION as NodeType,
    name: 'Condition node',
    description: 'Branch execution based on conditions',
  },
  {
    type: NODE_TYPES.LOOP as NodeType,
    name: 'Loop node',
    description: 'Repeat tasks',
  },
  {
    type: NODE_TYPES.START as NodeType,
    name: 'Start node',
    description: 'Mark workflow entry point',
  },
];

const NodeTypeSelector: React.FC<NodeTypeSelectorProps> = ({ isOpen, onClose, onSelectType }) => {
  if (!isOpen) return null;

  const handleSelect = (type: NodeType) => {
    onSelectType(type);
    onClose();
  };

  return (
    <div className="node-type-selector-modal">
      <div className="modal-overlay" onClick={onClose}></div>
      <div className="modal-content">
        <div className="modal-header">
          <h2>Select node type</h2>
          <button className="btn-close" onClick={onClose}>
            {UI_ICONS.remove}
          </button>
        </div>
        <div className="modal-body">
          <div className="node-type-grid">
            {NODE_TYPE_OPTIONS.map((nodeType) => (
              <button
                key={nodeType.type}
                className="node-type-card"
                onClick={() => handleSelect(nodeType.type)}
              >
                <span className="node-type-icon">{NODE_TYPE_ICONS[nodeType.type]}</span>
                <span className="node-type-name">{nodeType.name}</span>
                <span className="node-type-desc">{nodeType.description}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default NodeTypeSelector;
