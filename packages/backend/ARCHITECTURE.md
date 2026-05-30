# 后端架构文档

## 📁 目录结构

```
packages/backend/src/
├── index.ts                    # 应用入口（Express 服务器启动）
├── controllers/                # 控制器层（HTTP 请求处理）
│   ├── opencode/                 # OpenCode CLI 相关功能
│   │   ├── executeController.ts    # 执行命令（流式/非流式，委托 executor 容器）
│   │   ├── verifyController.ts     # 验证 API 密钥格式
│   │   └── index.ts                # 统一导出
│   ├── session/               # 会话管理
│   │   ├── sessionController.ts    # 会话 CRUD 操作
│   │   └── index.ts                # 统一导出
│   ├── stats/                  # 统计信息
│   │   ├── usageController.ts      # 使用统计
│   │   └── index.ts                # 统一导出
│   ├── skills/                 # Skill 管理
│   │   └── skillController.ts      # Skill CRUD
│   ├── mcpPlugins/              # MCP 插件管理
│   │   └── mcpPluginController.ts   # MCP 插件 CRUD
├── middlewares/                # 中间件层
│   ├── errorHandler.ts         # 统一错误处理
│   ├── validateRequest.ts      # 请求参数验证
│   ├── sanitizeInput.ts        # 输入清理（XSS防护）
│   ├── security.ts             # 安全中间件（请求ID、安全头）
│   ├── rateLimiter.ts          # 速率限制
│   └── index.ts                # 统一导出
├── executions/                 # 执行状态模块（running 列表）
│   ├── README.md               # 模块说明
│   ├── index.ts                # 模块入口
│   ├── types.ts                # 类型定义
│   ├── registry.ts             # 内存注册表
│   ├── controller.ts           # HTTP 控制器
│   ├── router.ts               # 路由（挂载 executionSnapshots 于 /snapshots）
│   └── cleanup.ts              # 定时清理
├── executionSnapshots/         # 执行快照模块（独立，历史持久化）
│   ├── README.md               # 模块说明
│   ├── index.ts                # 模块入口
│   ├── types.ts                # 类型定义
│   ├── db.ts                   # MySQL 存储
│   ├── service.ts              # saveExecutionSnapshot
│   ├── controller.ts           # 列表/详情 API
│   └── router.ts               # 路由
├── routes/                     # 路由层
│   ├── index.ts                # 路由入口
│   ├── opencode.ts               # OpenCode CLI API
│   ├── skills.ts               # Skill 管理
│   ├── mcpPlugins.ts           # MCP 插件管理
│   └── workflow.ts             # 工作流 CRUD、执行、版本（含 /:id/versions 子资源）
├── types/                      # 类型定义
│   ├── requests.ts             # 请求类型
│   ├── responses.ts            # 响应类型
│   ├── express.ts              # Express 类型扩展
│   └── index.ts                # 统一导出
└── utils/                      # 工具函数层
    ├── logger.ts               # 日志工具（含文件轮转）
    ├── response.ts             # 统一响应处理
    ├── sessionHistory.ts       # 会话历史管理
    ├── auditLogger.ts          # 安全审计日志
    ├── sanitizer.ts            # 输入清理工具
    └── cache.ts                # LRU 缓存工具
```

---

## 🏗️ 架构层次

### 1. 入口层 (`index.ts`)

**职责**：

- Express 应用初始化
- 中间件配置（CORS、JSON 解析）
- 路由注册
- 错误处理
- 服务器启动

**代码示例**：

```typescript
const app: Application = express();
app.use(cors());
app.use(express.json());
app.use('/api', apiRouter);
app.use(errorHandler);
server.listen(PORT);
```

---

### 2. 路由层 (`routes/`)

**职责**：

- 定义 API 端点
- 组合中间件和 Controller
- 请求路由分发

**特点**：

- 使用中间件进行验证
- 清晰的端点文档注释
- 统一的错误处理

**示例**：

```typescript
router.post(
  '/execute',
  validateExecuteRequest, // 验证请求参数
  executeCommand // 执行命令
);
```

---

### 3. 中间件层 (`middlewares/`)

#### `validateRequest.ts`

- **功能**：验证请求参数
- **使用**：参数类型和格式验证
- **特点**：类型安全的验证

#### `errorHandler.ts`

- **功能**：统一错误处理
- **使用**：全局错误捕获
- **特点**：统一的错误响应格式

---

### 4. 控制器层 (`controllers/`)

#### OpenCode Controller (`controllers/opencode/`)

**executeController.ts** (~150行)

- `executeCommand()` - 非流式执行
- `executeCommandStream()` - 流式执行
- 职责：执行 CLI 命令（底层 OpenCode）

**verifyController.ts** (~50行)

- `verifyApiKey()` - 检查 backend MINIMAX_API_KEY 是否已配置
- 职责：配置状态检查

#### Session Controller (`controllers/session/`)

**sessionController.ts** (~120行)

- `getSessions()` - 获取会话列表
- `getSessionStats()` - 获取统计信息
- `getSessionDetail()` - 获取会话详情
- `deleteSessionRecord()` - 删除会话
- `clearAllSessions()` - 清空所有会话
- 职责：会话管理

#### Stats Controller (`controllers/stats/`)

**usageController.ts** (~40行)

- `getUsageStats()` - 获取使用统计
- 职责：使用统计

#### Skill Controller (`controllers/skills/`)

**skillController.ts** (~230行)

- `listSkills()` - 列表
- `getSkill()` - 详情
- `getSkillFile()` - 读取文件内容
- `uploadSkill()` - 上传
- `deleteSkill()` - 删除
- 职责：Skill CRUD

#### MCP Plugin Controller (`controllers/mcpPlugins/`)

**mcpPluginController.ts** (~170行)

- `listMcpPlugins()` - 列表
- `getMcpPlugin()` - 详情
- `createMcpPlugin()` - 创建
- `updateMcpPlugin()` - 更新
- `deleteMcpPlugin()` - 删除
- 职责：MCP 插件 CRUD

---

### 5. 工具层 (`utils/`)

**说明**：Backend 不执行 CLI，实际执行（工作流节点、`/api/opencode/execute`）由 `workflow/DockerNodeExecutor` 中的 `executeInExecutorContainer` 在 executor 容器内完成（OpenCode）。

#### `response.ts`

- **功能**：统一响应处理
- **提供**：
  - `sendSuccess()` - 成功响应
  - `sendError()` - 错误响应
  - `sendValidationError()` - 验证错误
  - `sendUnauthorizedError()` - 未授权错误
  - `sendNotFoundError()` - 未找到错误
  - `sendServiceUnavailableError()` - 服务不可用错误

#### `sessionHistory.ts`

- **功能**：会话历史管理
- **提供**：
  - `recordSession()` - 记录会话
  - `getSessionHistory()` - 获取历史
  - `findSession()` - 查找会话
  - `deleteSession()` - 删除会话
  - `getHistoryStats()` - 获取统计

#### `logger.ts`

- **功能**：日志记录
- **提供**：info, error, warn, debug

---

### 6. 类型层 (`types/`)

#### `requests.ts`

- `ExecuteRequest` - 执行请求
- `GetSessionsRequest` - 获取会话请求
- `CancelExecutionRequest` - 取消执行请求

#### `responses.ts`

- `ApiResponse<T>` - 标准 API 响应
- `ExecuteResponse` - 执行响应
- `SessionsResponse` - 会话列表响应
- `SessionStatsResponse` - 会话统计响应
- `UsageStatsResponse` - 使用统计响应

---

## 🔄 请求处理流程

```
HTTP 请求
  ↓
Express App (index.ts)
  ↓
全局中间件 (middlewares/)
  ├── requestIdMiddleware     # 请求 ID 分配
  ├── securityHeadersMiddleware # 安全响应头
  ├── rateLimiter             # 速率限制
  └── sanitizeInput           # 输入清理
  ↓
路由层 (routes/opencode.ts)
  ↓
路由中间件 (middlewares/)
  └── validateRequest         # 参数验证
  ↓
控制器层 (controllers/)
  ├── executeController       # 执行命令
  ├── verifyController        # 验证密钥
  ├── sessionController       # 会话管理
  └── usageController         # 使用统计
  ↓
工具层 (utils/)
  ├── sessionHistory          # 会话历史存储
  ├── cache                   # LRU 缓存
  └── auditLogger             # 安全审计
  ↓
HTTP 响应
```

---

## 📊 代码统计

| 层级        | 文件数 | 总行数    | 平均行数 |
| ----------- | ------ | --------- | -------- |
| Controllers | 6      | ~430      | ~72      |
| Middlewares | 6      | ~500      | ~83      |
| Routes      | 3      | ~200      | ~67      |
| Types       | 4      | ~150      | ~38      |
| Utils       | 7      | ~900      | ~129     |
| **总计**    | **26** | **~2180** | **~84**  |

---

## 🎯 设计模式

### 1. 分层架构

- **路由层** → **中间件层** → **控制器层** → **工具层**
- 职责清晰，易于维护和测试

### 2. 中间件模式

- 验证、安全、限流通过中间件实现
- 可复用、可组合、可插拔

### 3. 统一响应格式

- 所有响应通过 `response.ts` 工具函数
- Controller 直接调用工具函数并返回 HTTP 响应

---

## 🔑 关键特性

### 1. 模块化设计

- 每个 Controller 职责单一
- 文件大小合理（40-150行）
- 易于理解和维护

### 2. 类型安全

- 完整的 TypeScript 类型定义
- 请求/响应类型明确
- 编译时类型检查

### 3. 统一验证

- API 密钥验证中间件
- 请求参数验证中间件
- 减少代码重复

### 4. 统一响应

- 所有响应格式统一
- 错误处理统一
- 易于修改和维护

---

## 📝 API 端点

### OpenCode CLI 相关

| 方法 | 路径                    | 中间件                   | Controller                         |
| ---- | ----------------------- | ------------------------ | ---------------------------------- |
| POST | `/api/opencode/verify`  | -                        | `verifyController.verifyApiKey`    |
| POST | `/api/opencode/execute` | `validateExecuteRequest` | `executeController.executeCommand` |
| GET  | `/api/opencode/usage`   | -                        | `statsController.getUsageStats`    |

### 会话管理

| 方法   | 路径                                | 中间件 | Controller                              |
| ------ | ----------------------------------- | ------ | --------------------------------------- |
| GET    | `/api/opencode/sessions`            | -      | `sessionController.getSessions`         |
| GET    | `/api/opencode/sessions/stats`      | -      | `sessionController.getSessionStats`     |
| GET    | `/api/opencode/sessions/:sessionId` | -      | `sessionController.getSessionDetail`    |
| DELETE | `/api/opencode/sessions/:sessionId` | -      | `sessionController.deleteSessionRecord` |
| DELETE | `/api/opencode/sessions`            | -      | `sessionController.clearAllSessions`    |

---

## 🚀 使用示例

### 创建新的 Controller

```typescript
// controllers/newFeature/newController.ts
import { Request, Response, NextFunction } from 'express';
import { sendSuccess, sendError } from '../../utils/response.js';
import type { ApiResponse } from '../../types/responses.js';

export async function newFeature(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    // 业务逻辑
    const result = { message: 'success' };
    sendSuccess(res, result);
  } catch (error: any) {
    sendError(res, error.message, 500);
  }
}
```

### 添加新的路由

```typescript
// routes/opencode.ts
import { newFeature } from '../controllers/newFeature/newController.js';

router.get('/new-feature', newFeature);
```
