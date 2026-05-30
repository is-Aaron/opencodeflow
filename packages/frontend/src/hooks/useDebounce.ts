/**
 * Debounce Hooks
 *
 * Provides debouncing utilities for React components to optimize
 * performance by reducing unnecessary re-renders and API calls.
 */

import { useState, useEffect, useRef, useCallback, useMemo } from 'react';

// =============================================================================
// useDebounce - Debounce a value
// =============================================================================

/**
 * Debounce a value - updates only after delay
 *
 * @param value - The value to debounce
 * @param delay - Delay in milliseconds
 * @returns The debounced value
 *
 * @example
 * const debouncedSearchTerm = useDebounce(searchTerm, 300);
 *
 * useEffect(() => {
 *   // Only called 300ms after user stops typing
 *   fetchResults(debouncedSearchTerm);
 * }, [debouncedSearchTerm]);
 */
export function useDebounce<T>(value: T, delay: number): T {
  const [debouncedValue, setDebouncedValue] = useState<T>(value);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedValue(value);
    }, delay);

    return () => {
      clearTimeout(timer);
    };
  }, [value, delay]);

  return debouncedValue;
}

// =============================================================================
// useDebouncedCallback - Debounce a callback function
// =============================================================================

/**
 * Create a debounced version of a callback
 *
 * @param callback - The callback to debounce
 * @param delay - Delay in milliseconds
 * @returns Object with debounced callback and cancel function
 *
 * @example
 * const { callback: debouncedSave, cancel } = useDebouncedCallback(
 *   (value) => saveToServer(value),
 *   500
 * );
 */
export function useDebouncedCallback<Args extends unknown[]>(
  callback: (...args: Args) => void,
  delay: number
): {
  callback: (...args: Args) => void;
  cancel: () => void;
  flush: () => void;
} {
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastArgsRef = useRef<Args | null>(null);
  const callbackRef = useRef(callback);

  // Update callback ref on each render
  useEffect(() => {
    callbackRef.current = callback;
  }, [callback]);

  const cancel = useCallback(() => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  }, []);

  const flush = useCallback(() => {
    if (timeoutRef.current && lastArgsRef.current) {
      cancel();
      callbackRef.current(...lastArgsRef.current);
      lastArgsRef.current = null;
    }
  }, [cancel]);

  const debouncedCallback = useCallback(
    (...args: Args) => {
      lastArgsRef.current = args;
      cancel();
      timeoutRef.current = setTimeout(() => {
        callbackRef.current(...args);
        lastArgsRef.current = null;
      }, delay);
    },
    [delay, cancel]
  );

  // Cleanup on unmount
  useEffect(() => {
    return cancel;
  }, [cancel]);

  return useMemo(
    () => ({
      callback: debouncedCallback,
      cancel,
      flush,
    }),
    [debouncedCallback, cancel, flush]
  );
}

// =============================================================================
// useThrottle - Throttle a value
// =============================================================================

/**
 * Throttle a value - updates at most once per interval
 *
 * @param value - The value to throttle
 * @param interval - Minimum interval between updates in milliseconds
 * @returns The throttled value
 */
export function useThrottle<T>(value: T, interval: number): T {
  const [throttledValue, setThrottledValue] = useState<T>(value);
  const lastUpdated = useRef<number>(Date.now());

  useEffect(() => {
    const now = Date.now();
    const elapsed = now - lastUpdated.current;

    if (elapsed >= interval) {
      setThrottledValue(value);
      lastUpdated.current = now;
      return undefined;
    } else {
      const timer = setTimeout(() => {
        setThrottledValue(value);
        lastUpdated.current = Date.now();
      }, interval - elapsed);

      return () => clearTimeout(timer);
    }
  }, [value, interval]);

  return throttledValue;
}

// =============================================================================
// useThrottledCallback - Throttle a callback function
// =============================================================================

/**
 * Create a throttled version of a callback
 * Leading edge by default (executes immediately, then throttles)
 */
export function useThrottledCallback<Args extends unknown[]>(
  callback: (...args: Args) => void,
  interval: number,
  options: { leading?: boolean; trailing?: boolean } = {}
): (...args: Args) => void {
  const { leading = true, trailing = true } = options;

  const lastRan = useRef<number>(0);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastArgsRef = useRef<Args | null>(null);
  const callbackRef = useRef(callback);

  useEffect(() => {
    callbackRef.current = callback;
  }, [callback]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  return useCallback(
    (...args: Args) => {
      const now = Date.now();
      lastArgsRef.current = args;

      const execute = () => {
        lastRan.current = Date.now();
        callbackRef.current(...args);
      };

      const remaining = interval - (now - lastRan.current);

      if (remaining <= 0 || remaining > interval) {
        if (timeoutRef.current) {
          clearTimeout(timeoutRef.current);
          timeoutRef.current = null;
        }
        if (leading) {
          execute();
        }
      } else if (!timeoutRef.current && trailing) {
        timeoutRef.current = setTimeout(() => {
          if (lastArgsRef.current) {
            callbackRef.current(...lastArgsRef.current);
          }
          lastRan.current = Date.now();
          timeoutRef.current = null;
        }, remaining);
      }
    },
    [interval, leading, trailing]
  );
}

// =============================================================================
// useDebounceWithPending - Debounce with pending state
// =============================================================================

/**
 * Debounce with a pending state indicator
 * Useful for showing "typing..." or loading states
 */
export function useDebounceWithPending<T>(
  value: T,
  delay: number
): { debouncedValue: T; isPending: boolean } {
  const [debouncedValue, setDebouncedValue] = useState<T>(value);
  const [isPending, setIsPending] = useState(false);

  useEffect(() => {
    setIsPending(true);

    const timer = setTimeout(() => {
      setDebouncedValue(value);
      setIsPending(false);
    }, delay);

    return () => {
      clearTimeout(timer);
    };
  }, [value, delay]);

  return { debouncedValue, isPending };
}

export default useDebounce;
