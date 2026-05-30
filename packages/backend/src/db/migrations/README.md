# 数据库 Schema

新环境初始化使用单一 schema 文件，幂等可重复执行。

## 文件

| 文件                        | 说明                                                           |
| --------------------------- | -------------------------------------------------------------- |
| 001_schema.sql              | workflows、executor_images、workflow_versions 三张表的完整结构 |
| 002_execution_snapshots.sql | execution_snapshots、execution_snapshot_payloads 执行快照表    |

## 执行方式

- **Docker（初建）**：MySQL 容器首次初始化时，`docker-entrypoint-initdb.d` 执行该 SQL。
- **Docker（已有库）**：`db-migrate` 服务补充 schema（幂等，可重复执行）。
- **手动**：依次执行 `001_schema.sql`、`002_execution_snapshots.sql` 等

## 幂等性

使用 `CREATE TABLE IF NOT EXISTS`，表已存在时跳过，不报错、不覆盖数据。
