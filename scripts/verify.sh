#!/bin/bash

# 项目健康检查脚本
# 用于验证所有修复是否正常工作

echo "=========================================="
echo "  项目健康检查"
echo "=========================================="
echo ""

FAILED=0

# 1. 类型检查
echo "1️⃣  TypeScript 类型检查"
if pnpm run type-check > /tmp/typecheck.log 2>&1; then
    echo "   ✅ 通过 - 0 个类型错误"
else
    echo "   ❌ 失败 - 存在类型错误"
    cat /tmp/typecheck.log
    FAILED=1
fi
echo ""

# 2. 构建
echo "2️⃣  项目构建"
if pnpm run build > /tmp/build.log 2>&1; then
    echo "   ✅ 通过 - 所有包构建成功"
else
    echo "   ❌ 失败 - 构建失败"
    cat /tmp/build.log
    FAILED=1
fi
echo ""

# 3. Lint 检查
echo "3️⃣  代码质量检查 (Lint)"
pnpm run lint > /tmp/lint.log 2>&1
LINT_EXIT=$?

if [ $LINT_EXIT -eq 0 ]; then
    ERROR_COUNT=$(grep -c " error " /tmp/lint.log 2>/dev/null || echo "0")
    WARNING_COUNT=$(grep "problems" /tmp/lint.log | grep -oP '\d+(?= problems)' | head -1 || echo "0")
    
    echo "   ✅ 通过 - 0 个错误"
    if [ "$WARNING_COUNT" != "0" ]; then
        echo "   ⚠️  存在警告 (可接受的 any 类型警告)"
    fi
else
    echo "   ❌ 存在错误"
    grep "error" /tmp/lint.log | head -10
    FAILED=1
fi
echo ""

# 总结
echo "=========================================="
echo "  检查总结"
echo "=========================================="
echo ""

if [ $FAILED -eq 0 ]; then
    echo "🎉 所有检查通过！项目处于健康状态。"
    echo ""
    echo "详细信息："
    echo "  - TypeScript: ✅ 0 个类型错误"
    echo "  - 构建: ✅ 成功"
    echo "  - Lint: ✅ 0 个错误"
    exit 0
else
    echo "❌ 存在失败的检查，请查看上面的详细信息。"
    exit 1
fi
