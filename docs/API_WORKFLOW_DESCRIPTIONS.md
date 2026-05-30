# 工作流 API 使用说明（用户侧）

面向需要通过 HTTP 接口 **查看有哪些工作流、触发执行、获取执行结果** 的调用方（脚本、其它系统、自动化任务等）。

**示例服务根地址**（请按实际部署替换）：

```
http://localhost:28133
```

下文接口路径均接在 **`/api`** 之后，完整地址形如：`http://主机:端口/api/...`。

---

## 快速流程（三步）

| 顺序 | 目的                 | 做什么                                                                                                                              |
| ---- | -------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| 1    | **查询有哪些工作流** | 使用下方「查询工作流列表」中的接口，记下要用的 **`id`**                                                                             |
| 2    | **执行工作流**       | `POST /api/workflows/{id}/jobs`，保存返回的 **`jobId`**                                                                             |
| 3    | **获取执行结果**     | 反复请求 `GET /api/workflows/jobs/{jobId}`，直到 `status` 为结束态，再从响应中读取 **`success`、`response`、`context`、`error` 等** |

---

## 1. 查询有哪些工作流

只返回 **id、名称、描述、时间**，不拉取完整工作流定义，速度较快。

| 项目     | 说明                                                    |
| -------- | ------------------------------------------------------- |
| 方法     | `GET`                                                   |
| 路径     | `/api/workflow-descriptions`                            |
| 示例 URL | `http://localhost:28133/api/workflow-descriptions` |

**成功时**（HTTP `200`）响应中的数组字段为 **`workflowDescriptions`**，每项包含：

| 字段          | 说明                                     |
| ------------- | ---------------------------------------- |
| `id`          | 工作流唯一标识，**执行时必须使用此字段** |
| `name`        | 名称                                     |
| `description` | 描述；可能为 `null`                      |
| `publishedAt` | 发布时间（ISO 8601 字符串）              |
| `updatedAt`   | 最后更新时间（ISO 8601 字符串）          |

**示例：**

```bash
curl -sS "http://localhost:28133/api/workflow-descriptions"
```

```json
{
  "success": true,
  "workflowDescriptions": [
    {
      "id": "workflow-example-1",
      "name": "示例工作流",
      "description": "说明文字",
      "publishedAt": "2025-03-20T08:00:00.000Z",
      "updatedAt": "2025-03-22T10:30:00.000Z"
    }
  ],
  "count": 1
}
```

## 若数据库未就绪，可能返回 **503**，`success` 为 `false`，`error.message` 中有说明。

## 2. 执行工作流

使用上一步得到的 **`id`**，提交一次 **异步任务**。

| 项目         | 说明                       |
| ------------ | -------------------------- |
| 方法         | `POST`                     |
| 路径         | `/api/workflows/{id}/jobs` |
| Content-Type | `application/json`         |

将 `{id}` 换成真实的工作流 ID（**不要**带花括号）。

**请求体（JSON，全部可选）：**

| 字段          | 说明                                              |
| ------------- | ------------------------------------------------- |
| `startNodeId` | 从指定节点开始执行；不传则从工作流默认起点执行    |
| `userMessage` | 传给执行上下文的说明文字（如给自动化/模型的提示） |

**成功时**（HTTP **202**）会返回 **`jobId`**，请保存用于查询结果：

```json
{
  "success": true,
  "jobId": "job-xxxx",
  "status": "queued"
}
```

**示例：**

```bash
curl -sS -X POST \
  -H "Content-Type: application/json" \
  -d '{"userMessage":"请按工作流说明执行"}' \
  "http://localhost:28133/api/workflows/workflow-example-1/jobs"
```

**常见失败：**

| HTTP  | 说明                                                             |
| ----- | ---------------------------------------------------------------- |
| `400` | 参数不合法、服务端未配置执行所需密钥、或该工作流当前不允许执行等 |
| `404` | 不存在该 `id` 的工作流                                           |

> **环境说明：** 执行依赖服务端已正确配置 OpenCode 相关环境（如 `MINIMAX_API_KEY`）。这由运维/后端完成，**一般不要求**你在请求里自带该密钥；若你们前面还有 API 网关鉴权，按网关要求携带即可。

---

## 3. 获取工作流执行结果

执行是异步的，需用 **`jobId`** **轮询**同一接口，直到任务结束。

| 项目 | 说明                                                      |
| ---- | --------------------------------------------------------- |
| 方法 | `GET`                                                     |
| 路径 | `/api/workflows/jobs/{jobId}`                             |
| 示例 | `http://localhost:28133/api/workflows/jobs/job-xxxx` |

注意路径是 **`/api/workflows/jobs/...`**（中间有 **`workflows`**），不是 `/api/jobs/...`。

**轮询建议：** 每隔数秒请求一次，直到 **`status`** 变为 **`completed`** 或 **`failed`**，不要过高频率刷屏。

### 3.1 任务状态 `status`

| 值          | 含义                                       |
| ----------- | ------------------------------------------ |
| `queued`    | 已排队                                     |
| `running`   | 执行中                                     |
| `completed` | 已成功跑完（请在本状态下读取业务结果字段） |
| `failed`    | 执行失败（请读取 `error`）                 |

### 3.2 何时算「有结果」

- **`completed`：** 表示工作流执行流程已结束，请在同一次响应中查看 **`success`**（整体是否成功）、**`executedNodes`** / **`failedNodes`** / **`skippedNodes`**、**`totalDuration`**、**`context`**（执行上下文摘要）等。
- 若集成了 OpenCode 回复，成功时可能还有 **`response`**；若回复失败，可能为 **`responseError`** 而 **`response`** 为 `null`（以实际返回为准）。
- **`failed`：** 查看 **`error`** 了解失败原因。

### 3.3 响应中常见字段（成功轮询到 `completed` 时）

除 `jobId`、`workflowId`、`workflowName`、`status`、`createdAt`、`completedAt` 外，完成态通常还会包含例如：

| 字段               | 含义                                       |
| ------------------ | ------------------------------------------ |
| `success`          | 本次执行是否判定为成功（布尔）             |
| `executedNodes` 等 | 各节点执行情况                             |
| `totalDuration`    | 总耗时                                     |
| `context`          | 执行上下文（结构化数据，便于对接系统消费） |
| `response`         | OpenCode 侧汇总回复（若有）                |
| `responseError`    | 若回复环节失败，可能提供错误说明           |

```bash
curl -sS "http://localhost:28133/api/workflows/jobs/job-xxxx"
```

**注意：** 任务状态保存在 **服务端进程内存** 中，完成后会保留一段时间；**服务重启** 后，旧的 `jobId` 可能无法再查到（返回 **404**）。

---

## 4. 与浏览器编辑器的区别（可选阅读）

在网页编辑器里可能使用 **流式接口**（如 `POST /api/workflows/execute/stream`），与本文的 **「提交 job + 轮询」** 不是同一条通路。**对外系统、脚本集成** 请按本文 **第 2～3 节** 使用即可。

---

## 5. 附录（供技术人员）

| 内容               | 位置                                                                                                                    |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| 工作流描述列表实现 | `packages/backend/src/workflowDescriptions/`                                                                            |
| 异步执行与任务查询 | `packages/backend/src/controllers/workflow/workflowCrudController.ts`，路由见 `packages/backend/src/routes/workflow.ts` |

若接口行为与本文不一致，以实际环境返回为准，并请联系平台维护者更新文档。
