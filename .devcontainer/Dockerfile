FROM mcr.microsoft.com/devcontainers/typescript-node:20

# 设置工作目录
WORKDIR /workspace

# 这个镜像已经包含了:
# - Node.js 20
# - TypeScript
# - Git
# - Zsh (可选)
# - 常用开发工具

# ============================================
# 以 root 用户执行的系统级安装
# ============================================

# 启用 pnpm 并安装全局工具（PNPM_HOME 需显式配置，否则 corepack 激活后无 global bin）
# 放在 /home/node 下：updateUID 会修正家目录属主；系统路径如 /pnpm 不在此范围内易 EACCES
ENV PNPM_HOME="/home/node/.local/share/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable && corepack prepare pnpm@9.15.0 --activate

RUN pnpm add -g \
    tsx \
    nodemon \
    concurrently

RUN chown -R node:node /home/node/.local

# 安装 Docker CLI 及 Compose 插件（用于连接宿主机挂载的 docker.sock）
# 使用 Docker 官方仓库：docker.io 包在新版 Debian 中仅含 daemon，不含 docker 客户端
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    curl \
    gnupg && \
    install -m 0755 -d /etc/apt/keyrings && \
    curl -fsSL https://download.docker.com/linux/debian/gpg | gpg --dearmor -o /etc/apt/keyrings/docker.gpg && \
    chmod a+r /etc/apt/keyrings/docker.gpg && \
    echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/debian $(. /etc/os-release && echo ${VERSION_CODENAME:-bookworm}) stable" \
    > /etc/apt/sources.list.d/docker.list && \
    apt-get update && apt-get install -y --no-install-recommends docker-ce-cli && \
    mkdir -p /usr/local/lib/docker/cli-plugins && \
    COMPOSE_ARCH=$(dpkg --print-architecture | sed 's/amd64/x86_64/;s/arm64/aarch64/;s/armhf/armv7/') && \
    curl -SL https://github.com/docker/compose/releases/download/v2.24.0/docker-compose-linux-${COMPOSE_ARCH} -o /usr/local/lib/docker/cli-plugins/docker-compose && \
    chmod +x /usr/local/lib/docker/cli-plugins/docker-compose && \
    apt-get clean && rm -rf /var/lib/apt/lists/*

# ============================================
# 切换到 node 用户执行用户级配置
# ============================================
USER node

# 安装 OpenCode CLI (命令行 AI 代理工具)
# -f: fail silently on HTTP errors  -s: 静默  -S: 显示错误  -L: 跟随重定向
RUN curl -fsSL https://opencode.ai/install | bash

# 将 OpenCode CLI 路径添加到 PATH（官方脚本安装到 $HOME/.opencode/bin）
# 配置 node 用户的 bashrc 和 zshrc
RUN echo 'export PATH="$HOME/.opencode/bin:$PATH"' >> ~/.bashrc && \
    echo 'export PATH="$HOME/.opencode/bin:$PATH"' >> ~/.zshrc

# 设置 node 用户的 git 配置
RUN git config --global core.autocrlf input

# ============================================
# 切换回 root 用户以便后续操作（如有需要）
# ============================================
USER root

# 暴露端口
EXPOSE 8934 8173

# 设置默认用户为 node（与 devcontainer.json 的 remoteUser 保持一致）
USER node

# 默认命令
CMD ["/bin/zsh"]
