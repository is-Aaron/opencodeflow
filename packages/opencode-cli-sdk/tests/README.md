# OpenCode CLI SDK 测试套件

## 📋 概述

本目录包含 OpenCode CLI SDK 的回归测试套件，用于确保 SDK 在演进过程中不会破坏现有功能。

**测试统计**:

- **总测试数**: 63 个
- **通过率**: 100%
- **执行时间**: ~200ms
- **测试文件**: `regression.test.ts`

---

## 🚀 快速开始

### 运行测试

```bash
# 方式 1: 使用 pnpm（推荐）
pnpm test

# 方式 2: 使用测试脚本
../run-tests.sh

# 方式 3: 直接运行
pnpm exec tsx tests/regression.test.ts
```

### 什么是回归测试？

回归测试是确保代码修改不会破坏现有功能的测试方法。

**为什么需要**：

- ✅ 防止新修改破坏现有功能
- ✅ 快速发现问题（开发阶段而非生产）
- ✅ 提高代码质量
- ✅ 重构时有信心

**何时运行**：

- ✅ **必须**：修改代码后、发布前、合并 PR 前、重构后
- 🔔 **建议**：更新依赖后、修改配置后、每日开发结束前

### 测试输出

```
╔═══════════════════════════════════════════════════════════╗
║         OpenCode CLI SDK 回归测试套件 v1.0.0             ║
╚═══════════════════════════════════════════════════════════╝

============================================================
📦 1. SDK 主类 (OpenCodeCliSdk)
============================================================
  ✓ 1.1 无参数创建实例 (0ms)
  ✓ 1.2 使用 API Key 创建实例 (0ms)
  ...

============================================================
📊 测试结果汇总
============================================================

总测试数: 63
✓ 通过: 63
✗ 失败: 0
通过率: 100.0%

分类统计:
  1. SDK 主类 (OpenCodeCliSdk): 9/9
  2. PromptBuilder: 15/15
  3. Operations 高级操作: 1/1
  4. Utils 工具函数: 17/17
  5. 辅助提示词构建函数: 7/7
  6. 边界情况: 7/7
  7. 类型导出验证: 4/4
  8. 性能基准: 3/3

总耗时: 164ms

✅ 回归测试通过
```

---

## 📦 测试覆盖范围

### 1. SDK 主类 (9 测试)

- ✅ 实例创建（无参数、API Key、verbose）
- ✅ 方法存在性验证（executeStream 等）
- ✅ 静态方法验证（checkAvailability, checkLoginStatus 等）

### 2. PromptBuilder (15 测试)

- ✅ 基本实例化和配置对象实例化
- ✅ 所有方法功能（setInstruction, addFile, setContext 等）
- ✅ 链式调用
- ✅ 文件和约束管理
- ✅ 媒体文件识别
- ✅ clone 和 clear 功能

### 3. Operations 高级操作 (1 测试)

- ✅ 所有 15 个操作方法存在性验证
  - analyzeCode, reviewCode, refactorCode
  - addComments, formatCode, fixIssues
  - generateTests, analyzeImage, compareImages
  - extractTextFromImage, batchProcess
  - generateDocumentation, migrateCode
  - analyzePerformance, securityAudit

### 4. Utils 工具函数 (17 测试)

- ✅ 文件扩展名处理（getFileExtension, getExtensionByLanguage）
- ✅ 文件类型识别（isImageFile, isMediaFile）
- ✅ 时间格式化（formatDuration）
- ✅ JSON 解析（safeParseJson）
- ✅ 错误消息提取（extractErrorMessage）
- ✅ 异步操作（delay, retry）
- ✅ 数组分组（chunk）

### 5. 辅助提示词构建函数 (7 测试)

- ✅ createPrompt - 快速创建提示词
- ✅ createCodeReviewPrompt - 代码审查提示词
- ✅ createImageAnalysisPrompt - 图像分析提示词（describe, compare, extract-text）
- ✅ createRefactorPrompt - 重构提示词

### 6. 边界情况 (7 测试)

- ✅ 空值处理（空提示词、只有指令无文件）
- ✅ 极限数量测试（大量文件、大量约束）
- ✅ 状态隔离测试（克隆后修改、清空后重用）

### 7. 类型导出 (4 测试)

- ✅ 主类导出验证
- ✅ PromptBuilder 导出验证
- ✅ 工具函数导出验证
- ✅ 辅助函数导出验证

### 8. 性能基准 (3 测试)

- ✅ PromptBuilder 1000次构建 (< 1000ms，实际 ~1ms)
- ✅ 大型提示词构建 (< 100ms，实际 ~0ms)
- ✅ 工具函数 10000次调用 (< 500ms，实际 ~8ms)

---

## 🔧 测试结构

### 测试文件组织

```typescript
await test('测试名称', () => {
  // 1. 准备测试数据
  const sdk = new OpenCodeCliSdk();

  // 2. 执行操作
  const result = sdk.someFunction();

  // 3. 验证结果
  assertEquals(result, expected, '错误消息');
})();
```

### 断言函数

| 函数                             | 说明     | 示例                                       |
| -------------------------------- | -------- | ------------------------------------------ |
| `assert(condition, message)`     | 基本断言 | `assert(x > 0, 'x 必须大于 0')`            |
| `assertEquals(actual, expected)` | 相等断言 | `assertEquals(result, 'expected')`         |
| `assertDeepEquals(obj1, obj2)`   | 深度相等 | `assertDeepEquals(arr, [1, 2, 3])`         |
| `assertThrows(fn)`               | 异常断言 | `assertThrows(() => throw new Error())`    |
| `assertAsyncThrows(fn)`          | 异步异常 | `await assertAsyncThrows(async () => ...)` |

---

## ➕ 添加新测试

### 步骤 1: 编辑测试文件

```bash
vim tests/regression.test.ts
```

### 步骤 2: 添加测试用例

```typescript
setCategory('X. 你的功能模块');

await test('X.1 测试新功能', () => {
  // 准备
  const sdk = new OpenCodeCliSdk();

  // 执行
  const result = sdk.newFunction('input');

  // 验证
  assertEquals(result, 'expected', '错误消息');
})();
```

### 步骤 3: 运行测试

```bash
pnpm test
```

### 步骤 4: 提交代码

```bash
git add tests/regression.test.ts
git commit -m "test: add test for new feature"
```

---

## 🔄 CI/CD 集成

### GitHub Actions

已配置自动化测试（`.github/workflows/test.yml`）：

- ✅ 自动运行测试
- ✅ 多版本 Node.js 测试（18, 20）
- ✅ 类型检查和构建验证
- ✅ PR 评论集成
- ✅ 失败时上传测试结果

### 触发条件

- Push 到 `main` 或 `develop` 分支
- 创建或更新 Pull Request
- 手动触发（workflow_dispatch）

### 配置示例

```yaml
name: Test SDK

on:
  push:
    branches: [main, develop]
  pull_request:
    branches: [main, develop]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '18'
      - run: pnpm install
      - run: pnpm test
```

---

## 📖 何时运行测试

### ✅ 必须运行

- **修改源代码后** - 任何 `src/` 目录的修改
- **发布新版本前** - 确保所有功能正常
- **合并 PR 前** - 所有 PR 必须通过测试
- **重构代码后** - 验证重构没有破坏功能

### 🔔 建议运行

- 更新依赖后
- 修改 TypeScript 配置后
- 修改构建脚本后
- 每日开发结束前

### 工作流程示例

```bash
# 修改代码
vim src/your-file.ts

# 运行测试
pnpm test

# 如果通过，提交代码
git commit -am "feat: add new feature"

# 如果失败，修复问题
vim src/your-file.ts
pnpm test  # 重新测试
```

---

## 🐛 测试失败处理

### 步骤 1: 查看错误信息

```
  ✗ 2.3 setInstruction 方法 (1ms)
    Error: 断言失败: 指令设置失败
```

### 步骤 2: 定位问题

1. 找到对应的源代码文件
2. 检查最近的修改（`git log` 或 `git diff`）
3. 查看测试代码逻辑

### 步骤 3: 修复问题

**选择 A: 修复代码**（推荐 - 如果是 bug）

```bash
vim src/buggy-file.ts
pnpm test  # 验证修复
```

**选择 B: 更新测试**（如果是有意的 API 变更）

```bash
vim tests/regression.test.ts
pnpm test  # 验证更新
```

### 步骤 4: 验证修复

```bash
pnpm test
# 确保所有测试通过
```

---

## 🛠️ 维护指南

### 每周维护

- [ ] 运行完整测试套件
- [ ] 检查 CI 状态
- [ ] 审查测试覆盖率

### 每月维护

- [ ] 审查过时的测试
- [ ] 更新性能基准
- [ ] 检查依赖更新
- [ ] 重构重复的测试代码

### 版本升级时

- [ ] 确保所有测试通过
- [ ] 更新测试文件中的版本号注释
- [ ] 添加新功能的测试
- [ ] 更新性能基准（如有变化）

### 重构时

- [ ] 保持测试不变（除非 API 改变）
- [ ] 使用测试验证重构正确性
- [ ] 更新测试中的过时引用

---

## ❓ 常见问题

### Q: 测试运行很慢怎么办？

**A**: 当前 63 个测试只需 ~200ms，这已经很快了。如果超过 1 秒：

- 检查是否有不必要的延迟或循环
- 查看是否有阻塞的异步操作
- 使用 `console.time()` 定位慢的测试

### Q: 某个测试偶尔失败

**A**: 可能是时序问题：

- 检查涉及 `delay()` 的测试
- 检查异步操作是否正确等待
- 考虑增加容差范围（如性能测试）

### Q: 如何调试失败的测试？

**A**: 三种方法：

1. **添加日志**: 在测试中添加 `console.log()` 输出中间状态
2. **单独运行**: 临时注释其他测试，只运行失败的测试
3. **使用调试器**:
   ```bash
   node --inspect-brk node_modules/.bin/tsx tests/regression.test.ts
   ```

### Q: 需要添加更多测试吗？

**A**:

- 当前测试已覆盖所有核心功能
- **添加新功能时**，应该添加相应测试
- **发现 bug 时**，添加测试防止回归

### Q: 测试在 CI 上失败但本地通过？

**A**: 检查环境差异：

- Node.js 版本是否一致
- 依赖版本是否锁定
- 文件路径（Windows vs Unix）
- 时区或系统设置

---

## 📊 性能基准

当前性能要求和实际表现：

| 测试项                        | 要求     | 实际   | 状态    |
| ----------------------------- | -------- | ------ | ------- |
| PromptBuilder 1000次构建      | < 1000ms | ~1ms   | ✅ 优秀 |
| 大型提示词（100文件+100约束） | < 100ms  | ~0ms   | ✅ 优秀 |
| 工具函数 10000次调用          | < 500ms  | ~8ms   | ✅ 优秀 |
| 总执行时间                    | < 1000ms | ~200ms | ✅ 优秀 |

**监控策略**: 如果性能下降超过 50%，需要调查原因。

---

## 📚 相关文档

### 测试相关

- 本文档即回归测试说明，快速运行：`pnpm test`

### SDK 文档

- **[SDK README](../README.md)** — 主文档（快速开始、快速参考、完整 API）
- **[认证指南](../AUTHENTICATION.md)** — 认证方式说明

---

## 🎯 最佳实践

### ✅ 推荐做法

1. **每次提交前运行测试**

   ```bash
   pnpm test && git commit
   ```

2. **使用 Git Hooks**

   ```bash
   # .git/hooks/pre-commit
   #!/bin/bash
   pnpm test || exit 1
   ```

3. **新功能 = 新测试**
   - 功能代码和测试代码一起提交
   - 测试先行开发（TDD）

4. **保持测试独立**
   - 每个测试应该独立运行
   - 不依赖其他测试的结果

5. **测试要快速**
   - 单个测试 < 100ms
   - 避免不必要的延迟

### ❌ 避免做法

1. **不要跳过失败的测试**
   - 修复代码或更新测试
   - 不要注释掉失败的测试

2. **不要提交未测试的代码**
   - 所有 PR 必须通过测试

3. **不要忽略测试警告**
   - 即使只是警告也要处理

4. **不要创建慢速测试**
   - 避免网络请求
   - 避免大量循环

---

## 📞 获取帮助

### 自助资源

1. 阅读本文档
2. 查看 [SDK README](../README.md) 中的「快速参考」与「快速开始」
3. 查看测试代码注释

### 提交 Issue

如果遇到问题，请提供：

- 详细的错误信息
- 复现步骤
- 环境信息（Node.js 版本、操作系统等）

---

## 📋 测试检查清单

### 修改前

- [ ] 当前所有测试都通过
- [ ] 了解要修改的功能

### 修改后

- [ ] 代码编译无错误：`pnpm run type-check`
- [ ] 构建成功：`pnpm run build`
- [ ] 回归测试通过：`pnpm test`
- [ ] 新功能正常工作
- [ ] 添加了新的测试用例
- [ ] 更新了文档

### 发布前

- [ ] 所有测试通过（本地）
- [ ] 多版本 Node.js 测试（CI）
- [ ] 无 TypeScript 错误
- [ ] 无 Linter 警告
- [ ] README 和 CHANGELOG 已更新

### PR 提交前

- [ ] 代码遵循项目规范
- [ ] 提交信息清晰
- [ ] 所有测试通过
- [ ] CI 测试通过

---

**版本**: 1.0.0  
**最后更新**: 2026-01-27  
**维护者**: OpenCode CLI SDK Team
