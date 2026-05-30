/**
 * 执行历史独立页：Running / History 分 Tab（默认 History，因运行中任务通常较少）。
 */

import React, { useState } from 'react';

import { RunningExecutions } from '../../executions';

import './ExecutionHistoryPage.css';

type ExecTab = 'history' | 'running';

const ExecutionHistoryPage: React.FC = () => {
  const [tab, setTab] = useState<ExecTab>('history');

  return (
    <div className="exec-history-page">
      <header className="exec-history-page__header">
        <h1 className="exec-history-page__title">Execution history</h1>
        <p className="exec-history-page__lead">
          Completed snapshots (all workflows) and currently running executions. Open a row for full
          detail.
        </p>
      </header>

      <div className="exec-history-page__tablist" role="tablist" aria-label="Execution activity">
        <button
          type="button"
          role="tab"
          id="exec-tab-history"
          className="exec-history-page__tab"
          aria-selected={tab === 'history'}
          aria-controls="exec-panel-history"
          tabIndex={tab === 'history' ? 0 : -1}
          onClick={() => setTab('history')}
        >
          History
        </button>
        <button
          type="button"
          role="tab"
          id="exec-tab-running"
          className="exec-history-page__tab"
          aria-selected={tab === 'running'}
          aria-controls="exec-panel-running"
          tabIndex={tab === 'running' ? 0 : -1}
          onClick={() => setTab('running')}
        >
          Running
        </button>
      </div>

      <div
        id="exec-panel-history"
        role="tabpanel"
        aria-labelledby="exec-tab-history"
        hidden={tab !== 'history'}
        className="exec-history-page__tabpanel"
      >
        {tab === 'history' && (
          <RunningExecutions className="exec-running exec-page" showRunning={false} showHistory />
        )}
      </div>

      <div
        id="exec-panel-running"
        role="tabpanel"
        aria-labelledby="exec-tab-running"
        hidden={tab !== 'running'}
        className="exec-history-page__tabpanel"
      >
        {tab === 'running' && (
          <RunningExecutions className="exec-running exec-page" showRunning showHistory={false} />
        )}
      </div>
    </div>
  );
};

export default ExecutionHistoryPage;
