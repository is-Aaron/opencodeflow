# 执行器镜像管理模块

独立于工作流编排，提供执行器 Docker 镜像的登记、编辑、删除、列表查看。

## 功能

- **登记 (Register)**：填写镜像引用（如 `opencodeflow-executor:latest`）并保存
- **修改 (Modify)**：更新显示名称、镜像引用、描述
- **删除 (Delete)**：删除镜像记录
- **列表 (List)**：查看所有已登记的镜像

## 数据模型

- `id`：业务 ID（如 `exec-img-xxx`）
- `name`：显示名称
- `imageRef`：Docker 镜像引用（repository:tag 或 registry/repository:tag）
- `description`：可选描述

## API

挂载于 `/api/executor-images`：

- `GET /` - 列表
- `GET /:id` - 详情
- `POST /` - 创建
- `PUT /:id` - 更新
- `DELETE /:id` - 删除

## 与工作流的关系

节点或执行容器可引用此处登记的镜像（通过 `node.config.executorImageId` 或 `executionContainer.executorImageId`）。同一镜像下，按 `workflowId` 区分执行器容器，多个工作流共享同一镜像时各自使用独立容器。

## 镜像要求与自动安装

- 镜像需为基于 **glibc** 的系统（如 Debian、Ubuntu），因 OpenCode CLI 依赖 glibc；Alpine（musl）可能无法正常运行
- 镜像需包含 **curl** 和 **sh**（用于安装脚本）
- 若镜像未预装 OpenCode CLI，首次创建执行器容器时会自动执行 `curl -fsSL https://opencode.ai/install | bash` 进行安装
- 建议使用基于 `node:20-slim` 或 `ubuntu` 的镜像，以获得较好兼容性
