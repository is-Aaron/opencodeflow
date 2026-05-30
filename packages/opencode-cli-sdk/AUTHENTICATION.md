# OpenCode CLI SDK 认证指南

## 认证方式

OpenCode CLI 支持两种认证方式：

### 1. 已登录账号（推荐本地开发）

通过 `opencode auth login` 登录后，SDK 会自动使用登录凭据，**无需传入 API Key**。

```bash
opencode auth login
# 按提示完成登录
```

### 2. API Key 环境变量

通过环境变量提供 API Key，适合脚本、CI/CD 和非交互式场景。**本仓库与 OpenCodeflow 运行时仅使用 MiniMax**，请设置：

- `MINIMAX_API_KEY` - MiniMax（OpenCode 中对应模型 `minimax/MiniMax-M2.7`）

```bash
export MINIMAX_API_KEY="your-api-key"
```

### 3. 动态传入 API Key（多租户）

在每次调用 `executeStream` 时传入 `apiKey` 选项：

```typescript
await sdk.executeStream('prompt', () => {}, { apiKey: 'user-specific-key' });
```

## OpenCodeflow Web 界面

- **MiniMax**：在 backend `.env` 配置 `MINIMAX_API_KEY`；默认模型与容器行为见 **[OpenCode MiniMax 配置](../../docs/opencode-minimax-config.md)**。
- **前端与路由**：见 **[前端 README](../frontend/README.md)**。

## 检查登录状态

```typescript
const status = await OpenCodeCliSdk.checkLoginStatus();
```

## 常见问题

**Q: 必须提供 API Key 吗？**  
A: **OpenCodeflow Web**：必须在 backend `.env` 配置 `MINIMAX_API_KEY`（见 [OpenCode MiniMax 配置](../../docs/opencode-minimax-config.md)）。**单独使用本 SDK** 调用 OpenCode CLI 时：可设置 `MINIMAX_API_KEY` / 在 `executeStream` 传入 `apiKey`；若已通过 `opencode auth login` 登录且未传 Key，SDK 也可能使用 CLI 已登录凭据（视 OpenCode 与本机环境而定）。

**Q: 支持多租户（每次调用不同 Key）吗？**  
A: 支持，见上文 **「3. 动态传入 API Key（多租户）」**。

**Q: 如何检查是否已登录？**  
A: 使用 `OpenCodeCliSdk.checkLoginStatus()`，见上文「检查登录状态」。

**Q: SDK 挂起无响应？**  
A: 检查认证状态：`opencode auth list` 或 `opencode auth login`。

**Q: 单次执行超时？**  
A: 在 `executeStream` 的第三个参数中设置 `timeout`（毫秒）。默认 5 分钟；示例见 [SDK README 常见问题](./README.md#常见问题)。
