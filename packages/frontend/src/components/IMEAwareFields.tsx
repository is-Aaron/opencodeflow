/**
 * 文本输入统一走 IME 组合守卫，避免中文等输入法与 Enter 等快捷键冲突。
 * 基于 useIMECompositionGuard，见 hooks/useIMECompositionGuard.ts。
 */

import React, { useCallback, useMemo, forwardRef } from 'react';

import { useIMECompositionGuard } from '../hooks/useIMECompositionGuard';

/** composition 处理器 + 包装后的 onKeyDown（供 input/textarea 共用） */
function useIMEAwareFieldHandlers<T extends HTMLInputElement | HTMLTextAreaElement>(
  onKeyDown?: React.KeyboardEventHandler<T>
): Pick<React.HTMLAttributes<T>, 'onCompositionStart' | 'onCompositionEnd' | 'onKeyDown'> {
  const { getHandlers, shouldIgnoreEvent } = useIMECompositionGuard();
  const imeHandlers = useMemo(() => getHandlers(), [getHandlers]);
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<T>) => {
      if (shouldIgnoreEvent(e)) return;
      onKeyDown?.(e);
    },
    [onKeyDown, shouldIgnoreEvent]
  );
  return { ...imeHandlers, onKeyDown: handleKeyDown };
}

export type IMEAwareInputProps = Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  'onKeyDown' | 'onCompositionStart' | 'onCompositionEnd'
> & {
  onKeyDown?: React.KeyboardEventHandler<HTMLInputElement>;
};

export const IMEAwareInput = forwardRef<HTMLInputElement, IMEAwareInputProps>(
  function IMEAwareInput({ onKeyDown, ...props }, ref) {
    const ime = useIMEAwareFieldHandlers(onKeyDown);
    return <input ref={ref} {...props} {...ime} />;
  }
);

IMEAwareInput.displayName = 'IMEAwareInput';

export type IMEAwareTextareaProps = Omit<
  React.TextareaHTMLAttributes<HTMLTextAreaElement>,
  'onKeyDown' | 'onCompositionStart' | 'onCompositionEnd'
> & {
  onKeyDown?: React.KeyboardEventHandler<HTMLTextAreaElement>;
};

export const IMEAwareTextarea = forwardRef<HTMLTextAreaElement, IMEAwareTextareaProps>(
  function IMEAwareTextarea({ onKeyDown, ...props }, ref) {
    const ime = useIMEAwareFieldHandlers(onKeyDown);
    return <textarea ref={ref} {...props} {...ime} />;
  }
);

IMEAwareTextarea.displayName = 'IMEAwareTextarea';
