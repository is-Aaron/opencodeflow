# OpenCodeflow 文档索引

从这里可以跳转到仓库内所有主要说明文档。根目录 [README.md](../README.md) 提供快速开始、技术栈与常用命令；本页按**主题**归类，便于按需查阅。

## 文档维护约定

| 主题                                 | 权威文档                                                                                      | 其它文档应                                         |
| ------------------------------------ | --------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| 环境变量名与表格式说明               | [ENV.md](./ENV.md)                                                                            | 只链接，不复制整表                                 |
| MiniMax、默认模型、executor Key 注入 | [opencode-minimax-config.md](./opencode-minimax-config.md)                                    | 不复制 `docker/opencode-config.json` 全文          |
| OpenCode CLI SDK 用法与认证          | [packages/opencode-cli-sdk/AUTHENTICATION.md](../packages/opencode-cli-sdk/AUTHENTICATION.md) | FAQ 以认证文档为准                                 |
| 前端页面、路由、OpenCode HTTP API    | [packages/frontend/README.md](../packages/frontend/README.md)                                 | 根 README 只写一句并链到本文件                     |
| 工作流 JSON / Raccoon                | [RACCOON_WORKFLOW_SPEC.md](./RACCOON_WORKFLOW_SPEC.md)                                        | 与 [EXTENSION_GUIDE.md](./EXTENSION_GUIDE.md) 分工 |

新增专题时：在本文对应小节加一行，并避免与上表「权威文档」整段重复。

---

## 入门与配置

| 文档                                                       | 说明                                                   |
| ---------------------------------------------------------- | ------------------------------------------------------ |
| [ENV.md](./ENV.md)                                         | 环境变量完整说明（根目录、backend、frontend、Compose） |
| [opencode-minimax-config.md](./opencode-minimax-config.md) | MiniMax LLM（默认模型、API Key 注入、执行侧行为）      |
| [.devcontainer/README.md](../.devcontainer/README.md)      | Dev Container 开发环境                                 |

---

## 工作流与对外 API

| 文档                                                           | 说明                                                     |
| -------------------------------------------------------------- | -------------------------------------------------------- |
| [API_WORKFLOW_DESCRIPTIONS.md](./API_WORKFLOW_DESCRIPTIONS.md) | **HTTP 调用方**：列出工作流、触发执行、轮询任务结果      |
| [RACCOON_WORKFLOW_SPEC.md](./RACCOON_WORKFLOW_SPEC.md)         | Raccoon `load_workflow` 工具使用的工作流 JSON 规范       |
| [EXTENSION_GUIDE.md](./EXTENSION_GUIDE.md)                     | 扩展功能：新 API、页面、共享类型、工作流节点、数据库迁移 |

---

## MCP 与 OpenCode 集成

| 文档                                                                             | 说明                                      |
| -------------------------------------------------------------------------------- | ----------------------------------------- |
| [MCP_NODE_TO_OPENCODE_JSON_CHAIN.md](./MCP_NODE_TO_OPENCODE_JSON_CHAIN.md)       | MCP 配置如何落到 `opencode.json` 的数据流 |
| [MCP_EMPTY_RESPONSE_TROUBLESHOOTING.md](./MCP_EMPTY_RESPONSE_TROUBLESHOOTING.md) | MCP 返回空内容的排查步骤                  |

---

## 包与源码说明

### 后端

| 文档                                                                                                      | 说明              |
| --------------------------------------------------------------------------------------------------------- | ----------------- |
| [packages/backend/ARCHITECTURE.md](../packages/backend/ARCHITECTURE.md)                                   | 后端架构          |
| [packages/backend/src/mcp/README.md](../packages/backend/src/mcp/README.md)                               | MCP 服务与工具    |
| [packages/backend/src/executions/README.md](../packages/backend/src/executions/README.md)                 | 执行状态模块      |
| [packages/backend/src/executionSnapshots/README.md](../packages/backend/src/executionSnapshots/README.md) | 执行快照          |
| [packages/backend/src/executorImages/README.md](../packages/backend/src/executorImages/README.md)         | Executor 镜像管理 |
| [packages/backend/src/db/migrations/README.md](../packages/backend/src/db/migrations/README.md)           | 数据库迁移        |
| [packages/backend/tests/README.md](../packages/backend/tests/README.md)                                   | 后端测试          |

### 前端

| 文档                                                                                                                        | 说明           |
| --------------------------------------------------------------------------------------------------------------------------- | -------------- |
| [packages/frontend/README.md](../packages/frontend/README.md)                                                               | 前端功能与路由 |
| [packages/frontend/src/executions/README.md](../packages/frontend/src/executions/README.md)                                 | 前端执行模块   |
| [packages/frontend/src/features/workflowExecution/README.md](../packages/frontend/src/features/workflowExecution/README.md) | 工作流执行 UI  |
| [packages/frontend/tests/README.md](../packages/frontend/tests/README.md)                                                   | 前端测试       |

### 共享与 OpenCode CLI SDK

| 文档                                                                                          | 说明                        |
| --------------------------------------------------------------------------------------------- | --------------------------- |
| [packages/shared/src/workflow/README.md](../packages/shared/src/workflow/README.md)           | 工作流模型与 Zod Schema     |
| [packages/opencode-cli-sdk/README.md](../packages/opencode-cli-sdk/README.md)                 | SDK API、快速参考与示例索引 |
| [packages/opencode-cli-sdk/AUTHENTICATION.md](../packages/opencode-cli-sdk/AUTHENTICATION.md) | Provider 与认证配置         |
| [packages/opencode-cli-sdk/tests/README.md](../packages/opencode-cli-sdk/tests/README.md)     | SDK 测试                    |

---

## 基础设施、Docker 与示例

| 文档                                                          | 说明                           |
| ------------------------------------------------------------- | ------------------------------ |
| [docker/mysql/init/README.md](../docker/mysql/init/README.md) | MySQL 初始化与 migrations 关系 |
| [examples/README.md](../examples/README.md)                   | 节点与工作流配置示例           |

**容器内 Cursor 技能种子**（供镜像或初始化脚本使用）：

- [create-rule](../docker/seed-skills/create-rule/SKILL.md)、[create-skill](../docker/seed-skills/create-skill/SKILL.md)、[create-subagent](../docker/seed-skills/create-subagent/SKILL.md)
- [migrate-to-skills](../docker/seed-skills/migrate-to-skills/SKILL.md)、[update-opencode-settings](../docker/seed-skills/update-opencode-settings/SKILL.md)
