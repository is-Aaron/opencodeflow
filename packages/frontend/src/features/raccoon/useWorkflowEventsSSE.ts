/**
 * 订阅 MCP workflow-events SSE，接收 Raccoon load_workflow 推送
 *
 * 多用户路由：通过 clientId 注册，仅接收本 tab 触发的 load_workflow 事件
 */

import { useEffect, useRef } from 'react';

import { getApiBaseUrl } from '../../config/env';
import { getRaccoonClientId } from '../../utils/raccoonClientId';

import { useRaccoonWorkflowStore } from './store';

import type { Workflow } from '../../types/workflow';

interface WorkflowLoadedEvent {
  type: 'workflow-loaded';
  workflow: Workflow;
  loadedAt: string;
  mode?: 'create' | 'replace';
  targetWorkflowId?: string;
}

function isWorkflowLoadedEvent(data: unknown): data is WorkflowLoadedEvent {
  return (
    typeof data === 'object' &&
    data !== null &&
    (data as WorkflowLoadedEvent).type === 'workflow-loaded' &&
    typeof (data as WorkflowLoadedEvent).workflow === 'object' &&
    typeof (data as WorkflowLoadedEvent).loadedAt === 'string'
  );
}

export function useWorkflowEventsSSE(): void {
  const setPending = useRaccoonWorkflowStore((s) => s.setPending);
  const esRef = useRef<EventSource | null>(null);

  useEffect(() => {
    const clientId = getRaccoonClientId();
    if (!clientId) return;

    const base = getApiBaseUrl();
    const path = '/mcp/workflow-events';
    const query = `?clientId=${encodeURIComponent(clientId)}`;
    const baseUrl = base.startsWith('http')
      ? `${base}${path}${query}`
      : `${window.location.origin}${base}${path}${query}`;

    const es = new EventSource(baseUrl);
    esRef.current = es;

    es.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data) as unknown;
        if (isWorkflowLoadedEvent(data)) {
          setPending({
            workflow: data.workflow,
            loadedAt: data.loadedAt,
            mode: data.mode,
            targetWorkflowId: data.targetWorkflowId,
          });
        }
      } catch {
        // Ignore parse errors
      }
    };

    es.onerror = () => {
      // EventSource will auto-reconnect on transient errors
      // Only log if we're not in CONNECTING state
      if (es.readyState === EventSource.CLOSED) {
        es.close();
        esRef.current = null;
      }
    };

    return () => {
      es.close();
      esRef.current = null;
    };
  }, [setPending]);
}
