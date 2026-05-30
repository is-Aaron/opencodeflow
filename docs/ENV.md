# 环境变量说明

本文档说明 OpenCodeflow 项目使用的环境变量。示例配置见根目录 `.env.example`。

## 复制方式

```bash
cp .env.example .env
# 根目录 .env          → Docker 部署（backend env_file + compose 变量）
# packages/backend/   → 本地后端开发（dotenv）
# packages/frontend/  → 前端构建（Vite 注入 VITE_*）
```

## 变量列表

### 通用

| 变量       | 说明                        | 示例                         |
| ---------- | --------------------------- | ---------------------------- |
| `NODE_ENV` | 运行环境                    | `development` / `production` |
| `PORT`     | 后端 API 监听端口（容器内） | `8934`                       |

### 后端 API

| 变量                      | 说明                         | 示例                    |
| ------------------------- | ---------------------------- | ----------------------- |
| `CORS_ORIGINS`            | 允许跨域的前端地址，逗号分隔 | `http://localhost:8173` |
| `SHUTDOWN_TIMEOUT`        | 优雅关机超时 (ms)            | `30000`                 |
| `RATE_LIMIT_MAX_REQUESTS` | 每窗口请求数                 | `500`                   |
| `RATE_LIMIT_WINDOW_MS`    | 速率限制窗口时长 (ms)        | `900000`                |

### MySQL

| 变量          | 说明       | 示例                              |
| ------------- | ---------- | --------------------------------- |
| `DB_HOST`     | 数据库主机 | `localhost` / `mysql` (Docker 内) |
| `DB_PORT`     | 数据库端口 | `3306`                            |
| `DB_USER`     | 数据库用户 | `opencodeflow`                    |
| `DB_PASSWORD` | 数据库密码 | -                                 |
| `DB_NAME`     | 数据库名   | `opencodeflow`                    |

### Docker Compose 端口映射

| 变量                  | 说明                   | 示例    |
| --------------------- | ---------------------- | ------- |
| `FRONTEND_PORT`       | 前端 nginx 宿主机端口  | `28133` |
| `BACKEND_PORT`        | 后端 API 宿主机端口    | `28143` |
| `CODE_SERVER_PORT`    | Code Server 宿主机端口 | `28135` |
| `DB_PORT`             | MySQL 宿主机端口       | `3306`  |
| `MYSQL_ROOT_PASSWORD` | MySQL root 密码        | -       |

### 工作流 Workspace

| 变量                     | 说明                                | 示例           |
| ------------------------ | ----------------------------------- | -------------- |
| `WORKFLOW_RESOURCES_DIR` | 宿主机目录，挂载到 `/app/resources` | `../resources` |

### OpenCode CLI 配置

| 变量                        | 说明                           | 示例                                      |
| --------------------------- | ------------------------------ | ----------------------------------------- |
| `OPENCODE_CONFIG_SEED_PATH` | opencode.json 种子路径         | `/app/seed-opencode/opencode-config.json` |
| `OPENCODE_SKILLS_PATHS`     | OpenCode skills 路径，逗号分隔 | `/app/resources/skills`                   |

### Raccoon / Robot

| 变量                   | 说明                     | 示例                 |
| ---------------------- | ------------------------ | -------------------- |
| `ROBOT_IMAGE`          | Raccoon Docker 镜像名    | `opencodeflow-robot` |
| `OPENCODEFLOW_NETWORK` | Robot 加入的 Docker 网络 | `opencodeflow-net`   |

### MiniMax LLM（OpenCode 默认）

配置步骤、默认模型与 `docker/opencode-config.json` 关系见 [opencode-minimax-config.md](./opencode-minimax-config.md)。下表仅列变量名。

| 变量              | 说明             | 示例                            |
| ----------------- | ---------------- | ------------------------------- |
| `MINIMAX_API_KEY` | MiniMax API 密钥 | 必填，执行时注入 executor/robot |

### 前端 (packages/frontend/.env)

| 变量                | 说明         | 示例                       |
| ------------------- | ------------ | -------------------------- |
| `VITE_API_BASE_URL` | API 基础路径 | `/api`（开发时 Vite 代理） |
