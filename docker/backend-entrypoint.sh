#!/bin/sh
# =============================================================================
# Backend Entrypoint Script
#
# 功能：
#   1. 将预置的 Skill 文件夹（seed-skills）同步到 /app/resources/skills
#      与 Skills 统一存放，使 Executor 容器（挂载同一 /app/resources）可解析 @ 引用
#      每次启动时都会用镜像内置版本覆盖预置 Skill，确保其为最新
#   2. 将预置的 MCP 插件（seed-mcp-plugins）同步到 /app/resources/mcp-plugins
#      供插件市场使用，Executor 执行时合并生成 mcp.json
#   3. 启动后端服务
# =============================================================================

SEED_SKILLS_DIR="/app/seed-skills"
SKILLS_DIR="/app/resources/skills"
SEED_MCP_DIR="/app/seed-mcp-plugins"
MCP_PLUGINS_DIR="/app/resources/mcp-plugins"

# 确保目标目录存在
mkdir -p "$SKILLS_DIR"
mkdir -p "$MCP_PLUGINS_DIR"

# 1. 同步 seed-skills
if [ -d "$SEED_SKILLS_DIR" ]; then
  for skill_dir in "$SEED_SKILLS_DIR"/*/; do
    [ -d "$skill_dir" ] || continue
    skill_name=$(basename "$skill_dir")
    rm -rf "$SKILLS_DIR/$skill_name"
    cp -r "$skill_dir" "$SKILLS_DIR/$skill_name"
    echo "[seed] Synced default skill: $skill_name"
  done
fi

# 2. 同步 seed-mcp-plugins
if [ -d "$SEED_MCP_DIR" ]; then
  for plugin_file in "$SEED_MCP_DIR"/*.json; do
    [ -f "$plugin_file" ] || continue
    plugin_name=$(basename "$plugin_file")
    cp -f "$plugin_file" "$MCP_PLUGINS_DIR/$plugin_name"
    echo "[seed] Synced MCP plugin: $plugin_name"
  done
fi

# 执行原始 CMD（启动后端服务）
exec "$@"
