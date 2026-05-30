/**
 * 节点搜索 Hook
 * 提供工作流节点搜索功能
 */

import { useState, useCallback, useMemo } from 'react';

import type { NodeData, NodeType } from '../../../types/workflow';
import type { Node } from '@xyflow/react';

/**
 * 搜索结果
 */
interface SearchResult {
  /** 节点 */
  node: Node<NodeData>;
  /** 匹配的字段 */
  matchedField: 'label' | 'type' | 'config';
  /** 匹配的文本 */
  matchedText: string;
  /** 匹配分数（用于排序） */
  score: number;
}

/**
 * 搜索选项
 */
interface SearchOptions {
  /** 是否区分大小写 */
  caseSensitive?: boolean;
  /** 是否搜索配置内容 */
  searchConfig?: boolean;
  /** 节点类型过滤 */
  typeFilter?: NodeType[];
  /** 最大结果数 */
  maxResults?: number;
}

/**
 * 节点搜索 Hook 返回类型
 */
interface UseNodeSearchReturn {
  /** 搜索关键词 */
  searchQuery: string;
  /** 设置搜索关键词 */
  setSearchQuery: (query: string) => void;
  /** 搜索结果 */
  results: SearchResult[];
  /** 当前选中的结果索引 */
  selectedIndex: number;
  /** 选择下一个结果 */
  selectNext: () => void;
  /** 选择上一个结果 */
  selectPrev: () => void;
  /** 获取选中的节点 */
  getSelectedNode: () => Node<NodeData> | null;
  /** 清除搜索 */
  clearSearch: () => void;
  /** 是否正在搜索 */
  isSearching: boolean;
  /** 搜索结果数量 */
  resultCount: number;
}

/**
 * 默认搜索选项
 */
const DEFAULT_OPTIONS: Required<SearchOptions> = {
  caseSensitive: false,
  searchConfig: true,
  typeFilter: [],
  maxResults: 50,
};

/**
 * 计算匹配分数
 */
function calculateScore(text: string, query: string, field: SearchResult['matchedField']): number {
  const normalizedText = text.toLowerCase();
  const normalizedQuery = query.toLowerCase();

  // 完全匹配得分最高
  if (normalizedText === normalizedQuery) {
    return 100;
  }

  // 开头匹配
  if (normalizedText.startsWith(normalizedQuery)) {
    return 80;
  }

  // 包含匹配
  if (normalizedText.includes(normalizedQuery)) {
    // 字段权重
    const fieldWeight = field === 'label' ? 1.5 : field === 'type' ? 1.2 : 1.0;
    return 50 * fieldWeight;
  }

  return 0;
}

/**
 * 搜索配置对象中的文本
 */
function searchInConfig(config: unknown, query: string): string | null {
  if (!config || typeof config !== 'object') {
    return null;
  }

  const normalizedQuery = query.toLowerCase();

  const searchObject = (obj: Record<string, unknown>): string | null => {
    for (const [, value] of Object.entries(obj)) {
      if (typeof value === 'string' && value.toLowerCase().includes(normalizedQuery)) {
        return value;
      }
      if (typeof value === 'object' && value !== null) {
        const result = searchObject(value as Record<string, unknown>);
        if (result) return result;
      }
    }
    return null;
  };

  return searchObject(config as Record<string, unknown>);
}

/**
 * 节点搜索 Hook
 */
export function useNodeSearch(
  nodes: Node<NodeData>[],
  options: SearchOptions = {}
): UseNodeSearchReturn {
  const mergedOptions = { ...DEFAULT_OPTIONS, ...options };

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);

  /**
   * 执行搜索
   */
  const results = useMemo((): SearchResult[] => {
    if (!searchQuery.trim()) {
      return [];
    }

    const query = mergedOptions.caseSensitive ? searchQuery : searchQuery.toLowerCase();

    const searchResults: SearchResult[] = [];

    for (const node of nodes) {
      // 类型过滤
      if (mergedOptions.typeFilter.length > 0) {
        const nodeType = node.type as NodeType;
        if (!mergedOptions.typeFilter.includes(nodeType)) {
          continue;
        }
      }

      // 搜索标签
      const label = node.data.label || '';
      const normalizedLabel = mergedOptions.caseSensitive ? label : label.toLowerCase();

      if (normalizedLabel.includes(query)) {
        searchResults.push({
          node,
          matchedField: 'label',
          matchedText: label,
          score: calculateScore(label, searchQuery, 'label'),
        });
        continue;
      }

      // 搜索类型
      const type = node.type || '';
      const normalizedType = mergedOptions.caseSensitive ? type : type.toLowerCase();

      if (normalizedType.includes(query)) {
        searchResults.push({
          node,
          matchedField: 'type',
          matchedText: type,
          score: calculateScore(type, searchQuery, 'type'),
        });
        continue;
      }

      // 搜索配置
      if (mergedOptions.searchConfig && node.data.config) {
        const configMatch = searchInConfig(node.data.config, searchQuery);
        if (configMatch) {
          searchResults.push({
            node,
            matchedField: 'config',
            matchedText: configMatch,
            score: calculateScore(configMatch, searchQuery, 'config'),
          });
        }
      }
    }

    // 按分数排序并限制数量
    return searchResults.sort((a, b) => b.score - a.score).slice(0, mergedOptions.maxResults);
  }, [nodes, searchQuery, mergedOptions]);

  /**
   * 选择下一个结果
   */
  const selectNext = useCallback(() => {
    if (results.length === 0) return;
    setSelectedIndex((prev) => (prev + 1) % results.length);
  }, [results.length]);

  /**
   * 选择上一个结果
   */
  const selectPrev = useCallback(() => {
    if (results.length === 0) return;
    setSelectedIndex((prev) => (prev - 1 + results.length) % results.length);
  }, [results.length]);

  /**
   * 获取选中的节点
   */
  const getSelectedNode = useCallback((): Node<NodeData> | null => {
    if (results.length === 0 || selectedIndex >= results.length) {
      return null;
    }
    return results[selectedIndex]?.node ?? null;
  }, [results, selectedIndex]);

  /**
   * 清除搜索
   */
  const clearSearch = useCallback(() => {
    setSearchQuery('');
    setSelectedIndex(0);
  }, []);

  // 当结果变化时，确保选中索引有效
  if (selectedIndex >= results.length && results.length > 0) {
    setSelectedIndex(0);
  }

  return {
    searchQuery,
    setSearchQuery,
    results,
    selectedIndex,
    selectNext,
    selectPrev,
    getSelectedNode,
    clearSearch,
    isSearching: searchQuery.trim().length > 0,
    resultCount: results.length,
  };
}

/**
 * 高亮匹配文本
 */
export function highlightMatch(text: string, query: string): string {
  if (!query) return text;

  const regex = new RegExp(`(${query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
  return text.replace(regex, '<mark>$1</mark>');
}
