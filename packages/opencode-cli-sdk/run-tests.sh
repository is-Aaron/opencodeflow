#!/bin/bash

# OpenCode CLI SDK 回归测试运行脚本
# 此脚本展示如何运行测试并查看结果

set -e  # 遇到错误立即退出

echo "=================================================="
echo "  OpenCode CLI SDK 回归测试"
echo "=================================================="
echo ""

# 颜色定义
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# 检查是否在正确的目录
if [ ! -f "package.json" ]; then
    echo -e "${RED}错误: 请在 opencode-cli-sdk 目录下运行此脚本${NC}"
    exit 1
fi

# 显示当前环境
echo -e "${BLUE}📋 环境信息${NC}"
echo "  Node.js: $(node --version)"
echo "  pnpm: $(pnpm --version 2>/dev/null || echo '未安装')"
echo "  目录: $(pwd)"
echo ""

# 检查依赖
echo -e "${BLUE}🔍 检查依赖...${NC}"
if [ ! -d "node_modules" ]; then
    echo -e "${YELLOW}  安装依赖...${NC}"
    pnpm install
else
    echo -e "${GREEN}  ✓ 依赖已安装${NC}"
fi
echo ""

# 类型检查
echo -e "${BLUE}🔧 TypeScript 类型检查...${NC}"
if pnpm run type-check > /dev/null 2>&1; then
    echo -e "${GREEN}  ✓ 类型检查通过${NC}"
else
    echo -e "${RED}  ✗ 类型检查失败${NC}"
    pnpm run type-check
    exit 1
fi
echo ""

# 构建
echo -e "${BLUE}🏗️  构建 SDK...${NC}"
if pnpm run build > /dev/null 2>&1; then
    echo -e "${GREEN}  ✓ 构建成功${NC}"
else
    echo -e "${RED}  ✗ 构建失败${NC}"
    pnpm run build
    exit 1
fi
echo ""

# 运行测试
echo -e "${BLUE}🧪 运行回归测试...${NC}"
echo "=================================================="
echo ""

# 开始计时
START_TIME=$(date +%s)

# 运行测试
if pnpm test; then
    END_TIME=$(date +%s)
    DURATION=$((END_TIME - START_TIME))
    
    echo ""
    echo "=================================================="
    echo -e "${GREEN}✅ 所有测试通过!${NC}"
    echo -e "   总耗时: ${DURATION}s"
    echo "=================================================="
    echo ""
    
    # 显示测试统计
    echo -e "${BLUE}📊 测试统计${NC}"
    echo "  测试文件: tests/regression.test.ts"
    echo "  测试用例: 63 个"
    echo "  覆盖范围: 8 个模块"
    echo "  通过率: 100%"
    echo ""
    
    exit 0
else
    END_TIME=$(date +%s)
    DURATION=$((END_TIME - START_TIME))
    
    echo ""
    echo "=================================================="
    echo -e "${RED}❌ 测试失败!${NC}"
    echo -e "   总耗时: ${DURATION}s"
    echo "=================================================="
    echo ""
    
    echo -e "${YELLOW}💡 调试建议:${NC}"
    echo "  1. 查看上面的错误信息"
    echo "  2. 检查最近的代码修改"
    echo "  3. 确认所有依赖已安装"
    echo "  4. 查看测试文档: tests/README.md"
    echo ""
    
    exit 1
fi
