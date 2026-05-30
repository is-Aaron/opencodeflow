# executions（运行中）

- `api.ts` — `GET /executions/running`
- `../contexts/RunningExecutionsContext.tsx` — 全局单例轮询 running，供侧栏指示器与 Execution History 页的 `RunningExecutions` 等共用
- `RunningExecutions.tsx` — 组合「正在运行」与可选的「历史快照」（Execution History 页 `showHistory`）；历史 UI 与请求在 **`executionSnapshot/`**
- `types.ts` — 仅 `RunningExecution` 等

历史快照查询、详情 UI、只读画布：**[`../executionSnapshot/README.md`](../executionSnapshot/README.md)**
