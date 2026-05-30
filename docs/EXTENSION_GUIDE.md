# 扩展与开发指南

本文档说明如何为 OpenCodeflow 添加新功能、扩展 API 和工作流节点。

## 添加新的 API 端点

1. 在 `packages/backend/src/routes/` 中新增或扩展路由文件
2. 在 `packages/backend/src/controllers/` 中实现对应的控制器逻辑
3. 将路由注册到 `packages/backend/src/routes/index.ts`
4. 参考 [后端架构](../packages/backend/ARCHITECTURE.md) 了解分层结构

## 添加新的前端页面

1. 在 `packages/frontend/src/pages/` 中创建新页面组件
2. 在 `packages/frontend/src/App.tsx` 或路由配置中注册路由
3. 如需 API 调用，在 `packages/frontend/src/services/` 中添加对应服务

## 共享类型与 Schema

- 类型定义：`packages/shared/src/types/`
- Zod Schema：`packages/shared/src/schemas/`
- 工作流模型：参见 [workflow README](../packages/shared/src/workflow/README.md)

## 工作流节点扩展

1. 在 `packages/shared/src/workflow/` 中扩展 workflow 类型和 executor 映射
2. 在前端 `packages/frontend/src/` 中实现节点 UI 和配置
3. 在后端 `packages/backend/src/workflow/` 中实现节点执行逻辑（如 `DockerNodeExecutor`）
4. 工作流 JSON 规范参见 [RACCOON_WORKFLOW_SPEC](./RACCOON_WORKFLOW_SPEC.md)

## 数据库 Schema

1. 编辑 `packages/backend/src/db/migrations/001_schema.sql` 添加或修改表结构
2. 使用 `CREATE TABLE IF NOT EXISTS` 保证幂等
3. 通过 Docker `db-migrate` 或 MySQL `initdb.d` 执行

## 相关文档

- [后端架构](../packages/backend/ARCHITECTURE.md)
- [前端 README](../packages/frontend/README.md)
- [工作流模型](../packages/shared/src/workflow/README.md)
- [工作流执行特性](../packages/frontend/src/features/workflowExecution/README.md)
