/**
 * React Flow 内部辅助组件：选区同步、新增节点视口中央坐标
 * 从 WorkflowEditorPage 抽出，保持行为不变。
 */

import { useCallback, useEffect, useRef, type RefObject, type MutableRefObject } from 'react';

import { useOnSelectionChange, useReactFlow } from '@xyflow/react';

import type { NodeData } from '../../types/workflow';
import type { Node } from '@xyflow/react';

export type GetCenterPositionFn = (() => { x: number; y: number } | null) | null;

/**
 * React Flow 官方 useOnSelectionChange 需在 ReactFlow 内部调用，用于同步选中节点到父组件
 * 使用 useRef 保持 onChange 引用稳定，避免 useOnSelectionChange 内部重复订阅
 */
export function SelectionSync({
  onSelectionChange,
}: {
  onSelectionChange: (nodes: Node<NodeData>[]) => void;
}) {
  const onSelectionChangeRef = useRef(onSelectionChange);
  onSelectionChangeRef.current = onSelectionChange;

  useOnSelectionChange({
    onChange: useCallback(({ nodes: selected }) => {
      onSelectionChangeRef.current(selected as Node<NodeData>[]);
    }, []),
  });
  return null;
}

/**
 * 在 ReactFlow 内部注册「视口中央」坐标获取函数，供新增节点时使用
 */
export function AddNodeCenterUpdater({
  containerRef,
  getCenterRef,
}: {
  containerRef: RefObject<HTMLDivElement | null>;
  getCenterRef: MutableRefObject<GetCenterPositionFn>;
}) {
  const { screenToFlowPosition } = useReactFlow();
  useEffect(() => {
    const NODE_CENTER_OFFSET = { x: -120, y: -30 };
    getCenterRef.current = () => {
      const el = containerRef.current;
      if (!el) return null;
      const rect = el.getBoundingClientRect();
      const center = screenToFlowPosition({
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
      });
      return {
        x: center.x + NODE_CENTER_OFFSET.x,
        y: center.y + NODE_CENTER_OFFSET.y,
      };
    };
    return () => {
      getCenterRef.current = null;
    };
  }, [screenToFlowPosition, containerRef]);
  return null;
}
