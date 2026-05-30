# MCP 服务（Raccoon 工作流推送）

本模块为 Raccoon（Robot 容器内的 OpenCode agent）提供 MCP 协议服务，支持 `list_skills`、`list_mcp_plugins`、`add_mcp_plugin`、`load_workflow`、`get_active_workflow` 工具调用及前端 SSE 推送。

## 文件说明

| 文件                    | 职责                                                                                                                                       |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `server.ts`             | MCP 服务端、`list_skills` / `list_mcp_plugins` / `add_mcp_plugin` / `load_workflow` / `get_active_workflow` 工具实现、Streamable HTTP 处理 |
| `activeContextStore.ts` | 方案 D：按 clientId 存储 execute 请求附带的活跃工作流快照，供 `get_active_workflow` 读取                                                   |
| `workflowStore.ts`      | 内存工作流存储、`workflow-loaded` 事件（含 mode、targetWorkflowId）                                                                        |
| `router.ts`             | Express 路由：`/mcp`（MCP 协议）、`/mcp/workflow-events`（SSE）、`/mcp/workflows`（调试）                                                  |

## 依赖

- `@modelcontextprotocol/sdk`：MCP 协议实现
- `@workspace/shared/workflow`：WorkflowSchema 校验

## list_skills

- **用途**：获取平台可用的共享 Skill 列表（id、name、description、path）
- **调用方**：Raccoon 在首次对话时主动调用一次，用于了解可用 Skill；生成 opencodeCli 节点时在 `skillReferences` 中使用返回的 `path`
- **数据源**：`skillStorage`（`/app/resources/skills`）

## list_mcp_plugins

- **用途**：获取平台可用的 MCP 插件列表（id、name、description、serverConfig、requiredVariables、tags）
- **调用方**：Raccoon 需要为 opencodeCli 节点配置 MCP 能力时调用；若无现成插件可复用，可调用 `add_mcp_plugin` 添加
- **数据源**：`mcpPluginStorage`（`/app/resources/mcp-plugins`）

## add_mcp_plugin

- **用途**：添加新的 MCP 插件到平台
- **调用方**：Raccoon 在 `list_mcp_plugins` 无可复用插件时，根据用户需求创建插件；创建后可在 opencodeCli 的 `mcpPluginIds` 中引用
- **入参**：name（必填）、description、serverConfig（remote 需 url，local 需 command）、requiredVariables、tags

## 方案 D（对话编辑活跃工作流）

- **数据来源**：前端 RobotChat 在 execute 请求中附带 `metadata: { clientId, activeWorkflow }`；Backend 仅在 `executorImageId === 'system:robot'` 时写入 `activeContextStore`
- **get_active_workflow**：按 clientId 查表返回快照；clientId 会做 trim，空则返回 null
- **load_workflow replace**：传入 `mode: "replace"` 和 `targetWorkflowId`，event 携带两者，前端匹配时自动替换画布

## 空 Content 防护

- OpenAI 兼容 API 要求 tool role 的 `content` 不能为空，否则报 `tool role content cannot be empty`
- 所有工具返回值均通过 `ensureNonEmptyContent()` 处理：空 content 会被替换为 `[{ type: 'text', text: '{}' }]`
- 若仍出现该错误，多半来自用户配置的 MCP 插件（`mcpPluginIds`）。参见 `docs/MCP_EMPTY_RESPONSE_TROUBLESHOOTING.md` 排查第三方 MCP 与网络

## 扩展

- 新增 MCP 工具：在 `createMcpServer()` 中 `server.registerTool()`
- 持久化：可在 `addWorkflow` 中增加存储逻辑（当前为内存）
