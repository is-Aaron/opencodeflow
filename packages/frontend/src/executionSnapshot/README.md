# executionSnapshot（执行历史快照）

独立模块：列表/详情 API、详情视图、只读画布重现、快照 `nodeResults` 与 React Flow 合并。

## 目录

| 文件                              | 说明                                                                 |
| --------------------------------- | -------------------------------------------------------------------- |
| `types.ts`                        | 快照元数据、详情、`context`、节点结果快照类型                        |
| `api.ts`                          | `listExecutionSnapshots`、`getExecutionSnapshotById`、`isAbortError` |
| `format.ts`                       | 详情/列表用时间与耗时格式化                                          |
| `snapshotNodeResult.ts`           | 解析持久化节点结果、推导节点状态、合并到只读节点                     |
| `ExecutionDetailView.tsx`         | 摘要 + 画布区 + 节点列表 / Raw 折叠                                  |
| `ExecutionSnapshotCanvasView.tsx` | 拉取 `getWorkflow(workflowId)` + 只读 React Flow + 节点面板          |
| `index.ts`                        | 对外导出                                                             |

## 样式

Execution History 页、详情弹窗与编辑器共用类名前缀 `exec-history-*` / `exec-snapshot-*`，样式在 **`src/styles/executionHistoryShared.css`**，由 `App.tsx` 等入口全局引入（避免与编辑器 CSS 重复一份）。

## 与 `executions/` 的关系

- 「运行中」轮询在 **`contexts/RunningExecutionsContext.tsx`**（`RunningExecutionsProvider`）；`RunningExecutions` 通过 `showHistory` 组合本模块的列表与详情（Execution History 页为 true）；`showHistory` 为 false 时仅「正在运行」段。
- `executions/index.ts` 对 `executionSnapshot` 做 **re-export**，旧代码 `from 'executions'` 仍可导入快照相关符号。

## 外部依赖（不可避免）

- `workflowSerializers.workflowToReactFlowNodesAndEdges` — 与编辑器一致的图结构
- `components/workflow/*` 节点组件、`NodeResultPanel` — 画布与详情展示一致
