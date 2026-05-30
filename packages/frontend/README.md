# OpenCode CLI SDK 前端界面

基于 `opencode-cli-sdk` 实现的完整前端交互界面，提供友好的 Web UI 来使用 OpenCode CLI 的各项功能。

> **文档角色**：本文件是 **OpenCode Web UI（页面、路由、OpenCode API）** 的说明权威来源；仓库根 [README](../../README.md) 只做项目总览。MiniMax 与 `MINIMAX_API_KEY` 的完整说明见 [OpenCode MiniMax 配置](../../docs/opencode-minimax-config.md)，勿在其它文档重复粘贴长段配置。

## 功能特性

### 1. CLI 执行器 (`/workflow`)

完整的 CLI 命令执行界面，支持：

- ✅ **AI 模型选择** - 支持 MiniMax 等多种模型
- ✅ **提示词输入** - 灵活的指令输入框
- ✅ **文件引用管理** - 添加和管理引用的文件/文件夹
  - 支持相对路径和绝对路径
  - 自动识别图像和媒体文件
  - 可添加文件描述
- ✅ **高级选项**
  - 流式输出（固定 stream-json）
  - 超时时间设置
- ✅ **配置导入导出** - 保存和加载常用配置
- ✅ **实时执行状态** - 显示执行进度和结果
- ✅ **详细结果展示** - 显示输出、错误、修改的文件列表等

## 快速开始

### 1. 安装依赖

```bash
# 在项目根目录
pnpm install

# 或者分别安装
cd packages/frontend && pnpm install
cd packages/backend && pnpm install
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

仅 backend 配置 `MINIMAX_API_KEY`（前端不传）。步骤与模型说明见 [OpenCode MiniMax 配置](../../docs/opencode-minimax-config.md)。

### 4. 开始使用

#### 基础执行示例

1. 访问 http://localhost:8173/workflow
2. 选择 AI 模型（可选）
3. 输入提示词，例如：
   ```
   分析这个文件的性能问题并提供优化建议
   ```
4. 添加文件引用：
   ```
   文件路径: src/app.ts
   描述: 主应用文件
   ```
5. 点击"执行"按钮

#### 自定义操作示例

使用 CLI 执行器进行代码重构：

1. 访问 http://localhost:8173/workflow
2. 选择 AI 模型（可选）
3. 输入提示词：
   ```
   将此代码重构为现代 ES6+ 语法，使用 async/await 替代回调
   ```
4. 添加文件引用：
   ```
   文件路径: src/legacy-code.js
   ```
5. 点击"执行"
6. 查看执行结果

## 配置管理

### 导出配置

在 CLI 执行器页面，点击"导出配置"按钮，会下载一个 JSON 文件，包含：

- AI 模型
- 提示词
- 文件引用列表
- 高级选项

### 导入配置

点击"导入配置"按钮，选择之前导出的 JSON 文件，所有配置将被恢复。

## API 路由

后端提供以下 API 端点：

```
POST   /api/opencode/verify                    - 检查 backend MINIMAX_API_KEY 是否已配置
POST   /api/opencode/execute                   - 执行 CLI 命令
GET    /api/opencode/usage                     - 获取使用统计
GET    /api/opencode/sessions                  - 获取会话历史列表
GET    /api/opencode/sessions/stats            - 获取会话统计信息
GET    /api/opencode/sessions/:sessionId       - 获取会话详情
DELETE /api/opencode/sessions/:sessionId       - 删除指定会话
DELETE /api/opencode/sessions                  - 清空所有会话历史
```

（Key 来源同上：仅 backend `MINIMAX_API_KEY`。）

## 技术栈

### 前端

- React 18
- TypeScript
- React Router
- Vite

### 后端

- Express
- TypeScript
- OpenCode CLI SDK (opencode-cli-sdk)

## 目录结构

```
packages/
├── frontend/
│   ├── src/
│   │   ├── pages/
│   │   │   └── OpenCodeCliExecutor.tsx    # CLI 执行器页面
│   │   ├── styles/
│   │   │   └── OpenCodeCliExecutor.css
│   │   └── App.tsx
│   └── package.json
├── backend/
│   ├── src/
│   │   ├── routes/
│   │   │   └── opencode.ts                # CLI API 路由
│   │   ├── controllers/opencode/          # 执行、验证、browse 等
│   │   └── workflow/                    # DockerNodeExecutor（executor 容器内执行）
│   └── package.json
└── opencode-cli-sdk/                      # OpenCode CLI SDK
    └── src/
        ├── index.ts
        ├── types.ts
        └── ...
```

## 安全注意事项

1. **API Key** — 见上文步骤 3 与 [OpenCode MiniMax 配置](../../docs/opencode-minimax-config.md)；前端不存储业务侧 MiniMax Key。

2. **文件修改**
   - 执行会修改工作区文件，请确保有备份
   - 建议在 Git 仓库中使用，方便回滚更改

## 故障排除

### OpenCode CLI 不可用

如果看到"CLI 不可用"的提示：

1. 确认已安装 OpenCode CLI：

   ```bash
   opencode --version
   ```

2. 安装命令：

   ```bash
   curl -fsSL https://opencode.ai/install | bash
   ```

3. 确认 `~/.opencode/bin` 在 PATH 中（OpenCode 安装到此目录）

### API Key 验证失败

1. 检查 API Key 是否完整复制
2. 确认已在 MiniMax 平台生成 API Key，并在后端 `.env` 中配置 `MINIMAX_API_KEY`
3. 检查 OpenCode CLI 是否可用

### 执行超时

1. 增加超时时间设置（默认 5 分钟）
2. 检查网络连接
3. 尝试简化提示词或减少引用的文件

## 示例场景

### 场景 1: 代码质量检查

```
页面: CLI 执行器
提示词: 分析此代码的质量、潜在问题和性能优化建议
文件: src/components/UserList.tsx
```

### 场景 2: 重构遗留代码

```
页面: CLI 执行器
提示词: 将此代码重构为 TypeScript，使用 async/await，添加错误处理
文件: src/legacy/old-api.js
```

### 场景 3: 添加文档

```
页面: CLI 执行器
提示词: 为所有导出的函数添加完整的 JSDoc 注释，包括参数、返回值和示例
文件: src/utils/string.ts
```

## 已实现功能

- ✅ 流式输出显示
- ✅ 会话管理（历史、详情、删除）
- ✅ 工作流列表与编辑
- ✅ 图像/媒体文件引用

## 贡献

欢迎提交 Issue 和 Pull Request！

## 许可证

MIT
