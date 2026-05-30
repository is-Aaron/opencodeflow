/**
 * IME 输入法组合状态守卫 Hook
 *
 * 解决输入法（中文、日文、韩文等）与 Enter/Escape 等快捷键的冲突。
 * 参考：MDN composition events、W3C Input Events、社区实践
 *
 * 实现要点：
 * - 使用 compositionstart/compositionend 管理组合状态
 * - compositionend 后 100ms 内忽略 Enter，应对「compositionend 先于 keydown」的浏览器差异
 * - 同时检查 e.nativeEvent.isComposing 与自维护状态
 * - ignoreNextEnter 仅影响 Enter，方向键等可正常响应
 */

import type React from 'react';
import { useCallback, useEffect, useRef } from 'react';

export interface UseIMECompositionGuardOptions {
  /** compositionend 后忽略 Enter 的冷却时间（毫秒），默认 100 */
  cooldownMs?: number;
}

export interface UseIMECompositionGuardReturn {
  /** 组合事件处理器，用于 input/textarea（搜索框、新建文件夹等） */
  getHandlers: () => {
    onCompositionStart: () => void;
    onCompositionEnd: () => void;
  };
  /** 在 keydown 中调用，若返回 true 则应忽略该事件（让 IME 处理） */
  shouldIgnoreEvent: (e: React.KeyboardEvent) => boolean;
  /** 用于 document/window 级 keydown，接受原生 KeyboardEvent */
  shouldIgnoreNativeEvent: (e: KeyboardEvent) => boolean;
  /** 重置状态（如弹窗关闭时调用） */
  reset: () => void;
}

const DEFAULT_COOLDOWN_MS = 100;

export function useIMECompositionGuard(
  options: UseIMECompositionGuardOptions = {}
): UseIMECompositionGuardReturn {
  const { cooldownMs = DEFAULT_COOLDOWN_MS } = options;

  const isComposingRef = useRef(false);
  const ignoreNextEnterRef = useRef(false);
  const timerRef = useRef<number | null>(null);

  const scheduleCooldown = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
    }
    ignoreNextEnterRef.current = true;
    timerRef.current = window.setTimeout(() => {
      ignoreNextEnterRef.current = false;
      timerRef.current = null;
    }, cooldownMs);
  }, [cooldownMs]);

  const onCompositionStart = useCallback(() => {
    isComposingRef.current = true;
  }, []);

  const onCompositionEnd = useCallback(() => {
    isComposingRef.current = false;
    scheduleCooldown();
  }, [scheduleCooldown]);

  const getHandlers = useCallback(
    () => ({
      onCompositionStart,
      onCompositionEnd,
    }),
    [onCompositionStart, onCompositionEnd]
  );

  const shouldIgnoreEvent = useCallback((e: React.KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return true;
    const target = e.target as HTMLElement | null;
    const isInputFocused = target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA';
    if (!isInputFocused) return false;
    if (isComposingRef.current) return true;
    if (e.key === 'Enter' && ignoreNextEnterRef.current) return true;
    return false;
  }, []);

  const shouldIgnoreNativeEvent = useCallback((e: KeyboardEvent) => {
    if (e.isComposing) return true;
    const target = e.target as HTMLElement | null;
    const isInputFocused = target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA';
    if (!isInputFocused) return false;
    if (isComposingRef.current) return true;
    if (e.key === 'Enter' && ignoreNextEnterRef.current) return true;
    return false;
  }, []);

  const reset = useCallback(() => {
    isComposingRef.current = false;
    ignoreNextEnterRef.current = false;
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(
    () => () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    },
    []
  );

  return {
    getHandlers,
    shouldIgnoreEvent,
    shouldIgnoreNativeEvent,
    reset,
  };
}
