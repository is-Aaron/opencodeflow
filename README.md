# OpenCodeflow

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

> 一个基于 TypeScript 的全栈应用，提供 OpenCode CLI SDK 的图形化 Web 界面，支持 AI 辅助编程和工作流编排。

## ✨ 核心特性

- 🤖 **AI 辅助编程** - 通过 MiniMax 模型（默认 `minimax/MiniMax-M2.7`）进行智能代码操作
- 🔄 **工作流可视化** - 拖拽式设计和执行 AI 工作流
- 🐳 **Docker 隔离执行** - CLI 节点在独立容器中运行，确保安全性
- 📊 **会话管理** - 支持会话 ID 复用和上下文继承
- 🔧 **SDK 可复用** - opencode-cli-sdk 可作为独立 npm 包使用

## 🛠️ 技术栈

| 层级       | 技术                                                                           |
| ---------- | ------------------------------------------------------------------------------ |
| **前端**   | React 18、Vite、TypeScript、React Router、ReactFlow (@xyflow/react)、Fetch API |
| **后端**   | Express、TypeScript、Node.js、tsx、opencode-cli-sdk                            |
| **共享层** | shared（类型/Schema/常量/错误类）                                              |
| **独立包** | opencode-cli-sdk（可独立使用的 npm 包）                                        |
| **数据库** | MySQL（工作流持久化）                                                          |
| **容器化** | Docker（CLI 执行环境隔离）                                                     |

## 📁 项目结构

```
opencodeflow/
├── packages/
│   ├── shared/                  # 共享类型、Schema、常量、错误
│   │   └── src/
│   │       ├── types/           # API/工作流/执行类型定义
│   │       ├── schemas/         # Zod 校验 schema
│   │       ├── constants/       # 错误码、配置常量
│   │       └── index.ts
│   ├── frontend/                # React 前端应用
│   │   └── src/
│   │       ├── components/      # 通用组件、工作流节点
│   │       ├── contexts/        # React Context
│   │       ├── pages/           # 页面（WorkflowEditor、Workflows、Skills）
│   │       ├── services/        # API 服务
│   │       ├── stores/          # Zustand 状态管理
│   │       └── workflow/        # 工作流执行器
│   ├── backend/                 # Express 后端应用
│   │   └── src/
│   │       ├── routes/          # API 路由
│   │       ├── controllers/     # 控制器
│   │       ├── middlewares/     # 中间件
│   │       ├── db/              # MySQL 连接、migrations
│   │       └── utils/
│   └── opencode-cli-sdk/        # OpenCode CLI SDK（独立可复用）
├── docker/                      # Docker 配置
├── docs/                        # 文档索引与专题说明
├── scripts/                     # 启动、验证脚本
└── .env.example                 # 环境变量示例
```

## 🚀 快速开始

### 前置要求

- **Node.js** >= 18.0.0
- **pnpm** >= 8.0.0
- **Docker**（可选，用于工作流执行）

### 方式一：使用 Dev Container（推荐）

最简单的上手方式，提供一致的开发环境：

```bash
# 1. 安装 Docker Desktop
# 2. 在 VS Code 中安装 "Dev Containers" 扩展
# 3. 打开项目，点击左下角绿色按钮 → "Reopen in Container"
# 4. 容器构建完成后运行
./scripts/start.sh
```

详见 [.devcontainer/README.md](.devcontainer/README.md)

### 方式二：使用启动脚本

```bash
# 快速启动
./scripts/start.sh              # 默认启动前端和后端

# 其他命令
./scripts/start.sh backend      # 仅启动后端
./scripts/start.sh frontend     # 仅启动前端
./scripts/start.sh install      # 安装依赖
./scripts/start.sh build        # 构建项目
./scripts/start.sh check        # 类型检查
./scripts/start.sh menu         # 显示交互式菜单
```

### 方式三：使用 pnpm 命令

```bash
# 安装依赖
pnpm install

# 开发模式
pnpm run dev                    # 同时启动前端和后端
pnpm run dev:backend            # 仅启动后端 (http://localhost:8934)
pnpm run dev:frontend           # 仅启动前端 (http://localhost:8173)

# 构建与启动
pnpm run build                  # 构建所有包
pnpm run start:backend          # 启动生产服务器
```

## ⚙️ 配置

### 环境变量

复制 `.env.example` 为 `.env` 并配置：

```env
# 后端配置
NODE_ENV=development
PORT=8934

# MySQL（工作流持久化必填）
DB_HOST=localhost
DB_PASSWORD=your_password

# MiniMax LLM（必填）
MINIMAX_API_KEY=your_minimax_api_key

# 前端配置 (packages/frontend/.env)
VITE_API_BASE_URL=/api
```

完整说明见 [docs/ENV.md](./docs/ENV.md)

### MiniMax 配置

详见 [OpenCode MiniMax 配置](./docs/opencode-minimax-config.md) 和 [SDK 认证](./packages/opencode-cli-sdk/AUTHENTICATION.md)

## 📡 API 端点

### OpenCode CLI

| 方法 | 端点                                 | 说明                       |
| ---- | ------------------------------------ | -------------------------- |
| GET  | `/health`                            | 服务器健康状态检查         |
| POST | `/api/opencode/verify`               | 验证 API Key 格式          |
| POST | `/api/opencode/execute`              | 执行 CLI 命令              |
| POST | `/api/opencode/cancel`               | 取消正在执行的命令         |
| GET  | `/api/opencode/browse`               | 浏览工作目录下的文件和目录 |
| GET  | `/api/opencode/executor-working-dir` | 获取执行器工作目录         |
| POST | `/api/opencode/mkdir`                | 创建目录                   |
| POST | `/api/opencode/workspaces/copy`      | 复制工作流 workspace       |

### 会话与统计

| 方法   | 端点                                | 说明                   |
| ------ | ----------------------------------- | ---------------------- |
| GET    | `/api/opencode/usage`               | 获取 API 使用统计      |
| GET    | `/api/opencode/sessions`            | 获取会话历史列表       |
| GET    | `/api/opencode/sessions/stats`      | 获取会话历史统计信息   |
| GET    | `/api/opencode/sessions/:sessionId` | 获取指定会话的详细信息 |
| DELETE | `/api/opencode/sessions/:sessionId` | 删除指定会话记录       |
| DELETE | `/api/opencode/sessions`            | 清空所有会话历史       |

### 其他模块

| 方法     | 端点                           | 说明                   |
| -------- | ------------------------------ | ---------------------- |
| GET/POST | `/api/skills/*`                | Skill 管理             |
| GET/POST | `/api/mcp-plugins/*`           | MCP 插件管理           |
| GET/POST | `/api/workflows/*`             | 工作流 CRUD 与执行     |
| GET      | `/api/workflow-descriptions/*` | 工作流描述（轻量列表） |
| GET/POST | `/api/executions/*`            | 执行状态与快照         |
| GET/POST | `/api/executor-images/*`       | 执行器镜像管理         |

## 🧪 测试

```bash
# 运行所有测试
pnpm test

# 监视模式
pnpm run test:watch

# 带覆盖率报告
pnpm run test:coverage

# 运行特定包的测试
pnpm run test:backend           # 仅后端测试
pnpm run test:frontend          # 仅前端测试
```

## 🔍 代码规范

```bash
# 类型检查
pnpm run type-check

# 代码检查
pnpm run lint

# 完整验证（类型检查 + Lint + 构建 + 测试）
./scripts/verify.sh
```

## 🏗️ 架构设计

### Docker 容器执行模式

工作流中的 CLI 节点在独立 Docker 容器中运行，与 backend 进程完全隔离：

```
┌─────────────┐     ┌─────────────────┐     ┌──────────────────┐
│   Frontend  │────▶│     Backend     │────▶│  Executor Docker │
│  (React)    │     │   (Express)     │     │    Container     │
└─────────────┘     └─────────────────┘     └──────────────────┘
                           │                        │
                           ▼                        ▼
                    ┌─────────────┐         ┌─────────────────┐
                    │    MySQL    │         │  OpenCode CLI   │
                    │  Database   │         │   (isolated)    │
                    └─────────────┘         └─────────────────┘
```

**优势：**

- ✅ 执行隔离：opencode 在独立容器中运行，不影响 backend 稳定性
- ✅ 单例复用：同一 executor 容器供多次执行复用，执行结束后不销毁
- ✅ 共享 workspace：executor 仅挂载 `/app/resources`（与 backend 共享同一宿主机目录）
- ✅ verify 仅做格式校验，实际验证在 executor 执行时进行

### 技术架构特点

- **Monorepo 架构** - pnpm workspaces 管理多个包
- **类型安全** - 全栈 TypeScript，Zod schema 校验
- **状态管理** - Zustand（前端状态）
- **完整测试** - 157 个测试用例，全部通过

## 📚 相关文档

| 文档                                                      | 说明                   |
| --------------------------------------------------------- | ---------------------- |
| [文档索引](./docs/README.md)                              | 所有文档的入口         |
| [前端 README](./packages/frontend/README.md)              | 前端功能、路由、API 表 |
| [OpenCode CLI SDK](./packages/opencode-cli-sdk/README.md) | SDK 使用说明           |
| [SDK 认证](./packages/opencode-cli-sdk/AUTHENTICATION.md) | 认证配置               |
| [Dev Container](./.devcontainer/README.md)                | 容器开发环境           |
| [开发指南](./docs/EXTENSION_GUIDE.md)                     | 扩展开发文档           |

## ❓ 常见问题

### Q: 「Open in Code Server」显示「文件夹不存在」？

Backend 与 Code Server 必须共享同一物理目录。确保 `WORKFLOW_RESOURCES_DIR` 配置正确，默认 `../resources` 使用项目根下的 `resources` 目录。

### Q: 工作流执行需要 Docker？

**是的**。工作流中的 opencodeCli 节点在独立 Docker 容器中运行，backend 需挂载 `/var/run/docker.sock`。

- **Docker Compose 部署**：已包含此配置
- **本地开发**：若无 Docker，工作流执行会失败并提示 "Docker is required for workflow execution"

### Q: 如何切换 AI 模型？

修改 `.env` 中的 `MINIMAX_API_KEY` 和相关配置，详见 [OpenCode MiniMax 配置](./docs/opencode-minimax-config.md)

## 📊 项目状态

- **测试用例数**：157 个（全部通过）
- **支持的 AI 模型**：MiniMax-M2.7（默认）

## 🤝 贡献

欢迎贡献！请参阅 [开发指南](./docs/EXTENSION_GUIDE.md) 了解如何扩展项目。

## 📄 许可证

MIT License

---

<p align="center">
  <i>如果您觉得这个项目有帮助，请给个 ⭐ Star 支持一下！</i>
</p>
