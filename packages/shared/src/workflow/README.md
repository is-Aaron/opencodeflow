# 工作流模型 (Workflow Models)

本目录为工作流相关代码的统一存储位置，包含类型、Schema 及工具函数。

## 文件结构

| 文件               | 内容                                                              |
| ------------------ | ----------------------------------------------------------------- |
| `types.ts`         | 工作流类型定义（Workflow、StoredWorkflow、节点/边、执行上下文等） |
| `schemas.ts`       | 工作流 Zod Schema（WorkflowSchema、节点 Schema 等）               |
| `regenerateIds.ts` | 派生时 ID 重新生成（regenerateWorkflowIds）                       |
| `index.ts`         | 统一导出入口                                                      |

## 存储形态

| 模型               | 存储位置                  | 说明                                                                                                |
| ------------------ | ------------------------- | --------------------------------------------------------------------------------------------------- |
| **StoredWorkflow** | MySQL `workflows.payload` | 持久化工作流。表主键 `row_id`，业务 id `workflow_id`；payload 中 StoredWorkflow.id 对应 workflow_id |

## 派生与合并时 ID 重新生成

涉及**发布**、**合并**的操作均需重新生成附属资产 ID，形成闭合系统：

**发布**（regenerateWorkflowIds）：新建/导入时创建工作流

- `workflow.id`、`node.id`、`edge.id`、`executionContainer.id`、`workspace.id`
- `edge.source` / `edge.target`、节点 `executionContainerId` / `workspaceId`、`workingDirectory` 路径

**合并**（regenerateIdsForMerge）：Merge import、侧栏合并工作流

- 并入的 `node.id`、`edge.id`、`executionContainer.id`、`workspace.id` 及引用、路径

- `options.replacePaths`：默认 true；copyWorkspace=false 时传 `{ replacePaths: false }` 以沿用源路径

## 使用方式

```typescript
import {
  Workflow,
  StoredWorkflow,
  WorkflowSchema,
  StoredWorkflowSchema,
  NodeTypeSchema,
  isSchedulableWorkflow,
  isOpenCodeCliNode,
  isConditionNode,
  isLoopNode,
  isStartNode,
  type WorkflowId,
  type NodeType,
  type NodeStatus,
  type EdgeType,
} from '@workspace/shared/workflow';
```

## 依赖说明

- `schemas.ts` 依赖 `../schemas/primitives.js`（FilePathSchema、ExecutionModeSchema、SandboxModeSchema）和 `../constants`
- `types/index.ts` 与 `schemas/index.ts` 通过本模块重导出，保持 `@workspace/shared` 向后兼容
