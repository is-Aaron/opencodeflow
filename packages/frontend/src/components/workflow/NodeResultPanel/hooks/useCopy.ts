/**
 * 复制到剪贴板的 Hook
 * 优化：使用 useRef 清理定时器，防止内存泄漏
 * 复用 utils/clipboard 的 copyToClipboard（execCommand 优先，兼容 iframe/webview）
 */
import { useState, useRef, useCallback, useEffect } from 'react';

import { copyToClipboard } from '../../../../utils/clipboard';

const COPY_SUCCESS_DURATION = 2000; // 2秒（ResultPanel 等）
const COPY_FAIL_DURATION = 3000; // 失败提示保留3秒

type CopyStatus = string | null; // null = idle, 'xxx' = success for type xxx, 'error' = failed

export function useCopy() {
  const [copySuccess, setCopySuccess] = useState<CopyStatus>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearPending = useCallback(() => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  }, []);

  const copy = useCallback(
    async (text: string, type: string) => {
      clearPending();

      try {
        const ok = await copyToClipboard(text);
        if (ok) {
          setCopySuccess(type);
          timeoutRef.current = setTimeout(() => {
            setCopySuccess(null);
            timeoutRef.current = null;
          }, COPY_SUCCESS_DURATION);
        } else {
          console.error('复制失败');
          setCopySuccess('error');
          timeoutRef.current = setTimeout(() => {
            setCopySuccess(null);
            timeoutRef.current = null;
          }, COPY_FAIL_DURATION);
        }
      } catch (err) {
        console.error('复制失败:', err);
        setCopySuccess('error');
        timeoutRef.current = setTimeout(() => {
          setCopySuccess(null);
          timeoutRef.current = null;
        }, COPY_FAIL_DURATION);
      }
    },
    [clearPending]
  );

  // 组件卸载时清理定时器
  useEffect(() => {
    return () => clearPending();
  }, [clearPending]);

  return {
    copy,
    copySuccess,
  };
}
