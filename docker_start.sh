#!/bin/bash
# 从项目根目录启动 Docker Compose 服务
# 用法: ./docker_start.sh  或  bash docker_start.sh

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

# 加载 .env，端口等由 .env 或 compose 文件内的默认值决定
if [[ -f .env ]]; then
  set -a
  source .env
  set +a
fi

echo "启动服务 (frontend:${FRONTEND_PORT:-80} backend:${BACKEND_PORT:-8934} code-server:${CODE_SERVER_PORT:-3000} mysql:${DB_PORT:-3306})..."
docker compose -f docker/docker-compose.yml up -d --build

echo "服务已启动"
echo "  前端:        http://localhost:${FRONTEND_PORT:-80}"
echo "  后端 API:    http://localhost:${BACKEND_PORT:-8934}"
echo "  Code Server: http://localhost:${CODE_SERVER_PORT:-3000}"
echo "  MySQL:       localhost:${DB_PORT:-3306}"
