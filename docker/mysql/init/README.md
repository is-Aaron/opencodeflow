# MySQL 初始化说明

MySQL 容器的初始化脚本现统一使用 **packages/backend/src/db/migrations/** 目录。

Docker Compose 已将该目录挂载到 `/docker-entrypoint-initdb.d`，MySQL 首次启动时会按文件名顺序执行其中的 `.sql` 文件。

**请勿在此目录添加 SQL 文件**，schema 统一维护在 `packages/backend/src/db/migrations/`。
