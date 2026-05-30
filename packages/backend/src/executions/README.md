# 执行状态模块 (Executions)

独立的功能模块，提供正在执行的工作流实时追踪能力。

## 职责

- 在内存中记录当前正在执行的工作流（手动触发）
- 提供 `GET /api/executions/running` 供前端轮询
- **执行超时**：超过配置时长的记录自动移除
- **定时清理**：定期扫描并移除超时/zombie 记录
- 不持久化，服务重启后清空

## 环境变量

| 变量名                               | 默认值 | 说明                                                             |
| ------------------------------------ | ------ | ---------------------------------------------------------------- |
| `EXECUTION_MAX_AGE_MINUTES`          | 30     | 全局默认最大存活时间（分钟），超时记录将被清理                   |
| `EXECUTION_CLEANUP_INTERVAL_SECONDS` | 60     | 定时清理扫描间隔（秒）                                           |
| `EXECUTION_MANUAL_MAX_AGE_MINUTES`   | 120    | 手动触发单次执行超时（分钟），应与 nginx proxy_read_timeout 对齐 |

## 目录结构

```
executions/
├── README.md     # 本说明
├── index.ts      # 模块入口
├── types.ts      # 类型定义
├── registry.ts   # 内存注册表（核心状态）
├── cleanup.ts    # 定时清理任务
├── controller.ts # HTTP 控制器
└── router.ts     # Express 路由
```

## 对外接口

### 给其他模块调用（执行时注册/注销）

```ts
import { registerExecution, unregisterExecution, updateExecution } from '../executions/index.js';
```

- `registerExecution(entry, options?)` - 执行开始时调用，返回 executionId。`options.maxDurationMs` 可设单次超时
- `unregisterExecution(id)` - 执行结束时调用（成功/失败/异常都要调）
- `updateExecution(id, { currentNodeName })` - 流式执行时更新当前节点（可选）

### HTTP API

| 方法 | 路径                            | 说明                                         |
| ---- | ------------------------------- | -------------------------------------------- |
| GET  | `/api/executions/running`       | 获取正在执行的工作流列表（无需鉴权）         |
| GET  | `/api/executions/snapshots`     | 执行快照列表（委托 executionSnapshots 模块） |
| GET  | `/api/executions/snapshots/:id` | 执行快照详情                                 |

## 依赖关系

```
executions (本模块)
    ↑ 被依赖
    ├── workflow/workflowController.ts - runWorkflowStream 前后注册/注销
    ├── workflow/workflowCrudController.ts - runWorkflow（异步 jobs）前后注册/注销
    └── executionSnapshots - 挂载 /snapshots 子路由
```

本模块**不依赖** workflow，保持单向依赖。执行快照由独立的 `executionSnapshots` 模块提供。

## 扩展建议

- 若需按用户/租户隔离：在 RunningExecution 中增加 `userId` 等字段，API 按权限过滤
- 若需 WebSocket 推送：可增加 SSE 或 WS 端点，在 registry 变更时广播
