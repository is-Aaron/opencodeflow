# 执行快照模块

独立于执行状态（running）模块，提供工作流执行结果的持久化快照，便于历史查看与排查。

## 功能

- **保存**：工作流执行完成（含成功、失败、取消）时自动保存快照
- **列表**：分页查询，支持按 `workflowId` 筛选
- **详情**：按 ID 获取完整快照（含 nodeResults、context）

## 数据模型

方案 B：元数据 + Payload 分离

| 表                            | 用途           | 内容                                                  |
| ----------------------------- | -------------- | ----------------------------------------------------- |
| `execution_snapshots`         | 元数据，列表用 | id, workflow_id, success, duration, executed_nodes 等 |
| `execution_snapshot_payloads` | 完整 context   | nodeResults, loopStates, variables, sessions          |

迁移文件：`db/migrations/002_execution_snapshots.sql`

## API

挂载于 `/api/executions/snapshots`（由 executions 模块挂载）：

- `GET /` - 分页列表，query: `workflowId`, `limit`, `offset`
- `GET /:id` - 详情

## 目录结构

```
executionSnapshots/
├── index.ts       # 模块入口，导出 router、saveExecutionSnapshot、types
├── README.md      # 本说明
├── types.ts       # 类型定义
├── db.ts          # MySQL 存储层
├── service.ts     # 保存逻辑
├── controller.ts  # HTTP 控制器
└── router.ts      # 路由
```

## 与工作流的关系

- 工作流执行入口（execute/stream、/:id/jobs）在完成后调用 `saveExecutionSnapshot()`
- 本模块不依赖 workflow 模块，workflow 单向依赖本模块

## 扩展建议

- **retention**：增加 `EXECUTION_SNAPSHOT_RETENTION_DAYS`，定时清理过期数据
- **鉴权**：快照含 stdout/stderr，可按需增加 API 鉴权
- **execution_scope**：记录执行范围（full/selected/downstream）便于筛选
