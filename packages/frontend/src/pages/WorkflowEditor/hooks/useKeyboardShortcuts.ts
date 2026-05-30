/**
 * 键盘快捷键 Hook
 * 为工作流编辑器提供键盘快捷键支持
 */

import { useEffect, useCallback, useRef } from 'react';

/**
 * 快捷键定义
 */
interface ShortcutDefinition {
  /** 快捷键组合（如 'ctrl+z', 'cmd+shift+s'） */
  keys: string | string[];
  /** 回调函数 */
  handler: (event: KeyboardEvent) => void;
  /** 描述 */
  description: string;
  /** 是否在输入框中也生效 */
  enableInInput?: boolean;
  /** 是否阻止默认行为 */
  preventDefault?: boolean;
}

/**
 * 快捷键配置
 */
interface ShortcutsConfig {
  /** 是否启用快捷键 */
  enabled: boolean;
  /** 快捷键定义 */
  shortcuts: ShortcutDefinition[];
}

/**
 * 快捷键 Hook 返回类型
 */
interface UseKeyboardShortcutsReturn {
  /** 获取所有快捷键定义 */
  getShortcuts: () => ShortcutDefinition[];
  /** 启用/禁用快捷键 */
  setEnabled: (enabled: boolean) => void;
  /** 是否启用 */
  isEnabled: boolean;
}

/**
 * 解析快捷键字符串
 */
function parseShortcut(shortcut: string): {
  ctrl: boolean;
  alt: boolean;
  shift: boolean;
  meta: boolean;
  key: string;
} {
  const parts = shortcut.toLowerCase().split('+');
  const key = parts[parts.length - 1] ?? '';

  return {
    ctrl: parts.includes('ctrl') || parts.includes('control'),
    alt: parts.includes('alt') || parts.includes('option'),
    shift: parts.includes('shift'),
    meta: parts.includes('meta') || parts.includes('cmd') || parts.includes('command'),
    key,
  };
}

/**
 * 检查事件是否匹配快捷键
 */
function matchesShortcut(event: KeyboardEvent, shortcut: string): boolean {
  const parsed = parseShortcut(shortcut);
  const eventKey = event.key.toLowerCase();

  // 支持 macOS 的 Command 键
  const isMac = navigator.platform.toUpperCase().indexOf('MAC') >= 0;
  const ctrlOrMeta = isMac ? event.metaKey : event.ctrlKey;

  // 如果快捷键需要 ctrl，在 Mac 上使用 meta
  const ctrlMatch = parsed.ctrl ? ctrlOrMeta : !event.ctrlKey;
  const metaMatch = parsed.meta ? event.metaKey : isMac ? true : !event.metaKey;

  return (
    ctrlMatch &&
    metaMatch &&
    parsed.alt === event.altKey &&
    parsed.shift === event.shiftKey &&
    parsed.key === eventKey
  );
}

/**
 * 检查是否在输入元素中
 */
function isInputElement(target: EventTarget | null): boolean {
  if (!target || !(target instanceof HTMLElement)) {
    return false;
  }

  const tagName = target.tagName.toLowerCase();
  return (
    tagName === 'input' ||
    tagName === 'textarea' ||
    tagName === 'select' ||
    target.isContentEditable
  );
}

/**
 * 键盘快捷键 Hook
 */
export function useKeyboardShortcuts(config: ShortcutsConfig): UseKeyboardShortcutsReturn {
  const enabledRef = useRef(config.enabled);
  const shortcutsRef = useRef(config.shortcuts);

  // 更新 ref
  useEffect(() => {
    enabledRef.current = config.enabled;
    shortcutsRef.current = config.shortcuts;
  }, [config.enabled, config.shortcuts]);

  // 处理键盘事件
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!enabledRef.current) return;

      // 检查是否在输入元素中
      const inInput = isInputElement(event.target);

      for (const shortcut of shortcutsRef.current) {
        // 如果在输入元素中且不允许，跳过
        if (inInput && !shortcut.enableInInput) {
          continue;
        }

        // 检查快捷键是否匹配
        const keys = Array.isArray(shortcut.keys) ? shortcut.keys : [shortcut.keys];
        const matches = keys.some((key) => matchesShortcut(event, key));

        if (matches) {
          if (shortcut.preventDefault !== false) {
            event.preventDefault();
          }
          shortcut.handler(event);
          break; // 只触发第一个匹配的快捷键
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const getShortcuts = useCallback(() => {
    return shortcutsRef.current;
  }, []);

  const setEnabled = useCallback((enabled: boolean) => {
    enabledRef.current = enabled;
  }, []);

  return {
    getShortcuts,
    setEnabled,
    isEnabled: enabledRef.current,
  };
}

/**
 * 创建工作流编辑器快捷键配置
 */
export function createWorkflowShortcuts(handlers: {
  onUndo?: () => void;
  onRedo?: () => void;
  onSave?: () => void;
  onDelete?: () => void;
  onSelectAll?: () => void;
  onEscape?: () => void;
  onCopy?: () => void;
  onPaste?: () => void;
  onCut?: () => void;
  onDuplicate?: () => void;
  onZoomIn?: () => void;
  onZoomOut?: () => void;
  onZoomReset?: () => void;
  onSearch?: () => void;
  onHelp?: () => void;
}): ShortcutDefinition[] {
  const shortcuts: ShortcutDefinition[] = [];

  if (handlers.onUndo) {
    shortcuts.push({
      keys: ['ctrl+z', 'cmd+z'],
      handler: handlers.onUndo,
      description: 'Undo',
    });
  }

  if (handlers.onRedo) {
    shortcuts.push({
      keys: ['ctrl+shift+z', 'cmd+shift+z', 'ctrl+y'],
      handler: handlers.onRedo,
      description: 'Redo',
    });
  }

  if (handlers.onSave) {
    shortcuts.push({
      keys: ['ctrl+s', 'cmd+s'],
      handler: handlers.onSave,
      description: 'Save',
    });
  }

  if (handlers.onDelete) {
    shortcuts.push({
      keys: ['delete', 'backspace'],
      handler: handlers.onDelete,
      description: 'Delete selected',
    });
  }

  if (handlers.onSelectAll) {
    shortcuts.push({
      keys: ['ctrl+a', 'cmd+a'],
      handler: handlers.onSelectAll,
      description: 'Select all',
    });
  }

  if (handlers.onEscape) {
    shortcuts.push({
      keys: 'escape',
      handler: handlers.onEscape,
      description: 'Cancel/Close',
      enableInInput: true,
    });
  }

  if (handlers.onCopy) {
    shortcuts.push({
      keys: ['ctrl+c', 'cmd+c'],
      handler: handlers.onCopy,
      description: 'Copy',
    });
  }

  if (handlers.onPaste) {
    shortcuts.push({
      keys: ['ctrl+v', 'cmd+v'],
      handler: handlers.onPaste,
      description: 'Paste',
    });
  }

  if (handlers.onCut) {
    shortcuts.push({
      keys: ['ctrl+x', 'cmd+x'],
      handler: handlers.onCut,
      description: 'Cut',
    });
  }

  if (handlers.onDuplicate) {
    shortcuts.push({
      keys: ['ctrl+d', 'cmd+d'],
      handler: handlers.onDuplicate,
      description: 'Duplicate node',
    });
  }

  if (handlers.onZoomIn) {
    shortcuts.push({
      keys: ['ctrl+=', 'cmd+=', 'ctrl++', 'cmd++'],
      handler: handlers.onZoomIn,
      description: 'Zoom in',
    });
  }

  if (handlers.onZoomOut) {
    shortcuts.push({
      keys: ['ctrl+-', 'cmd+-'],
      handler: handlers.onZoomOut,
      description: 'Zoom out',
    });
  }

  if (handlers.onZoomReset) {
    shortcuts.push({
      keys: ['ctrl+0', 'cmd+0'],
      handler: handlers.onZoomReset,
      description: 'Reset zoom',
    });
  }

  if (handlers.onSearch) {
    shortcuts.push({
      keys: ['ctrl+f', 'cmd+f', 'ctrl+k', 'cmd+k'],
      handler: handlers.onSearch,
      description: 'Search nodes',
    });
  }

  if (handlers.onHelp) {
    shortcuts.push({
      keys: ['ctrl+/', 'cmd+/', 'f1'],
      handler: handlers.onHelp,
      description: 'Show shortcut help',
    });
  }

  return shortcuts;
}

/**
 * 格式化快捷键显示
 */
export function formatShortcut(shortcut: string): string {
  const isMac =
    typeof navigator !== 'undefined' && navigator.platform.toUpperCase().indexOf('MAC') >= 0;

  return shortcut
    .replace(/ctrl/gi, isMac ? '⌃' : 'Ctrl')
    .replace(/cmd|command|meta/gi, '⌘')
    .replace(/alt|option/gi, isMac ? '⌥' : 'Alt')
    .replace(/shift/gi, isMac ? '⇧' : 'Shift')
    .replace(/\+/g, isMac ? '' : '+')
    .replace(/escape/gi, 'Esc')
    .replace(/delete/gi, 'Del')
    .replace(/backspace/gi, '⌫');
}
