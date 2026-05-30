/**
 * 全局「正在执行」数据源：单一路径轮询 `/executions/running`，供侧栏指示器与多处 Running 列表共享，
 * 避免 RunningIndicator + RunningExecutionsSection 重复请求。
 */

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { getRunningExecutions } from '../executions/api';

import type { RunningExecution } from '../executions/types';

const POLL_WHEN_ACTIVE_MS = 2000;
const POLL_WHEN_IDLE_MS = 15000;

export interface RunningExecutionsContextValue {
  executions: RunningExecution[];
  /** 与接口返回一致，通常等于 executions.length */
  count: number;
  loading: boolean;
}

const RunningExecutionsContext = createContext<RunningExecutionsContextValue | null>(null);

export function RunningExecutionsProvider({ children }: { children: React.ReactNode }) {
  const [executions, setExecutions] = useState<RunningExecution[]>([]);
  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshTick, setRefreshTick] = useState(0);

  const fetchRunning = useCallback(async () => {
    try {
      const { executions: list, count: n } = await getRunningExecutions();
      setExecutions(list);
      setCount(n);
    } catch {
      setExecutions([]);
      setCount(0);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchRunning();
  }, [fetchRunning, refreshTick]);

  useEffect(() => {
    const intervalMs = executions.length > 0 ? POLL_WHEN_ACTIVE_MS : POLL_WHEN_IDLE_MS;
    const timer = setInterval(() => fetchRunning(), intervalMs);
    return () => clearInterval(timer);
  }, [fetchRunning, executions.length, refreshTick]);

  useEffect(() => {
    const bump = () => setRefreshTick((t) => t + 1);
    window.addEventListener('app:refresh-running', bump);
    window.addEventListener('app:execution-complete', bump);
    return () => {
      window.removeEventListener('app:refresh-running', bump);
      window.removeEventListener('app:execution-complete', bump);
    };
  }, []);

  const value = useMemo(() => ({ executions, count, loading }), [executions, count, loading]);

  return (
    <RunningExecutionsContext.Provider value={value}>{children}</RunningExecutionsContext.Provider>
  );
}

export function useRunningExecutionsData(): RunningExecutionsContextValue {
  const ctx = useContext(RunningExecutionsContext);
  if (!ctx) {
    throw new Error('useRunningExecutionsData must be used within RunningExecutionsProvider');
  }
  return ctx;
}
