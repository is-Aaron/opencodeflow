# OpenCode MiniMax 配置说明（工作流执行器）

> **单一事实来源（SSOT）**：MiniMax 行为、默认模型与 Key 注入方式以本文为准；环境变量名见 [ENV.md](./ENV.md) 表格；仓库内真实 OpenCode 配置以 **[`docker/opencode-config.json`](../docker/opencode-config.json)** 为准（勿在其它文档复制整份 JSON，避免与代码不同步）。

本项目的工作流执行器（Executor、Robot 容器）使用 OpenCode CLI，经 Anthropic 兼容端点调用 MiniMax。API Key 由 backend `.env` 中的 `MINIMAX_API_KEY` 注入容器，无需在前端配置。更多说明见 [MiniMax OpenCode 文档](https://platform.minimax.io/docs/coding-plan/opencode)。

## 1. 配置位置

- **Provider 配置**：`docker/opencode-config.json`（合并 MCP 时写入工作空间 `.opencode/opencode.json`）
- **API Key**：`MINIMAX_API_KEY` 环境变量（backend `.env` 或 compose `environment`）

## 2. 使用 MiniMax 模型

1. **设置 API Key（仅 backend 环境）**  
   在根目录 `.env` 或 `packages/backend/.env` 中添加：

   ```env
   MINIMAX_API_KEY=你的_MiniMax_API_Key
   ```

   Docker Compose 通过 `env_file` 加载时，backend 会将 `MINIMAX_API_KEY` 传入 executor/robot 容器。

2. **选择模型**  
   默认模型为 `minimax/MiniMax-M2.7`。可在工作流节点中选择「其他」并输入自定义 `provider/model`（须与 `docker/opencode-config.json` 中 `provider.minimax.models` 一致）。

3. **API 请求说明**  
   前端不传 API Key；调用统一使用 backend `.env` 中的 `MINIMAX_API_KEY`。

## 3. MiniMax Provider 配置（已内置）

`provider.minimax`、`baseURL`、`apiKey: "{env:MINIMAX_API_KEY}"` 及 `models` 以仓库 **[`docker/opencode-config.json`](../docker/opencode-config.json)** 为准。修改时请**只改该文件**，并在此文或 PR 说明中简述变更原因。

如需其他模型，在 `provider.minimax.models` 中增加条目即可。

## 4. 环境变量提示

配置前若存在 Anthropic 相关环境变量，可能与 MiniMax 冲突；参见 MiniMax 官方文档，按需清理 `ANTHROPIC_AUTH_TOKEN`、`ANTHROPIC_BASE_URL` 等。
