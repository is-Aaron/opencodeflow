# =============================================================================
# OpenCodeflow - Multi-stage Production Dockerfile
#
# 架构：
#   Stage 1 (deps)           : 安装所有依赖（含 devDependencies，用于构建）
#   Stage 2 (build)          : 编译所有 TypeScript 包 + Vite 构建前端
#   Stage 3 (frontend)       : nginx 静态文件服务（前端产物）
#   Stage 4 (backend)        : Node.js 后端 API 服务
#   Stage 5 (code-server)    : 网页版 VS Code 文件编辑器（OpenVSCode Server）
#   Stage 6 (executor)       : 工作流执行容器（OpenCode CLI 轻量镜像）
#
# 使用方式：
#   构建前端镜像:      docker build -f docker/Dockerfile --target frontend -t opencodeflow-frontend .
#   构建后端镜像:      docker build -f docker/Dockerfile --target backend -t opencodeflow-backend .
#   构建编辑器镜像:    docker build -f docker/Dockerfile --target code-server -t opencodeflow-code-server .
#   构建执行器镜像:    docker build -f docker/Dockerfile --target executor -t opencodeflow-executor .
#   推荐使用 docker-compose:  docker compose -f docker/docker-compose.yml up --build
# =============================================================================

# =============================================================================
# Stage 1: 安装依赖
# =============================================================================
FROM node:20-alpine AS deps

WORKDIR /app

# 复制 workspace 根配置文件
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./

# 复制所有 workspace 的 package.json（用于 pnpm workspace 解析）
COPY packages/shared/package.json ./packages/shared/
COPY packages/opencode-cli-sdk/package.json ./packages/opencode-cli-sdk/
COPY packages/backend/package.json ./packages/backend/
COPY packages/frontend/package.json ./packages/frontend/

# 启用 pnpm 并安装所有依赖（包括 devDependencies，构建阶段需要）
# --ignore-scripts 避免 node:slim/alpine 中无 Python/编译工具导致 native addon（ssh2/cpu-features）和 husky prepare 失败
RUN corepack enable && corepack prepare pnpm@9.15.0 --activate && \
    pnpm install --frozen-lockfile --ignore-scripts

# =============================================================================
# Stage 2: 构建所有包
#
# 复制顺序：不常变的放前面，便于缓存
#   shared → opencode-cli-sdk → backend → frontend（前端变更最频繁）
# =============================================================================
FROM deps AS build

# Code Server 配置：传入 Vite 供「在 Code Server 中打开」链接使用
ARG CODE_SERVER_PORT=3000
ENV CODE_SERVER_PORT=${CODE_SERVER_PORT}

# 复制根 TypeScript 配置
COPY tsconfig.json ./

# 分包复制，变更少的包优先，仅改 frontend 时可复用前几层
COPY packages/shared/ ./packages/shared/
COPY packages/opencode-cli-sdk/ ./packages/opencode-cli-sdk/
COPY packages/backend/ ./packages/backend/
COPY packages/frontend/ ./packages/frontend/

# 构建所有 workspace（shared → opencode-cli-sdk → backend → frontend）
RUN pnpm run build

# =============================================================================
# Stage 3: 前端生产镜像（nginx）
#
# nginx 配置不常变放前面，frontend/dist 每次构建都会变
# =============================================================================
FROM nginx:1.27-alpine AS frontend

COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/packages/frontend/dist /usr/share/nginx/html

EXPOSE 80

# nginx 前台运行
CMD ["nginx", "-g", "daemon off;"]

# =============================================================================
# Stage 4: 后端生产镜像
#
# 层级顺序优化：不常变的放前面，代码变更时减少重建
#   1. 系统依赖、tsx（几乎不变）
#   2. package.json、pnpm install（依赖变更时）
#   3. 应用源码（每次提交都会变）
#
# 注意：@workspace/shared 的 package.json exports 指向 dist 产物，
# 需复制 shared/dist 供 backend 运行时加载。
# =============================================================================
FROM node:20-slim AS backend

WORKDIR /app

# ---- 不常变层：系统依赖、tsx ----
# Backend 不执行 CLI，实际执行在 executor 容器内完成（OpenCode）
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl git ca-certificates \
    && rm -rf /var/lib/apt/lists/*

# pnpm 全局目录需显式配置，否则 node:slim 中 corepack 激活后无 global bin
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable && corepack prepare pnpm@9.15.0 --activate && pnpm add -g tsx

# ---- 依赖层：package.json 变更时失效 ----
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/shared/package.json ./packages/shared/
COPY packages/opencode-cli-sdk/package.json ./packages/opencode-cli-sdk/
COPY packages/backend/package.json ./packages/backend/
COPY packages/frontend/package.json ./packages/frontend/

RUN corepack enable && corepack prepare pnpm@9.15.0 --activate && \
    pnpm install --frozen-lockfile --prod --ignore-scripts

# ---- 应用层：源码变更时失效 ----
# shared 仅需 package.json（deps 层已复制）+ dist（exports 指向 dist，backend 运行时加载编译产物）
COPY tsconfig.json ./
COPY --from=build /app/packages/shared/dist ./packages/shared/dist/
COPY --from=build /app/packages/opencode-cli-sdk/dist ./packages/opencode-cli-sdk/dist/
COPY packages/backend/src/ ./packages/backend/src/
COPY packages/backend/tsconfig.json ./packages/backend/

RUN mkdir -p /app/packages/backend/data /app/logs

# 预置 Skill、MCP 插件、OpenCode 配置、entrypoint（变更频率低于应用源码）
COPY docker/seed-skills/ /app/seed-skills/
COPY docker/seed-mcp-plugins/ /app/seed-mcp-plugins/
COPY docker/opencode-config.json /app/seed-opencode/opencode-config.json
COPY docker/backend-entrypoint.sh /app/backend-entrypoint.sh
RUN chmod +x /app/backend-entrypoint.sh

# 环境变量：用 .env.example 作为默认（CI/新克隆时 .env 常不存在）；实际配置由 compose env_file 在运行时注入
COPY .env.example ./
RUN cp .env.example .env

EXPOSE 8934

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
    CMD curl -f http://localhost:8934/health || exit 1

ENTRYPOINT ["/app/backend-entrypoint.sh"]
CMD ["tsx", "packages/backend/src/index.ts"]

# =============================================================================
# Stage 5: 网页版 VS Code 文件编辑器（OpenVSCode Server）
#
# 层级：apt-get 不常变放前面，OpenVSCode 下载在 ARG 变更时才失效
# =============================================================================
FROM node:20-slim AS code-server

# 系统依赖（不常变，优先缓存）
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl git ca-certificates \
    && rm -rf /var/lib/apt/lists/*

ARG OPENVSCODE_VERSION=1.106.3
RUN ARCH=$(dpkg --print-architecture) && \
    if [ "$ARCH" = "amd64" ]; then ARCH="x64"; elif [ "$ARCH" = "arm64" ]; then ARCH="arm64"; fi && \
    curl -fsSL "https://github.com/gitpod-io/openvscode-server/releases/download/openvscode-server-v${OPENVSCODE_VERSION}/openvscode-server-v${OPENVSCODE_VERSION}-linux-${ARCH}.tar.gz" | \
    tar -xz -C /opt && \
    mv /opt/openvscode-server-v${OPENVSCODE_VERSION}-linux-${ARCH} /opt/openvscode-server

# 创建工作目录和 OpenVSCode Server 用户数据目录
RUN mkdir -p /root/workspace /root/.openvscode-server

WORKDIR /root/workspace

EXPOSE 3000

# OpenVSCode Server 启动参数：
#   --host 0.0.0.0               : 监听所有网络接口（容器内必须）
#   --port 3000                  : 监听端口（OpenVSCode Server 默认端口）
#   --without-connection-token   : 禁用连接令牌（通过 Docker 网络隔离替代）
#   --default-folder             : 浏览器打开时默认展示的工作目录
CMD ["/opt/openvscode-server/bin/openvscode-server", "--host", "0.0.0.0", "--port", "3000", "--without-connection-token", "--default-folder", "/root/workspace"]

# =============================================================================
# Stage 6: 工作流执行器（轻量 OpenCode CLI 镜像）
#
# 供 backend 通过 docker exec 调用，执行工作流中的 OpenCode CLI 节点。
# =============================================================================
FROM node:20-slim AS executor

# 系统依赖（与 backend 一致，OpenCode CLI 需要 glibc）
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl git ca-certificates \
    && rm -rf /var/lib/apt/lists/*

# 安装 OpenCode CLI（官方脚本安装到 $HOME/.opencode/bin）
RUN curl -fsSL https://opencode.ai/install | bash
ENV PATH="/root/.opencode/bin:${PATH}"
RUN opencode --version

# 保持容器运行，供 backend 使用 docker exec 执行 opencode 命令
CMD ["tail", "-f", "/dev/null"]

# =============================================================================
# Stage 7: Raccoon (requirement clarification assistant with project context)
#
# Used by backend via docker exec. Contains full project code so Raccoon can
# reference code when answering user questions. Rebuild image when project changes.
# =============================================================================
FROM node:20-slim AS robot

# 系统依赖（与 backend 一致，OpenCode CLI 需要 glibc）
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl git ca-certificates \
    && rm -rf /var/lib/apt/lists/*

# 安装 OpenCode CLI（官方脚本安装到 $HOME/.opencode/bin）
RUN curl -fsSL https://opencode.ai/install | bash
ENV PATH="/root/.opencode/bin:${PATH}"
RUN opencode --version

# MCP 由 workspaces/{id}/.opencode/opencode.json 提供（随 workspaces bind 挂载）

# 将整个项目复制进镜像，供 Raccoon 结合代码上下文回答用户问题
WORKDIR /workspace
COPY . .

# 保持容器运行，供 backend 使用 docker exec 执行 opencode 命令
CMD ["tail", "-f", "/dev/null"]

