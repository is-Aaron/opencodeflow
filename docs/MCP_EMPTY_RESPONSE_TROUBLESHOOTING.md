# MCP 返回空数据导致 OpenAI 兼容 API 报错 - 排查与解决方案

## 问题现象

当 MCP 工具返回空或 null 的 content 时，OpenAI 兼容 API（如 MiniMax/Anthropic 等）会报错：

```
tool role content cannot be empty
```

或类似：

```
Invalid parameter: messages with role 'tool' must have non-empty content
```

## 根本原因

OpenAI Chat Completions API 要求：**tool role 消息的 `content` 字段不能为 null 或空字符串**。MCP 工具执行后，其结果会被转换为 tool role 消息发送给 API。若 MCP 工具返回的 `content` 为空、null 或仅空白，就会触发上述错误。

## 数据流

```
用户/MCP 插件 → OpenCode CLI → LLM API（OpenAI 兼容协议）
                   ↑
          opencodeflow-backend MCP (list_skills, load_workflow 等)
```

- **opencodeflow-backend MCP**：本平台提供的 MCP 服务，已在服务端对返回值做了空 content 防护
- **用户配置的 MCP 插件**：通过 `mcpPluginIds` 加入工作流的第三方 MCP 服务（如 cursor-ide-browser、GitLens 等），其返回值**未经过统一防护**

## 已实施的防护（opencodeflow-backend）

在 `packages/backend/src/mcp/server.ts` 中，所有工具都经过 `ensureNonEmptyContent()` 处理：

- `content` 为空或缺失 → 补全为 `[{ type: 'text', text: '{}' }]`
- 所有 `text` 类型的项为空或仅空白 → 替换为 `'{}'`
- 确保至少有一个非空 text 块

因此，**opencodeflow-backend 自身的 MCP 工具不应再返回空 content**。若仍出现错误，多半来自其他 MCP 插件或网络/调用异常。

## 排查步骤

### 1. 确认是否来自 opencodeflow-backend

- 若当前仅使用 Robot（Raccoon）对话，且未在工作流中配置 `mcpPluginIds`，则 MCP 调用应只来自 opencodeflow-backend
- 检查 Backend 日志中是否有 `list_skills`、`load_workflow`、`list_mcp_plugins` 等错误
- 若 Backend 日志正常，而错误仍出现，考虑网络超时或容器间连通性

### 2. 确认是否来自用户 MCP 插件

- 若工作流中配置了 `mcpPluginIds`（例如 cursor-ide-browser、GitLens），则可能是这些插件返回空 content
- **快速验证**： temporarily 移除所有 `mcpPluginIds`，仅保留 opencodeflow-backend，观察是否仍报错
- 若移除后不再报错，可逐一加回插件，定位具体插件

### 3. 检查网络与连通性

- Robot 容器通过 `http://opencodeflow-backend:8934/api/mcp` 访问 Backend MCP
- 确保同一 Docker 网络中，容器可解析并访问 `opencodeflow-backend`
- 超时或连接失败时，OpenCode 可能收到空/异常响应，进而导致 API 报错

### 4. 检查 Backend 健康

```bash
# 在 backend 容器内
curl -s http://localhost:8934/health  # 若存在健康检查端点
```

## 解决方案

### 方案 A：仅使用 opencodeflow-backend（Robot 对话）

- Robot 默认使用 opencodeflow-backend，已做空 content 防护
- 若仍报错，重点检查：
  - Backend 是否正常启动、是否可达
  - 容器网络、防火墙、代理配置
  - Backend 日志中是否有异常堆栈

### 方案 B：排查并替换有问题的 MCP 插件

1. 按排查步骤 2，定位返回空 content 的 MCP 插件
2. 尝试更新该插件到最新版本
3. 查阅该插件的文档或 GitHub，确认是否存在“无结果时返回空”的行为
4. 若无法修复，临时从 `mcpPluginIds` 中移除该插件

### 方案 C：为第三方 MCP 添加统一防护（需改 OpenCode）

- 问题来源于 OpenCode 在转发 MCP 工具结果时未对空 content 做归一化
- 长期方案：在 OpenCode 上游增加对 MCP 工具返回 content 的校验和兜底（类似 `ensureNonEmptyContent`）
- 可在 OpenCode 的 GitHub 仓库提交 issue 或 PR，说明 OpenAI 兼容 API 对 tool role content 的要求

### 方案 D：增强占位符可读性（可选）

当前 opencodeflow-backend 使用 `'{}'` 作为占位符。若怀疑某些客户端或 SDK 对极简 JSON 仍有歧义，可考虑改为更具语义的值，例如：

```typescript
const EMPTY_PLACEHOLDER = '{"result":"ok","data":null}';
```

该修改仅影响 opencodeflow-backend，不会影响第三方 MCP 插件。

## 快速检查清单

- [ ] 当前是否使用了 `mcpPluginIds`？若有，尝试逐个禁用
- [ ] Backend 日志中是否有 MCP 相关错误或超时
- [ ] Robot 容器能否访问 `opencodeflow-backend:8934`
- [ ] MiniMax API Key 是否配置正确（`MINIMAX_API_KEY`）
- [ ] 是否在非首次对话中出现（可能是 session 中累积的 tool call 顺序异常）

## 相关文件

| 文件                                                             | 说明                                                                         |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `packages/backend/src/mcp/server.ts`                             | MCP 服务端、`ensureNonEmptyContent` 实现                                     |
| `packages/backend/src/utils/mcpMerge.ts`                         | MCP 配置合并、写入 .opencode/opencode.json                                   |
| `docker/opencode-config.json`                                    | OpenCode provider（如 MiniMax）种子配置                                      |
| `packages/backend/src/controllers/opencode/executeController.ts` | Execute MCP 准备逻辑（skills.paths；Robot 时额外 RACCOON_MCP_EXTRA_SERVERS） |
