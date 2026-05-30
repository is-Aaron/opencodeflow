# OpenCodeflow

一个使用 TypeScript 构建的全栈应用项目，采用 monorepo 架构。

**核心功能：** OpenCode CLI SDK Web 界面 - 提供完整的图形化界面来使用 OpenCode，经 MiniMax（默认模型 `minimax/MiniMax-M2.7`，环境变量 `MINIMAX_API_KEY`）进行自定义代码操作和工作流编排。

## 技术栈

### 前端

- **React 18** - UI 框架
- **Vite** - 构建工具
- **TypeScript** - 类型安全
- **React Router** - 路由管理
- **ReactFlow** (@xyflow/react) - 工作流可视化编辑
- **Fetch API** - HTTP 客户端（原生浏览器 API）

### 后端

- **Express** - Web 框架
- **TypeScript** - 类型安全
- **Node.js** - 运行时环境
- **tsx** - TypeScript 执行器（开发模式）
- **opencode-cli-sdk** - OpenCode CLI 封装（代码重用）

### 共享

- **shared** - 共享类型、Schema(Zod)、常量、错误类，前后端共用
- **opencode-cli-sdk** - OpenCode CLI TypeScript SDK（可独立使用的 npm 包）

## Workspace 包管理

项目采用 pnpm workspaces 管理 monorepo：

```json
{
  "workspaces": [
    "packages/shared",
    "packages/opencode-cli-sdk",
    "packages/backend",
    "packages/frontend"
  ]
}
```

## 项目结构

```
opencodeflow/
├── packages/
│   ├── shared/            # 共享类型、Schema、常量、错误
│   │   └── src/
│   │       ├── types/        # API/工作流/执行类型定义
│   │       ├── schemas/      # Zod 校验 schema
│   │       ├── constants/    # 错误码、配置常量
│   │       └── index.ts      # 导出入口
│   │
│   ├── frontend/          # React 前端应用
│   │   ├── src/
│   │   │   ├── components/   # 通用组件、工作流节点
│   │   │   ├── contexts/     # React Context（WorkflowList、Workflow、Skill）
│   │   │   ├── pages/        # 页面
│   │   │   │   ├── WorkflowEditor/    # 工作流编辑器
│   │   │   │   ├── Workflows/   # 工作流列表
│   │   │   │   └── Skills/     # Skill 管理
│   │   │   ├── services/     # API 服务（opencode、workflow、skill、browse）
│   │   │   ├── stores/       # Zustand 状态（workflow、ui、execution、settings）
│   │   │   ├── workflow/     # 工作流执行器、节点 executor
│   │   │   ├── styles/
│   │   │   ├── utils/
│   │   │   ├── App.tsx
│   │   │   └── main.tsx
│   │   ├── vite.config.ts
│   │   └── package.json
│   │
│   ├── backend/           # Express 后端应用
│   │   ├── src/
│   │   │   ├── routes/       # opencode、workflow、skills、mcp-plugins
│   │   │   ├── controllers/  # 控制器
│   │   │   ├── middlewares/  # 错误处理、限流、安全
│   │   │   ├── db/           # MySQL 连接、migrations
│   │   │   ├── utils/
│   │   │   └── index.ts
│   │   ├── data/             # 会话历史等
│   │   └── package.json
│   │
│   └── opencode-cli-sdk/    # OpenCode CLI SDK（独立可复用）
│       ├── src/
│       │   ├── cli-executor.ts   # CLI 执行器
│       │   ├── prompt-builder.ts # 提示词构建器
│       │   └── index.ts
│       ├── examples/
│       └── package.json
│
├── docker/                # Docker 配置（MySQL init 使用 backend migrations）
├── docs/                  # 文档索引与专题说明（见 docs/README.md）
├── scripts/               # 启动、验证脚本
├── .env.example           # 环境变量示例
├── package.json
├── tsconfig.json
└── README.md
```

## 快速开始

### 前置要求

- Node.js >= 18.0.0
- pnpm >= 8.0.0

### 使用 Dev Container (推荐) 🐳

如果你使用 VS Code，推荐使用 Dev Container 获得一致的开发环境：

1. 安装 [Docker Desktop](https://www.docker.com/products/docker-desktop)
2. 在 VS Code 中安装 "Dev Containers" 扩展
3. 打开项目后，点击左下角的绿色按钮，选择 "Reopen in Container"
4. 等待容器构建完成（首次可能需要几分钟）
5. 在容器内运行 `./scripts/start.sh` 启动项目

详细说明请查看 [.devcontainer/README.md](.devcontainer/README.md)

### 本地开发

### 方式一：使用启动脚本 (推荐) 🚀

项目提供了一个友好的启动脚本，支持交互式菜单和命令行参数。

#### 快速启动（默认启动前端和后端）

```bash
./scripts/start.sh           # 默认启动前端和后端
```

#### 命令行参数

```bash
./scripts/start.sh all        # 启动前端和后端
./scripts/start.sh backend    # 仅启动后端
./scripts/start.sh frontend   # 仅启动前端
./scripts/start.sh install    # 安装依赖
./scripts/start.sh build      # 构建项目
./scripts/start.sh check      # 类型检查
./scripts/start.sh menu       # 显示交互式菜单
```

### 方式二：使用 pnpm 命令

#### 安装依赖

```bash
pnpm install
```

这将安装根目录和所有子包的依赖。

#### 开发模式

##### 同时启动前端和后端

```bash
pnpm run dev
```

##### 单独启动后端

```bash
pnpm run dev:backend
```

后端将运行在 http://localhost:8934

##### 单独启动前端

```bash
pnpm run dev:frontend
```

前端将运行在 http://localhost:8173

### 构建生产版本

#### 构建所有包

```bash
pnpm run build
```

#### 单独构建后端

```bash
pnpm run build:backend
```

#### 单独构建前端

```bash
pnpm run build:frontend
```

### 启动生产服务器

```bash
pnpm run start:backend
```

## API 端点

### 健康检查

- `GET /health` - 服务器健康状态检查

### 示例 API

- `GET /api/example` - 获取示例数据
- `POST /api/example` - 创建新项目

### OpenCode CLI 集成

- `POST /api/opencode/verify` - 验证 API Key 格式
- `POST /api/opencode/execute` - 执行 CLI 命令（底层 OpenCode，在 executor 容器内）
- `GET /api/opencode/usage` - 获取 API 使用统计
- `GET /api/opencode/sessions` - 获取会话历史列表
- `DELETE /api/opencode/sessions/:id` - 删除会话记录

**注意**：执行 OpenCode 需配置 MiniMax，见 [OpenCode MiniMax 配置](./docs/opencode-minimax-config.md) 与 [SDK 认证](./packages/opencode-cli-sdk/AUTHENTICATION.md)。

## 环境变量

复制 `.env.example` 为 `.env` 并根据需要修改。完整变量说明见 [docs/ENV.md](./docs/ENV.md)。

### 常用配置

```env
# 后端
NODE_ENV=development
PORT=8934

# MySQL（工作流持久化必填）
DB_HOST=localhost
DB_PASSWORD=your_password

# MiniMax LLM（默认模型 minimax/MiniMax-M2.7，必填，见 docs/opencode-minimax-config.md）
# MINIMAX_API_KEY=your_minimax_api_key
```

### 前端 (packages/frontend/.env)

```env
VITE_API_BASE_URL=/api    # 开发时通常用 /api（Vite 代理到后端）
```

**注意**：`MINIMAX_API_KEY` 与变量说明见 [OpenCode MiniMax 配置](./docs/opencode-minimax-config.md)、[ENV.md](./docs/ENV.md) 与 [SDK 认证](./packages/opencode-cli-sdk/AUTHENTICATION.md)。

## 代码规范

项目使用 ESLint 和 Prettier 进行代码规范检查和格式化。

### 类型检查

```bash
pnpm run type-check
```

### 代码检查

```bash
pnpm run lint
```

### 回归测试 🧪

项目使用 Vitest 进行测试，覆盖 shared、opencode-cli-sdk、backend 和 frontend。

#### 快速开始

```bash
# 运行所有测试
pnpm test

# 监视模式
pnpm run test:watch

# 带覆盖率报告
pnpm run test:coverage
```

#### 运行特定包的测试

```bash
pnpm run test:backend   # 只测试 Backend
pnpm run test:frontend  # 只测试 Frontend
# SDK 测试: pnpm --filter @workspace/opencode-cli-sdk run test
```

#### 完整验证（类型检查 + Lint + 构建 + 测试）

```bash
./scripts/verify.sh
```

更多文档见 [docs/README.md](./docs/README.md)。

## 开发指南

扩展与开发新功能的完整说明请参阅 **[docs/EXTENSION_GUIDE.md](./docs/EXTENSION_GUIDE.md)**，包括：

- 添加新的 API 端点
- 添加新的前端页面
- 共享类型与 Schema
- 工作流节点扩展
- 数据库迁移

### 架构优势

#### OpenCode CLI 执行 - Docker 容器模式

工作流中的 CLI 节点和 `/api/opencode/execute` 统一在 **Docker executor 容器** 中执行，与 backend 进程隔离：

```typescript
// 获取或复用常驻 executor 容器，在容器内执行 opencode 命令
const { container } = await getOrCreateExecutorContainer();
const result = await executeInExecutorContainer(container, prompt, options);
```

- ✅ 执行隔离：opencode 在独立容器中运行，不影响 backend 稳定性
- ✅ 单例复用：同一 executor 容器供多次执行复用，执行结束后不销毁
- ✅ 共享 workspace：executor 仅挂载 `/app/resources`（与 backend 共享同一宿主机目录）
- ✅ verify 仅做格式校验，实际验证在 executor 执行时进行

## 特性

✅ TypeScript 全栈开发
✅ Monorepo 架构（pnpm workspaces）
✅ 热模块替换 (HMR)
✅ 类型安全的 API 调用
✅ 统一的错误处理
✅ 响应式设计
✅ 代码规范检查
✅ 开发和生产环境配置
✅ **完整的回归测试套件** - 172 个测试，82% 覆盖率
✅ **OpenCode CLI SDK 集成** - 完整的 Web 界面支持 AI 辅助编程
✅ **工作流可视化编辑** - 拖拽式设计和执行 AI 工作流
✅ **会话管理** - 支持会话 ID 复用和上下文继承
✅ **代码重用** - 后端基于 opencode-cli-sdk 消除重复代码

## OpenCode CLI SDK Web 界面 🤖

图形化使用 OpenCode（含 MiniMax / 多 Provider）、工作流编排与列表管理。**功能清单、路由、API 表与示例提示词**以 **[packages/frontend/README.md](./packages/frontend/README.md)** 为准（本文不重复）。

### 快速开始

1. `./scripts/start.sh`（或 `pnpm run dev`）
2. MiniMax：在 backend `.env` 配置 `MINIMAX_API_KEY`，详见 [OpenCode MiniMax 配置](./docs/opencode-minimax-config.md)
3. 访问 `http://localhost:8173/workflow`、`/workflows`（端口见前端 README）

### 相关文档

- [文档索引](./docs/README.md) · [前端 README](./packages/frontend/README.md) · [OpenCode CLI SDK](./packages/opencode-cli-sdk/README.md) · [认证](./packages/opencode-cli-sdk/AUTHENTICATION.md) · [Dev Container](./.devcontainer/README.md)

### 常见问题（部署与资源）

**「Open in Code Server」显示「文件夹不存在」？**

Backend 与 Code Server 必须共享同一物理目录。若使用 Docker Compose（`./docker_start.sh`），确保 `WORKFLOW_RESOURCES_DIR` 未覆盖，默认 `../resources` 会使用项目根下的 `resources` 目录。若之前使用过固定路径 `/data/project/resources`，可在 `.env` 中设置 `WORKFLOW_RESOURCES_DIR=/data/project/resources` 保持兼容。

**工作流执行需要 Docker？**

工作流执行（Workflow 中的 opencodeCli 节点，底层使用 OpenCode CLI）在独立 Docker 容器中运行，backend 需挂载 `/var/run/docker.sock` 并能访问 executor 镜像。Docker Compose 部署已包含此配置；本地开发时若无 Docker，工作流执行会失败并提示 "Docker is required for workflow execution"。

## 许可证

MIT
