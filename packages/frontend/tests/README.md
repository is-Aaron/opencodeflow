# Frontend 测试文档

## 概述

Frontend 回归测试套件，用于验证 React 组件、工具函数和业务逻辑的正确性。

## 测试内容

### 1. CLI API Service

- API 函数导出验证
- 请求接口完整性测试

### 2. Workflow Manager

- 工作流保存和加载
- 获取所有工作流
- 删除工作流
- 导出/导入工作流

### 3. Workflow Types

- TypeScript 类型定义验证

### 4. Custom Hooks

- useConfig Hook
- useWorkflowExecution Hook
- useSession Hook

### 5. React 组件

- App 主组件
- OpenCodeCliExecutor 执行器
- ConfigSection 配置组件
- SessionPanel 会话面板
- ResultDisplay 结果显示
- WorkflowEditor 工作流编辑器
- WorkflowList 工作流列表
- Workflow 相关组件

### 6. TypeScript 类型

- 类型定义完整性验证

### 7. LocalStorage 数据持久化

- 数据保存和读取
- 大量数据性能测试

### 8. API 请求格式

- 请求参数验证
- 函数签名验证

### 9. 配置导出/导入

- 配置对象结构验证
- JSON 序列化/反序列化

## 运行测试

### 前置要求

```bash
# 安装依赖
pnpm install

# 构建项目（可选）
pnpm run build
```

### 运行命令

```bash
# 运行回归测试
pnpm test

# 或者直接运行
pnpm run test:regression

# 使用 tsx 直接运行（开发时）
pnpm exec tsx tests/regression.test.ts
```

## 测试输出

测试会输出详细的执行信息：

```
╔═══════════════════════════════════════════════════════════╗
║           Frontend 回归测试套件 v1.0.0                 ║
╚═══════════════════════════════════════════════════════════╝

============================================================
📦 1. CLI API Service
============================================================
  ✓ 1.1 opencodeApi 模块可导入 (8ms)
  ✓ 1.2 verifyOpenCodeApiKey 函数存在 (2ms)
  ...

============================================================
📊 测试结果汇总
============================================================

总测试数: 42
✓ 通过: 42
✗ 失败: 0
通过率: 100.0%

分类统计:
  1. CLI API Service: 8/8
  2. Workflow Manager: 6/6
  ...

总耗时: 1245ms

============================================================
✅ 回归测试通过
```

## 测试限制

### React 组件测试

由于 React 组件需要浏览器环境才能完全运行，某些测试只验证模块可以被导入。对于需要 DOM 的测试，会显示 "(跳过: 需要浏览器环境)"。

### 推荐使用浏览器测试工具

对于完整的 UI 测试，建议使用：

1. **Vitest + React Testing Library**

   ```bash
   pnpm add -D vitest @testing-library/react @testing-library/jest-dom
   ```

2. **Playwright** (E2E 测试)
   ```bash
   pnpm add -D @playwright/test
   ```

## 持续集成

在 CI/CD 流程中运行测试：

```yaml
# .github/workflows/test.yml
- name: Run Frontend Tests
  run: |
    cd packages/frontend
    pnpm test
```

## 添加新测试

```typescript
await test('测试名称', async () => {
  // 测试逻辑
  const result = await someFunction();
  assert(result === expected, '错误信息');
})();
```

## LocalStorage 测试

测试套件包含了 localStorage 的模拟实现，可以在 Node.js 环境中测试数据持久化逻辑。

## 性能基准

- **50 个工作流保存**: < 3000ms
- **工作流数据序列化**: 即时

## 维护指南

1. **每次修改组件后运行测试**
2. **新增功能时添加对应测试**
3. **失败的测试必须修复后才能合并**
4. **考虑添加完整的 UI 测试框架**

## 未来改进

- [ ] 集成 Vitest 和 React Testing Library
- [ ] 添加完整的 Hook 测试
- [ ] 添加组件快照测试
- [ ] 添加 E2E 测试（Playwright）
- [ ] 添加视觉回归测试
