# 节点 MCP 配置 → opencode.json 链路分析

从「在 opencodeCli 节点挂载 MCP」到「执行时 .opencode/opencode.json 写入 mcp 字段」的完整数据流。

## 核心语义（闭合系统）

- **唯一写入路径**：`workspaces/{workspaceId}/.opencode/opencode.json`（宿主机：`workflows/{wfId}/containers/{ctId}/workspaces/{wsId}/.opencode/opencode.json`）
- **执行即挂载**：执行到什么节点就动态挂载什么 mcp 配置；每次执行到 opencodeCli 节点时，先写入该节点的 mcp，再运行 opencode
- **种子不覆盖**：`ensureOpenCodeConfigInWorkspace` 仅在目标文件不存在时复制种子，已存在则跳过
- **多节点共享 workspace**：后执行节点会覆盖前节点的 mcp（mcp 为动态挂载，每次执行使用当前节点的配置）

---

## 1. 前端：配置面板保存

| 步骤 | 位置                              | 说明                                                                                             |
| ---- | --------------------------------- | ------------------------------------------------------------------------------------------------ |
| 1.1  | `NodeConfigPanel.tsx`             | 用户选择 MCP → `mcpPluginIds` state                                                              |
| 1.2  | `handleSave()`                    | 构建 `updatedNode.config`，含 `mcpPluginIds: mcpPluginIds.length > 0 ? mcpPluginIds : undefined` |
| 1.3  | `onSave(updatedNode)`             | 调用 `handleSaveNode`（WorkflowEditorPage）                                                      |
| 1.4  | `handleSaveNode`                  | 调用 `saveNodeToCanvas({ ...node, name })`                                                       |
| 1.5  | `useWorkflowNodes.handleSaveNode` | `setNodes` 更新对应节点，`data.config = node.config`（含 mcpPluginIds）                          |
| 1.6  | React 状态                        | `nodes` 中该节点的 `data.config.mcpPluginIds` 已更新                                             |

**重要**：点击配置面板的「Save」后，React 状态 `nodes` 才会更新。未点 Save 就执行时，节点仍为旧配置。

---

## 2. 前端：执行工作流

| 步骤 | 位置                                   | 说明                                                                                          |
| ---- | -------------------------------------- | --------------------------------------------------------------------------------------------- |
| 2.1  | `useWorkflowExecution.executeWorkflow` | 从当前画布构建 workflow                                                                       |
| 2.2  | 构建 workflow                          | `workflow = { nodes: nodes.map(serializeNode), edges, ... }`                                  |
| 2.3  | `serializeNode`                        | `workflowSerializers.ts`：`config = node.data.config`，对 opencodeCli 做规范化后作为 `config` |
| 2.4  | 结果                                   | `workflow.nodes[].config` 包含 `mcpPluginIds`                                                 |

**数据来源**：执行使用的是 **内存中的 `nodes`**（画布状态），工作流保存到 API。只要配置面板 Save 过，`nodes` 就有最新 config。

---

## 3. API 请求

| 步骤 | 位置                               | 说明                                                                  |
| ---- | ---------------------------------- | --------------------------------------------------------------------- |
| 3.1  | `workflowRunApi.runWorkflowStream` | `POST /api/workflows/execute/stream`                                  |
| 3.2  | body                               | `{ workflow, startNodeId, workflowIdForContainer, ... }`              |
| 3.3  | 序列化                             | `JSON.stringify(body)`，workflow 完整含 `nodes[].config.mcpPluginIds` |

---

## 4. 后端：解析与执行

| 步骤 | 位置                                                  | 说明                                                              |
| ---- | ----------------------------------------------------- | ----------------------------------------------------------------- |
| 4.1  | `workflowController.runWorkflowStreamHandler`         | 读取 `req.body.workflow`                                          |
| 4.2  | `WorkflowSchema.safeParse(workflow)`                  | Zod 校验，`OpenCodeCliNodeConfigSchema` 含 `mcpPluginIds`，会保留 |
| 4.3  | `runWorkflowStream(workflowData, ...)`                | `workflow/workflowRunner.ts`                                      |
| 4.4  | `createDockerNodeExecutor(apiKey, effectiveWorkflow)` | 传入解析后的 workflow                                             |
| 4.5  | `WorkflowExecutor`                                    | 遍历 `workflow.nodes` 执行各节点                                  |

---

## 5. opencodeCli 节点执行

| 步骤 | 位置                                                 | 说明                                                                                             |
| ---- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| 5.1  | `DockerNodeExecutor.executeOpenCodeCliNode`          | 入参为 `node: OpenCodeCliNode`（来自 workflow.nodes）                                            |
| 5.2  | `ensureOpenCodeConfigInWorkspace(workspaceRootPath)` | 若 `.opencode/opencode.json` 不存在则复制种子，已存在则跳过                                      |
| 5.3  | `prepareMcpForNode` 调用                             | `prepareMcpForNode(workspaceRootPath, node.config.mcpPluginIds, node.config.mcpPluginVars, ...)` |
| 5.4  | `mcpMerge.prepareMcpForNode`                         | `ids = mcpPluginIds?.filter(id => id?.trim()) ?? []`                                             |
| 5.5  | `mergeMcpConfig(ids, ...)`                           | 按 id 从 `mcpPluginStorage.findById(id)` 加载插件                                                |
| 5.6  | `writeOpenCodeJson`                                  | 合并 baseConfig + opencodeMcp，写入 `workspaceRoot/.opencode/opencode.json`                      |
| 5.7  | 容器内 `opencode run`                                | 通过 `OPENCODE_CONFIG=/workspaces/{wsId}/.opencode/opencode.json` 读取 mcp 并动态挂载            |

---

## 6. 可能断链的环节

### 6.1 前端未保存节点

- **现象**：配置了 MCP 但未点 Save 就执行
- **原因**：`nodes` 中的节点仍是旧 config，`mcpPluginIds` 为空
- **处理**：在配置面板修改后必须点 Save

### 6.2 插件 ID 在平台中不存在

- **现象**：Backend 日志出现 `MCP plugin "xxx" not found, skipping`
- **原因**：`mcpPluginStorage.findById(id)` 返回 null，插件不在 `resources/mcp-plugins/`（Docker 为 `/app/resources/mcp-plugins`）
- **处理**：确认插件 ID 与 MCP Plugins 页一致；seed 插件需由 entrypoint 正确拷贝到 mcp-plugins

### 6.3 插件格式被跳过

- **现象**：日志出现 `MCP server "xxx" skipped: must be OpenCode format (type: local|remote)`
- **原因**：插件 `serverConfig` 的 `type` 非 `remote`/`local`，且非 `streamableHttp`/`sse`/`http`（已支持映射为 remote）
- **处理**：检查插件 JSON 的 `serverConfig.type` 和 `url`/`command`

### 6.4 执行时用的不是当前画布

- **场景**：继续执行（Resume）等
- **说明**：用的是任务/暂停时保存的 workflow 快照，不是当前编辑器的 `nodes`
- **处理**：需在保存/部署任务前确认 MCP 已配置并已保存

### 6.5 Equip MCP 的 isToolOnly 保存

- **代码**：`focusSection === 'mcp'` 时走 `isToolOnly` 分支，合并 `configWithoutMode` + `mcpPluginIds`
- **说明**：会正确合并已有 config 与新的 mcpPluginIds，逻辑无误

### 6.6 mcp 为空时的诊断日志

当 opencode.json 中 `mcp: {}` 时，Backend 会输出 INFO 日志帮助定位：

| 日志内容                                                       | 含义                                                 | 处理                                                                            |
| -------------------------------------------------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------- |
| `MCP 写入为空：节点未配置 mcpPluginIds`                        | 请求中未携带 mcpPluginIds                            | 在配置面板选择 MCP 并**点击 Save** 后执行                                       |
| `MCP 写入为空：节点配置了 mcpPluginIds 但插件未找到或格式不符` | mcpPluginIds 有值但 mergeMcpConfig 未产出任何 server | 检查 mcp-plugins 目录是否有对应插件；检查插件 serverConfig 是否为 OpenCode 格式 |

---

## 7. 链路摘要图

```
[NodeConfigPanel] 用户选择 MCP
       ↓
handleSave() → updatedNode.config.mcpPluginIds
       ↓
handleSaveNode → saveNodeToCanvas(node)
       ↓
setNodes → nodes[].data.config.mcpPluginIds  ✓ 内存更新
       ↓
executeWorkflow → workflow = { nodes: nodes.map(serializeNode) }
       ↓
serializeNode → config 含 mcpPluginIds
       ↓
POST /api/workflows/execute/stream { workflow }
       ↓
WorkflowSchema.safeParse → 保留 mcpPluginIds
       ↓
createDockerNodeExecutor(workflow)
       ↓
executeOpenCodeCliNode(node) → node.config.mcpPluginIds
       ↓
ensureOpenCodeConfigInWorkspace（不存在则复制种子）
       ↓
prepareMcpForNode(workspaceRoot, node.config.mcpPluginIds, ...)
       ↓
mergeMcpConfig → mcpStorage.findById(id) 加载插件
       ↓
writeOpenCodeJson → .opencode/opencode.json 写入 mcp（执行到什么节点就挂载什么 mcp）
```

---

## 8. 调试检查清单

1. **配置面板**：选好 MCP 后是否点击了 Save？
2. **React 状态**：执行时 `nodes` 是否包含最新 config？（可在执行前 `console.log` 检查）
3. **API 请求**：Network 中 execute/stream 的 body 内 `workflow.nodes[].config.mcpPluginIds` 是否有值？
4. **Backend 日志**：是否有 `MCP plugin "xxx" not found` 或 `skipped: must be OpenCode format`？
5. **mcp-plugins 目录**：Docker 中 `/app/resources/mcp-plugins/` 是否有对应插件 JSON？
