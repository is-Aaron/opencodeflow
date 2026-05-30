# Dev Container 配置说明

这个项目包含了完整的 VS Code Dev Container 配置，可以在容器化的开发环境中工作。

## 什么是 Dev Container？

Dev Container 是 VS Code 的一个功能，它允许你在 Docker 容器中开发，确保所有团队成员都使用相同的开发环境。

## 前置要求

1. **Visual Studio Code** (或 VS Code Insiders)
2. **Docker Desktop** - 确保已安装并正在运行
3. **Dev Containers 扩展** - 在 VS Code 中安装 "Dev Containers" 扩展

## 如何使用

### 方式 1: 打开现有项目

1. 在 VS Code 中打开项目根目录
2. VS Code 会检测到 `.devcontainer` 目录并提示是否在容器中重新打开
3. 点击 "Reopen in Container" 或 "在容器中重新打开"
4. 等待容器构建和配置完成（首次可能需要几分钟）

### 方式 2: 通过命令面板

1. 按 `Cmd+Shift+P` (Mac) 或 `Ctrl+Shift+P` (Windows/Linux)
2. 输入并选择 "Dev Containers: Reopen in Container"
3. 等待容器启动

### 方式 3: 克隆仓库到容器

1. 按 `Cmd+Shift+P` (Mac) 或 `Ctrl+Shift+P` (Windows/Linux)
2. 输入 "Dev Containers: Clone Repository in Container Volume"
3. 输入 Git 仓库 URL
4. VS Code 会自动在容器中克隆并打开项目

## 配置说明

### 包含的工具和扩展

#### 开发工具

- Node.js 20 (LTS)
- pnpm（包管理器）, typescript, ts-node, tsx, nodemon
- Git, GitHub CLI
- Zsh with Oh My Zsh

#### VS Code 扩展

- **TypeScript/JavaScript**:
  - ESLint
  - Prettier
  - Error Lens

- **React 开发**:
  - ES7+ React/Redux/React-Native snippets
  - Auto Rename Tag
  - Tailwind CSS IntelliSense

- **Git 工具**:
  - GitLens
  - Git Graph

- **代码质量**:
  - Code Spell Checker
  - TODO Highlight

- **实用工具**:
  - Path Intellisense
  - npm Intellisense
  - Import Cost
  - REST Client

### 端口转发

容器自动转发以下端口：

- **8934** - 后端 API 服务器
- **8173** - 前端开发服务器（Vite）

访问方式：

- 后端 API: http://localhost:8934
- 前端: http://localhost:8173

### 卷挂载

为了提高性能，`node_modules` 目录使用命名卷存储：

- `opencodeflow_node_modules_root` - 根目录的 node_modules
- `opencodeflow_node_modules_frontend` - 前端的 node_modules
- `opencodeflow_node_modules_backend` - 后端的 node_modules

### 自动执行的命令

- **postCreateCommand**: 容器创建后自动运行 `pnpm install`
- **postStartCommand**: 容器启动后显示欢迎信息

## 启动开发服务器

在容器内打开终端，然后运行：

```bash
# 使用启动脚本（推荐）
./scripts/start.sh

# 或使用 pnpm 命令
pnpm run dev           # 同时启动前后端
pnpm run dev:backend   # 仅启动后端
pnpm run dev:frontend  # 仅启动前端
```

## 常见问题

### Q: 首次启动很慢？

A: 首次启动需要下载 Docker 镜像和安装依赖，这是正常的。后续启动会快很多。

### Q: 如何重建容器？

A:

1. 按 `Cmd+Shift+P` (Mac) 或 `Ctrl+Shift+P` (Windows/Linux)
2. 选择 "Dev Containers: Rebuild Container"

### Q: 如何退出容器？

A:

1. 按 `Cmd+Shift+P` (Mac) 或 `Ctrl+Shift+P` (Windows/Linux)
2. 选择 "Dev Containers: Reopen Folder Locally"

### Q: 容器内的更改会影响本地文件吗？

A: 是的，项目文件是通过卷挂载的，所以容器内的更改会同步到本地。

### Q: Git 配置如何处理？

A: 你的 SSH 密钥会自动挂载到容器中（只读），所以可以直接使用 Git 操作。

## 自定义配置

你可以修改以下文件来自定义开发环境：

- **devcontainer.json** - VS Code 和容器配置
- **Dockerfile** - Docker 镜像配置
- **docker-compose.yml** - Docker Compose 配置

## 性能优化建议

1. **使用命名卷**: 已配置，无需额外操作
2. **排除文件监控**: 已在 VS Code 设置中配置
3. **缓存层**: Dockerfile 已优化缓存层

## 故障排除

### 端口冲突

如果端口被占用，可以在 `docker-compose.yml` 中修改端口映射：

```yaml
ports:
  - '9001:8934' # 将本地 9001 映射到容器 8934
  - '9002:8173' # 将本地 9002 映射到容器 8173
```

### 权限问题

容器使用 `node` 用户运行，这应该避免了大多数权限问题。

### 依赖安装失败

尝试重建容器：

```bash
# 在容器终端中
rm -rf node_modules
pnpm install
```

## 更多资源

- [VS Code Dev Containers 文档](https://code.visualstudio.com/docs/devcontainers/containers)
- [Dev Container 规范](https://containers.dev/)
- [Docker 文档](https://docs.docker.com/)
