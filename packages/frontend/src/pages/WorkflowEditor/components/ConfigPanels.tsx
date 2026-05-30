/**
 * 配置面板管理组件
 * 根据节点类型渲染对应的配置面板
 */

import React from 'react';

import ConditionConfigPanel from '../../../components/workflow/ConditionConfigPanel';
import LoopConfigPanel from '../../../components/workflow/LoopConfigPanel';
import NodeConfigPanel from '../../../components/workflow/NodeConfigPanel';

import type {
  WorkflowNode,
  NodeType,
  OpenCodeCliNode,
  ConditionNode,
  LoopNode,
} from '../../../types/workflow';
import type { ExecutionContainer } from '@workspace/shared/workflow';

interface ConfigPanelsProps {
  isOpen: boolean;
  node: WorkflowNode | null;
  nodeType: NodeType | null;
  /** Focus section: 'mcp' | 'skills' when opened from node equip buttons, only show that edit area */
  configPanelFocus?: 'mcp' | 'skills' | null;
  /** 画布左侧执行容器列表，用于 OpenCode CLI 节点执行空间选择 */
  executionContainers?: ExecutionContainer[];
  onSave: (node: WorkflowNode) => void;
  onClose: () => void;
}

const ConfigPanels: React.FC<ConfigPanelsProps> = ({
  isOpen,
  node,
  nodeType,
  configPanelFocus = null,
  executionContainers = [],
  onSave,
  onClose,
}) => {
  if (!isOpen || !node || !nodeType) return null;

  switch (nodeType) {
    case 'opencodeCli':
      return (
        <NodeConfigPanel
          node={node as OpenCodeCliNode}
          focusSection={configPanelFocus ?? undefined}
          executionContainers={executionContainers}
          onSave={onSave}
          onCancel={onClose}
        />
      );
    case 'condition':
      return (
        <ConditionConfigPanel node={node as ConditionNode} onSave={onSave} onCancel={onClose} />
      );
    case 'loop':
      return <LoopConfigPanel node={node as LoopNode} onSave={onSave} onCancel={onClose} />;
    default:
      return null;
  }
};

export default ConfigPanels;
