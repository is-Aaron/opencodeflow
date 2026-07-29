# OpenCodeflow 前端

基于 React 18 的前端应用，提供 OpenCode CLI SDK 的图形化 Web 界面。

> **文档角色**：本文件是 **OpenCode Web UI（页面、路由、API）** 的说明权威来源；仓库根 [README](../../README.md) 只做项目总览。

## 功能特性

### 核心页面

| 页面             | 路径                 | 功能                       |
| ---------------- | -------------------- | -------------------------- |
| **工作流编辑器** | `/workflow`          | 拖拽式设计和执行 AI 工作流 |
| **工作流列表**   | `/workflows`         | 管理和查看所有工作流       |
| **Skill 管理**   | `/skills`            | 管理共享 Skill             |
| **MCP 插件**     | `/mcp-plugins`       | 管理 MCP 插件配置          |
| **执行器镜像**   | `/executor-images`   | 管理 Docker 执行器镜像     |
| **执行历史**     | `/execution-history` | 查看工作流执行记录和快照   |

### CLI 执行器 (`/workflow`)

- **AI 模型选择** - 支持 MiniMax 等多种模型
- **提示词输入** - 灵活的指令输入框
- **文件引用管理** - 添加和管理引用的文件/文件夹
- **高级选项** - 流式输出、超时时间设置
- **配置导入导出** - 保存和加载常用配置
- **实时执行状态** - 显示执行进度和结果

## 快速开始

### 1. 安装依赖

```bash
# 在项目根目录
pnpm install
```

### 2. 启动服务

```bash
# 在项目根目录
pnpm run dev

# 或使用启动脚本
./scripts/start.sh
```

服务将在以下端口启动：

- 前端: http://localhost:8173
- 后端: http://localhost:8934

### 3. 配置 API Key（MiniMax）

仅 backend 配置 `MINIMAX_API_KEY`（前端不传）。详见 [OpenCode MiniMax 配置](../../docs/opencode-minimax-config.md)。

### 4. 开始使用

1. 访问 http://localhost:8173/workflow
2. 选择 AI 模型（可选）
3. 输入提示词，例如：`分析这个文件的性能问题并提供优化建议`
4. 添加文件引用
5. 点击"执行"按钮

## API 路由

后端提供以下 API 端点：

| 方法   | 端点                                | 说明                            |
| ------ | ----------------------------------- | ------------------------------- |
| POST   | `/api/opencode/verify`              | 检查 MINIMAX_API_KEY 是否已配置 |
| POST   | `/api/opencode/execute`             | 执行 CLI 命令                   |
| POST   | `/api/opencode/cancel`              | 取消正在执行的命令              |
| GET    | `/api/opencode/usage`               | 获取使用统计                    |
| GET    | `/api/opencode/sessions`            | 获取会话历史列表                |
| GET    | `/api/opencode/sessions/stats`      | 获取会话统计信息                |
| GET    | `/api/opencode/sessions/:sessionId` | 获取会话详情                    |
| DELETE | `/api/opencode/sessions/:sessionId` | 删除指定会话                    |
| DELETE | `/api/opencode/sessions`            | 清空所有会话历史                |

## 技术栈

| 层级             | 技术                      |
| ---------------- | ------------------------- |
| **UI 框架**      | React 18、TypeScript      |
| **构建工具**     | Vite                      |
| **路由**         | React Router              |
| **状态管理**     | Zustand                   |
| **工作流可视化** | ReactFlow (@xyflow/react) |

## 目录结构

```
packages/frontend/src/
├── pages/                    # 页面组件
│   ├── WorkflowEditor/       # 工作流编辑器
│   ├── Workflows/            # 工作流列表
│   ├── Skills/               # Skill 管理
│   ├── McpPlugins/           # MCP 插件管理
│   ├── ExecutorImages/       # 执行器镜像管理
│   └── ExecutionHistory/     # 执行历史
├── components/               # 通用组件
├── contexts/                 # React Context
├── services/                 # API 服务
├── stores/                   # Zustand 状态管理
├── hooks/                    # 自定义 Hooks
├── features/                 # 功能模块
│   └── workflowExecution/    # 工作流执行逻辑
├── executions/               # 运行中状态
├── executionSnapshot/        # 执行快照
└── executorImages/           # 执行器镜像
```

## 安全注意事项

1. **API Key** — 仅 backend 配置 `MINIMAX_API_KEY`，前端不存储
2. **文件修改** — 执行会修改工作区文件，请确保有备份
3. **建议在 Git 仓库中使用**，方便回滚更改

## 故障排除

### OpenCode CLI 不可用

如果看到"CLI 不可用"的提示：

```bash
# 确认已安装 OpenCode CLI
opencode --version

# 安装命令
curl -fsSL https://opencode.ai/install | bash

# 确认 ~/.opencode/bin 在 PATH 中
```

### API Key 验证失败

1. 检查 API Key 是否完整复制
2. 确认已在 MiniMax 平台生成 API Key，并在后端 `.env` 中配置 `MINIMAX_API_KEY`
3. 检查 OpenCode CLI 是否可用

### 执行超时

1. 增加超时时间设置（默认 5 分钟）
2. 检查网络连接
3. 尝试简化提示词或减少引用的文件

## 相关文档

- [根目录 README](../../README.md) - 项目总览
- [OpenCode MiniMax 配置](../../docs/opencode-minimax-config.md) - MiniMax 配置
- [SDK 认证](../../packages/opencode-cli-sdk/AUTHENTICATION.md) - 认证方式
- [工作流执行模块](./src/features/workflowExecution/README.md) - 执行逻辑详解
- [执行快照模块](./src/executionSnapshot/README.md) - 快照功能详解

## 许可证

MIT
