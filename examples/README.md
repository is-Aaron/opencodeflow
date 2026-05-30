# 节点配置示例

这个目录包含了一些预定义的节点配置示例，可以直接导入到工作流编辑器中使用。

## 可用示例

### 1. 代码分析节点 (`code-analysis-node.node.json`)

**用途**: 分析代码质量和潜在问题

**配置**:

- 提示词: 分析代码质量、复杂度、性能问题、安全漏洞
- 文件引用: `src/index.ts`
- 输出格式: 流式 JSON

**使用场景**:

- 代码审查
- 重构前的质量评估
- 识别技术债

### 2. ES6+ 重构节点 (`refactor-es6-node.node.json`)

**用途**: 将老代码重构为现代 ES6+ 语法

**配置**:

- 提示词: 使用 const/let、箭头函数、模板字符串、解构、async/await
- 文件引用: `src/legacy.js`
- 输出格式: JSON

**使用场景**:

- 代码现代化
- 技术栈升级
- 提升代码可读性

### 3. 添加 JSDoc 注释节点 (`add-jsdoc-node.node.json`)

**用途**: 为代码添加完整的 JSDoc 文档注释

**配置**:

- 提示词: 添加函数说明、参数类型、返回值、使用示例
- 文件引用: `src/utils.ts`
- 输出格式: 流式 JSON

**使用场景**:

- 提升代码文档质量
- API 文档生成
- 团队协作

## 如何使用

### 方法 1: 直接导入

1. 打开工作流编辑器: `http://localhost:8173/workflow`
2. 点击工具栏"📥 导入节点"按钮
3. 选择示例文件（如 `code-analysis-node.node.json`）
4. 节点会被添加到画布上

### 方法 2: 修改后使用

1. 复制示例文件
2. 修改配置参数（如 `fileReferences`、`prompt` 等）
3. 保存为新的 `.node.json` 文件
4. 导入到工作流编辑器

## 节点配置格式

```json
{
  "version": "1.0",
  "type": "opencode-cli-node",
  "node": {
    "id": "unique-node-id",
    "name": "节点名称",
    "type": "opencodeCli",
    "config": {
      "workingDirectory": "/workspace",
      "model": "minimax/MiniMax-M2.7",
      "timeout": 300000,
      "prompt": "执行指令",
      "fileReferences": [
        {
          "path": "file/path.ts",
          "description": "文件说明",
          "isMedia": false
        }
      ]
    },
    "position": {
      "x": 100,
      "y": 100
    }
  },
  "exportedAt": "2026-01-25T12:00:00.000Z"
}
```

## 配置字段说明

### 基础字段

- **id**: 节点唯一标识（导入时会自动生成新 ID）
- **name**: 节点名称，显示在节点卡片上
- **type**: 固定为 `opencodeCli`

### config 配置

- **workingDirectory**: OpenCode CLI 工作目录（可选）
- **model**: AI 模型，当前固定为 `minimax/MiniMax-M2.7`（可选；未填时由应用默认）
- **timeout**: 超时时间（毫秒），默认 300000 (5分钟)
- **prompt**: 执行指令（必填）
- **fileReferences**: 文件引用列表（可选）
  - **path**: 文件路径
  - **description**: 文件描述
  - **isMedia**: 是否为媒体文件（图片、视频）

### position

节点在画布上的位置坐标（导入时会自动偏移避免重叠）

## 创建自己的节点模板

1. 在工作流编辑器中创建节点
2. 配置好所有参数
3. 选中节点，点击"📦 导出节点"
4. 保存为 `.node.json` 文件
5. 分享给团队成员或保存为模板

## 最佳实践

### 1. 命名规范

使用描述性的节点名称：

- ✅ "分析用户认证模块"
- ✅ "重构 API 请求层"
- ❌ "节点1"

### 2. 文件引用

添加清晰的文件描述：

```json
{
  "path": "src/auth/login.ts",
  "description": "用户登录逻辑"
}
```

### 3. 提示词编写

- 明确任务目标
- 列出具体要求
- 提供必要的上下文

### 4. 模型

- 当前产品仅支持 **`minimax/MiniMax-M2.7`**，与运行时默认一致。

## 工作流组合示例

### 代码重构流水线

```
[代码分析] → [ES6+ 重构] → [添加 JSDoc] → [格式化代码]
```

1. 导入 `code-analysis-node.node.json`
2. 导入 `refactor-es6-node.node.json`
3. 导入 `add-jsdoc-node.node.json`
4. 创建"格式化代码"节点
5. 连接节点形成流水线

### 代码审查流程

```
[代码分析] → [安全扫描] → [生成报告]
```

## 相关文档

- [项目快速开始](../README.md#快速开始) - 根目录 README
- [工作流执行特性](../packages/frontend/src/features/workflowExecution/README.md)
- [文档索引](../docs/README.md)

## 许可证

MIT
