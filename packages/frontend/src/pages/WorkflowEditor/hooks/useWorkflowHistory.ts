/**
 * 工作流历史管理 Hook
 * 提供撤销/重做功能
 */

import { useState, useCallback, useRef } from 'react';

import type { NodeData } from '../../../types/workflow';
import type { Node, Edge } from '@xyflow/react';

/**
 * 历史快照附加元数据（用于保存 nodes/edges 之外的辅助状态，如 currentWorkflow）
 */
export type HistoryMetadata = Record<string, unknown>;

/**
 * 历史状态快照
 */
interface HistoryState {
  nodes: Node<NodeData>[];
  edges: Edge[];
  timestamp: number;
  /** 附加元数据，undo/redo 时原样返回，供调用方恢复辅助状态 */
  metadata?: HistoryMetadata;
}

/**
 * 历史管理配置
 */
interface HistoryConfig {
  /** 最大历史记录数量 */
  maxHistory: number;
  /** 防抖延迟（毫秒） */
  debounceMs: number;
}

/**
 * 历史管理 Hook 返回类型
 */
interface UseWorkflowHistoryReturn {
  /** 是否可以撤销 */
  canUndo: boolean;
  /** 是否可以重做 */
  canRedo: boolean;
  /** 撤销 */
  undo: () => HistoryState | null;
  /** 重做 */
  redo: () => HistoryState | null;
  /** 记录当前状态（带防抖，适合拖拽等高频操作） */
  recordState: (nodes: Node<NodeData>[], edges: Edge[]) => void;
  /** 立即记录当前状态（无防抖，适合合并/删除等一次性操作前的快照），可附带元数据 */
  recordImmediate: (nodes: Node<NodeData>[], edges: Edge[], metadata?: HistoryMetadata) => void;
  /** 清空历史 */
  clearHistory: () => void;
  /** 历史记录数量 */
  historyLength: number;
  /** 当前位置 */
  currentIndex: number;
}

const DEFAULT_CONFIG: HistoryConfig = {
  maxHistory: 50,
  debounceMs: 300,
};

/**
 * 工作流历史管理 Hook
 */
export function useWorkflowHistory(config: Partial<HistoryConfig> = {}): UseWorkflowHistoryReturn {
  const mergedConfig = { ...DEFAULT_CONFIG, ...config };

  // 历史栈
  const [history, setHistory] = useState<HistoryState[]>([]);
  // 当前位置（-1 表示在最新状态）
  const [currentIndex, setCurrentIndex] = useState(-1);

  // 防抖定时器
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // 上次记录的状态（用于比较）
  const lastState = useRef<string>('');

  /**
   * 计算状态哈希（用于检测变化）
   */
  const computeStateHash = useCallback((nodes: Node<NodeData>[], edges: Edge[]): string => {
    // 简单的哈希：节点和边的 ID 及位置
    const nodeHash = nodes.map((n) => `${n.id}:${n.position.x}:${n.position.y}`).join('|');
    const edgeHash = edges.map((e) => `${e.id}:${e.source}:${e.target}`).join('|');
    return `${nodeHash}::${edgeHash}`;
  }, []);

  /**
   * 记录状态到历史
   */
  const recordState = useCallback(
    (nodes: Node<NodeData>[], edges: Edge[]) => {
      // 清除之前的防抖定时器
      if (debounceTimer.current) {
        clearTimeout(debounceTimer.current);
      }

      // 使用防抖避免频繁记录
      debounceTimer.current = setTimeout(() => {
        const stateHash = computeStateHash(nodes, edges);

        // 如果状态没有变化，不记录
        if (stateHash === lastState.current) {
          return;
        }
        lastState.current = stateHash;

        const newState: HistoryState = {
          nodes: JSON.parse(JSON.stringify(nodes)), // 深拷贝
          edges: JSON.parse(JSON.stringify(edges)),
          timestamp: Date.now(),
        };

        setHistory((prevHistory) => {
          // 如果当前不在最新位置，删除后面的历史
          const newHistory =
            currentIndex === -1 ? [...prevHistory] : prevHistory.slice(0, currentIndex + 1);

          // 添加新状态
          newHistory.push(newState);

          // 限制历史数量
          if (newHistory.length > mergedConfig.maxHistory) {
            newHistory.shift();
          }

          return newHistory;
        });

        // 重置到最新位置
        setCurrentIndex(-1);
      }, mergedConfig.debounceMs);
    },
    [currentIndex, mergedConfig.maxHistory, mergedConfig.debounceMs, computeStateHash]
  );

  /**
   * 立即记录状态到历史（无防抖）
   * 用于合并导入、删除等需要精确快照的操作
   * @param metadata 可选附加元数据，undo/redo 时原样返回（如 { currentWorkflow }）
   */
  const recordImmediate = useCallback(
    (nodes: Node<NodeData>[], edges: Edge[], metadata?: HistoryMetadata) => {
      // 清除可能存在的防抖定时器
      if (debounceTimer.current) {
        clearTimeout(debounceTimer.current);
        debounceTimer.current = null;
      }

      const stateHash = computeStateHash(nodes, edges);
      if (stateHash === lastState.current) {
        return;
      }
      lastState.current = stateHash;

      const newState: HistoryState = {
        nodes: JSON.parse(JSON.stringify(nodes)),
        edges: JSON.parse(JSON.stringify(edges)),
        timestamp: Date.now(),
        ...(metadata !== undefined ? { metadata } : {}),
      };

      setHistory((prevHistory) => {
        const newHistory =
          currentIndex === -1 ? [...prevHistory] : prevHistory.slice(0, currentIndex + 1);

        newHistory.push(newState);

        if (newHistory.length > mergedConfig.maxHistory) {
          newHistory.shift();
        }

        return newHistory;
      });

      setCurrentIndex(-1);
    },
    [currentIndex, mergedConfig.maxHistory, computeStateHash]
  );

  /**
   * 撤销
   */
  const undo = useCallback((): HistoryState | null => {
    if (history.length === 0) return null;

    // 计算目标索引
    const targetIndex =
      currentIndex === -1
        ? history.length - 2 // 从最新状态后退一步
        : currentIndex - 1;

    if (targetIndex < 0) return null;

    setCurrentIndex(targetIndex);
    const state = history[targetIndex];
    if (!state) return null;
    lastState.current = computeStateHash(state.nodes, state.edges);

    return state;
  }, [history, currentIndex, computeStateHash]);

  /**
   * 重做
   */
  const redo = useCallback((): HistoryState | null => {
    if (currentIndex === -1 || currentIndex >= history.length - 1) {
      return null;
    }

    const targetIndex = currentIndex + 1;
    setCurrentIndex(targetIndex === history.length - 1 ? -1 : targetIndex);

    const state = history[targetIndex];
    if (!state) return null;
    lastState.current = computeStateHash(state.nodes, state.edges);

    return state;
  }, [history, currentIndex, computeStateHash]);

  /**
   * 清空历史
   */
  const clearHistory = useCallback(() => {
    setHistory([]);
    setCurrentIndex(-1);
    lastState.current = '';
  }, []);

  // 计算是否可以撤销/重做
  const effectiveIndex = currentIndex === -1 ? history.length - 1 : currentIndex;
  const canUndo = effectiveIndex > 0;
  const canRedo = currentIndex !== -1 && currentIndex < history.length - 1;

  return {
    canUndo,
    canRedo,
    undo,
    redo,
    recordState,
    recordImmediate,
    clearHistory,
    historyLength: history.length,
    currentIndex: effectiveIndex,
  };
}
