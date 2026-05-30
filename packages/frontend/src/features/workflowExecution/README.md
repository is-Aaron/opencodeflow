# 工作流执行模块 (workflowExecution)

工作流执行相关逻辑的独立 feature 模块，便于维护和扩展。

## 模块结构

```
workflowExecution/
├── types.ts              # 执行相关类型（事件、结果、上下文）
├── buildSubWorkflow.ts   # 构建子工作流（纯函数）
├── applyRunResultToNodes.ts  # 将后端结果应用到节点状态
├── streamEventHandlers.ts    # 流式事件处理（NDJSON → 节点更新）
├── useWorkflowExecution.ts  # 主 Hook，整合上述能力
├── index.ts              # 对外 API
└── README.md
```

## 职责划分

| 模块                    | 职责                                                          | 依赖                      |
| ----------------------- | ------------------------------------------------------------- | ------------------------- |
| `buildSubWorkflow`      | 从节点列表递归收集子图，生成可执行 Workflow                   | nodes, edges              |
| `applyRunResultToNodes` | 根据 executed/skipped 与 context 更新 React Flow 节点         | setNodes                  |
| `streamEventHandlers`   | 将 node_start/output/complete 等事件转为节点更新              | setNodes, applyRunResult  |
| `useWorkflowExecution`  | 提供 executeWorkflow、executeDownstream、executeSelectedNodes | 上述模块 + workflowRunApi |

## 扩展点

- **新事件类型**：在 `streamEventHandlers.ts` 的 `handleStreamEvent` 中增加 `case`
- **新执行模式**：在 `useWorkflowExecution.ts` 中增加新的 `execute*` 方法
- **子工作流规则**：修改 `buildSubWorkflow.ts` 中的 `collectNodesAndEdges` 逻辑
