# OpenCode CLI SDK

一个功能完整的 TypeScript SDK，用于封装 OpenCode CLI，提供类型安全的 API 调用、提示词构建、文件引用和各种高级操作。

> ⚠️ **重要提示**:
>
> - 使用前请确保已安装 OpenCode CLI（`curl -fsSL https://opencode.ai/install | bash`）
> - 支持两种认证方式：已登录账号（`opencode auth login`）或提供 API Key（OpenCodeflow 使用 `MINIMAX_API_KEY`）
> - 详见 [认证指南](./AUTHENTICATION.md)

## 功能特性

- ✅ **完整的 CLI 参数支持**：支持所有 OpenCode CLI 参数
- ✅ **类型安全**：完整的 TypeScript 类型定义
- ✅ **灵活认证**：支持已登录账号或 API Key，适合多租户场景
- ✅ **提示词构建器**：灵活的提示词组装工具
- ✅ **文件引用**：轻松引用代码文件和图像
- ✅ **流式输出**：支持实时进度跟踪
- ✅ **批量处理**：并发或串行处理多个文件
- ✅ **会话管理**：恢复和继续之前的对话
- ✅ **图像分析**：分析图像、提取文本、比较差异
- ✅ **高级操作**：代码审查、重构、格式化、测试生成等

## 安装

```bash
pnpm add @workspace/opencode-cli-sdk
```

### 在 monorepo 内开发本包

```bash
cd packages/opencode-cli-sdk
pnpm install
pnpm run build
```

### 在其他 workspace 包中声明依赖

```json
{
  "dependencies": {
    "@workspace/opencode-cli-sdk": "*"
  }
}
```

## 快速开始

### 基础使用

```typescript
import OpenCodeCliSdk from '@workspace/opencode-cli-sdk';

// 创建 SDK 实例
const sdk = new OpenCodeCliSdk('your-api-key');

// 执行命令（流式输出，不使用流时可传空回调）
const result = await sdk.executeStream('分析这个文件的性能问题 src/app.ts', () => {});

console.log(result.stdout);
```

### 使用提示词构建器

```typescript
// 创建提示词构建器
const prompt = sdk
  .createPromptBuilder()
  .setInstruction('审查以下代码的安全性')
  .addFile('src/auth.ts', '认证模块')
  .addFile('src/user.ts', '用户模块')
  .addConstraint('重点关注 SQL 注入风险')
  .addConstraint('检查密码处理是否安全')
  .build();

// 执行（输出格式固定为 stream-json）
const result = await sdk.executeStream(prompt, () => {}, {
  model: 'minimax/MiniMax-M2.7',
});
```

### 高级操作

```typescript
// 代码审查
const reviewResult = await sdk.ops.reviewCode(['src/api/*.ts'], ['安全性', '性能', '可维护性']);

// 重构代码
const refactorResult = await sdk.ops.refactorCode(['src/legacy.js'], {
  refactorType: 'modernize',
  targetVersion: 'ES2020',
  force: true,
});

// 生成测试
const testResult = await sdk.ops.generateTests(['src/utils.ts'], 'jest');

// 图像分析
const imageResult = await sdk.ops.analyzeImage(['./screenshot.png'], { analysisType: 'describe' });
```

### 批量处理

```typescript
// 批量添加注释
const batchResults = await sdk.ops.batchProcess(
  ['src/file1.ts', 'src/file2.ts', 'src/file3.ts'],
  '为此文件添加完整的 JSDoc 注释',
  {
    concurrency: 2, // 并发处理 2 个文件
    delayBetweenTasks: 1000, // 任务间延迟 1 秒
    force: true,
    onProgress: (completed, total, current) => {
      console.log(`进度: ${completed}/${total} - ${current.file}`);
    },
  }
);
```

### 流式输出

```typescript
// 实时获取输出
await sdk.executeStream(
  '重构这个大文件 src/large-file.ts',
  async (event) => {
    switch (event.type) {
      case 'start':
        console.log('开始执行...');
        break;
      case 'chunk':
        console.log('接收数据:', event.data);
        break;
      case 'end':
        console.log('执行完成!');
        break;
      case 'error':
        console.error('错误:', event.data);
        break;
    }
  },
  {
    force: true,
    streamPartialOutput: true,
  }
);
```

### 会话管理

```typescript
// 恢复最新会话
const resumeResult = await sdk.resumeSession();

// 恢复特定会话并继续对话
const continueResult = await sdk.resumeSession('chat-id-123', '请解释一下刚才的修改');
```

> **注意**: `listSessions()` 方法已废弃。由于底层 `opencode` 会话列表命令是交互式的，
> 需要 TTY 终端支持，在非交互式环境（脚本、CI/CD）中无法正常工作。
> 建议直接使用 `resumeSession(chatId)` 恢复已知的会话 ID。

### 高级选项（v2026.01+）

```typescript
// 使用 plan 模式（只读，仅分析和规划）
const planResult = await sdk.executeStream('分析这个项目的架构', () => {}, {
  mode: 'plan',
});

// 使用 ask 模式（问答模式）
const askResult = await sdk.executeStream('解释这段代码的作用', () => {}, {
  mode: 'ask',
});

// 指定工作区目录
const result = await sdk.executeStream('修复所有 lint 错误', () => {}, {
  workspace: '/path/to/project',
  force: true,
});

// 自动批准 MCP 服务器
const mcpResult = await sdk.executeStream('使用 MCP 工具分析数据', () => {}, {
  approveMcps: true,
});

// 添加自定义请求头
const headerResult = await sdk.executeStream('执行任务', () => {}, {
  headers: ['X-Custom-Header: value', 'Authorization: Bearer token'],
});

// 沙箱模式
const sandboxResult = await sdk.executeStream('运行危险操作', () => {}, {
  sandbox: 'enabled',
});
```

## 快速参考

典型端到端示例见上文 [快速开始](#快速开始) 与下文 [使用示例](#使用示例)；环境变量说明见下文 [环境变量](#环境变量)。

### 主要方法

| 方法              | 说明                              |
| ----------------- | --------------------------------- |
| `executeStream()` | 流式执行                          |
| `resumeSession()` | 恢复会话（`listSessions` 已废弃） |

### 操作方法 (`sdk.ops.*`)

| 方法              | 说明     |
| ----------------- | -------- |
| `analyzeCode()`   | 分析代码 |
| `reviewCode()`    | 代码审查 |
| `refactorCode()`  | 重构代码 |
| `addComments()`   | 添加注释 |
| `formatCode()`    | 格式化   |
| `fixIssues()`     | 修复问题 |
| `generateTests()` | 生成测试 |
| `analyzeImage()`  | 图像分析 |
| `compareImages()` | 图像比较 |
| `batchProcess()`  | 批量处理 |
| `securityAudit()` | 安全审计 |

### 常用选项

```typescript
{
  model: 'minimax/MiniMax-M2.7',
  force: true,
  timeout: 300000,
  cwd: '/path/to/dir',
  verbose: true,
}
```

### 错误处理示例

```typescript
try {
  const result = await sdk.executeStream(prompt, () => {});
  if (!result.success) {
    console.error('执行失败:', result.error, result.stderr);
  }
} catch (error) {
  console.error('异常:', error);
}
```

## API 文档

### OpenCodeCliSdk

主类，提供所有核心功能。

#### 构造函数

```typescript
new OpenCodeCliSdk(apiKey?: string, verbose?: boolean)
```

- `apiKey`: API 密钥（可选；OpenCodeflow 与 SDK 执行环境会写入 `MINIMAX_API_KEY`）
- `verbose`: 是否启用详细日志（默认 `false`）

#### 方法

##### executeStream()

流式执行 OpenCode CLI 命令（唯一执行入口，输出格式固定为 stream-json）。

```typescript
async executeStream(
  prompt: string,
  onStream: StreamHandler,
  options?: OpenCodeAgentOptions,
  context?: ExecutionContext
): Promise<OpenCodeCliResult>
```

- 不需要接收流数据时，可传入空回调 `() => {}`

**选项（OpenCodeAgentOptions）：**

- `apiKey`: API 密钥
- `model`: 使用的模型（本仓库中任意值均规范为 `minimax/MiniMax-M2.7`）
- `print`: 是否使用打印模式（默认 true）
- `force`: 是否强制修改文件
- `streamPartialOutput`: 是否启用流式部分输出（默认 true，支持实时字符级流式；解析时需拼接所有 assistant 的 message.content[].text）
- `cwd`: 工作目录
- `timeout`: 超时时间（毫秒）
- `env`: 额外的环境变量
- `headers`: 自定义请求头数组，格式: ['Name: Value']（v2026.01+）
- `mode`: 执行模式 - 'plan'（只读规划）或 'ask'（问答模式）（v2026.01+）
- `sandbox`: 沙箱模式 - 'enabled' 或 'disabled'（v2026.01+）
- `approveMcps`: 自动批准所有 MCP 服务器（v2026.01+）
- `workspace`: 工作区目录路径，与 cwd 不同（v2026.01+）

**返回值（OpenCodeCliResult）：**

```typescript
{
  success: boolean;      // 是否成功
  stdout: string;        // 标准输出
  stderr: string;        // 错误输出
  exitCode: number;      // 退出码
  error?: string;        // 错误信息
  modifiedFiles?: string[]; // 修改的文件列表
  duration?: number;     // 执行耗时（毫秒）
}
```

##### ops

访问高级操作对象。

```typescript
sdk.ops.analyzeCode(filePath, options);
sdk.ops.reviewCode(files, focusAreas, options);
sdk.ops.refactorCode(files, refactorOptions);
sdk.ops.addComments(files, commentStyle, options);
sdk.ops.formatCode(files, style, options);
sdk.ops.fixIssues(files, issueType, options);
sdk.ops.generateTests(files, testFramework, options);
sdk.ops.analyzeImage(imagePaths, analysisOptions);
sdk.ops.compareImages(image1, image2, options);
sdk.ops.extractTextFromImage(imagePath, options);
sdk.ops.batchProcess(files, prompt, batchOptions);
sdk.ops.generateDocumentation(files, docFormat, options);
sdk.ops.migrateCode(files, fromVersion, toVersion, options);
sdk.ops.analyzePerformance(files, options);
sdk.ops.securityAudit(files, options);
```

### PromptBuilder

提示词构建器，用于组装复杂的提示词。

```typescript
const builder = new PromptBuilder()
  .setInstruction('你的主要指令')
  .addFile('path/to/file.ts', '文件描述')
  .setContext('额外的上下文信息')
  .addConstraint('约束条件1')
  .addConstraint('约束条件2')
  .setExpectedOutput('期望的输出格式')
  .build();
```

**辅助函数：**

```typescript
import {
  createPrompt,
  createCodeReviewPrompt,
  createImageAnalysisPrompt,
  createRefactorPrompt,
} from '@workspace/opencode-cli-sdk';

// 快速创建提示词
const prompt = createPrompt('分析代码', ['src/app.ts']);

// 创建代码审查提示词
const reviewPrompt = createCodeReviewPrompt(['src/*.ts'], ['安全性', '性能']);

// 创建图像分析提示词
const imagePrompt = createImageAnalysisPrompt(['screenshot.png'], 'describe');

// 创建重构提示词
const refactorPrompt = createRefactorPrompt(['old-code.js'], '现代化改造', 'ES2020');
```

### 工具函数

```typescript
import {
  checkCliAvailability,
  validateApiKey,
  isImageFile,
  isMediaFile,
  formatDuration,
  delay,
  retry,
} from '@workspace/opencode-cli-sdk';

// 检查 CLI 是否可用
const availability = await checkCliAvailability();
console.log(availability.available, availability.version);

// 验证 API Key
const validation = await validateApiKey('your-api-key');
console.log(validation.valid, validation.username);

// 判断文件类型
const isImage = isImageFile('photo.png'); // true
const isMedia = isMediaFile('video.mp4'); // true

// 格式化时间
const formatted = formatDuration(65000); // "1m 5s"

// 延迟执行
await delay(1000); // 等待 1 秒

// 重试机制
const result = await retry(async () => await someFunctionThatMightFail(), {
  maxAttempts: 3,
  delayMs: 1000,
  backoff: true,
});
```

## 使用示例

### 示例 1: 代码审查流程

```typescript
import OpenCodeCliSdk from '@workspace/opencode-cli-sdk';

async function reviewPullRequest(files: string[]) {
  const sdk = new OpenCodeCliSdk(process.env.MINIMAX_API_KEY);

  // 1. 安全审计
  const securityResult = await sdk.ops.securityAudit(files);
  console.log('安全审计结果:', securityResult.stdout);

  // 2. 性能分析
  const perfResult = await sdk.ops.analyzePerformance(files);
  console.log('性能分析结果:', perfResult.stdout);

  // 3. 代码质量审查
  const reviewResult = await sdk.ops.reviewCode(files, ['代码可读性', '最佳实践', '潜在bug']);
  console.log('代码审查结果:', reviewResult.stdout);

  return {
    security: securityResult,
    performance: perfResult,
    quality: reviewResult,
  };
}
```

### 示例 2: 批量重构

```typescript
async function modernizeCodebase() {
  const sdk = new OpenCodeCliSdk(process.env.MINIMAX_API_KEY, true);

  const files = ['src/legacy/module1.js', 'src/legacy/module2.js', 'src/legacy/module3.js'];

  const results = await sdk.ops.batchProcess(
    files,
    '将此代码重构为现代 ES6+ 语法，使用 async/await 替代回调',
    {
      concurrency: 2,
      force: true,
      delayBetweenTasks: 2000,
      continueOnError: true,
      onProgress: (completed, total, current) => {
        console.log(`[${completed}/${total}] 处理 ${current.file}`);
        if (current.result.success) {
          console.log(`✓ 成功: ${current.result.duration}ms`);
        } else {
          console.log(`✗ 失败: ${current.result.error}`);
        }
      },
    }
  );

  // 统计结果
  const successful = results.filter((r) => r.result.success).length;
  console.log(`\n完成！成功: ${successful}/${results.length}`);

  return results;
}
```

### 示例 3: UI 设计验证

```typescript
async function validateUIImplementation(designImage: string, codeFiles: string[]) {
  const sdk = new OpenCodeCliSdk(process.env.MINIMAX_API_KEY);

  // 分析设计稿
  const designAnalysis = await sdk.ops.analyzeImage([designImage], {
    analysisType: 'custom',
    customInstruction: '详细描述这个UI设计的布局、颜色、间距和组件',
  });

  // 对比代码实现
  const prompt = sdk
    .createPromptBuilder()
    .setInstruction('查看代码实现和设计稿，提出改进建议以匹配设计')
    .addFile(designImage, '设计稿', true)
    .addFiles(codeFiles.map((f) => ({ path: f })))
    .addConstraint('检查颜色、间距、布局是否一致')
    .addConstraint('指出缺失的设计元素')
    .build();

  const comparisonResult = await sdk.executeStream(prompt, () => {});

  return {
    design: designAnalysis.stdout,
    comparison: comparisonResult.stdout,
  };
}
```

### 示例 4: 自动化测试生成

```typescript
async function generateTestSuite(sourceFiles: string[]) {
  const sdk = new OpenCodeCliSdk(process.env.MINIMAX_API_KEY);

  for (const file of sourceFiles) {
    console.log(`\n为 ${file} 生成测试...`);

    // 生成单元测试
    const testResult = await sdk.ops.generateTests([file], 'jest', {
      force: true,
    });

    if (testResult.success) {
      console.log('✓ 测试生成成功');

      // 可选：审查生成的测试
      const testFile = file.replace(/\.ts$/, '.test.ts');
      const reviewResult = await sdk.ops.reviewCode(
        [testFile],
        ['测试覆盖率', '边界情况', '错误处理']
      );

      console.log('测试审查:', reviewResult.stdout);
    } else {
      console.error('✗ 测试生成失败:', testResult.error);
    }
  }
}
```

## 环境变量

- `MINIMAX_API_KEY`: MiniMax API 密钥（OpenCodeflow / 本仓库推荐；亦可通过构造函数或 `executeStream` 的 `apiKey` 传入）

```bash
export MINIMAX_API_KEY="your-api-key"
```

## 最佳实践

1. **认证方式选择**
   - 本地开发：使用 `opencode auth login`，或在环境中配置 `MINIMAX_API_KEY`
   - 生产环境：使用环境变量 `MINIMAX_API_KEY`（不要在代码中硬编码）
   - 多租户：在 `executeStream` 时动态提供 `apiKey`（仍映射为 `MINIMAX_API_KEY`）

2. **启用详细日志进行调试**

   ```typescript
   const sdk = new OpenCodeCliSdk(undefined, true);
   ```

3. **批量处理时控制并发**

   ```typescript
   await sdk.ops.batchProcess(files, prompt, {
     concurrency: 2,
     delayBetweenTasks: 1000,
   });
   ```

4. **处理错误**
   ```typescript
   const result = await sdk.executeStream(prompt, () => {});
   if (!result.success) {
     console.error('执行失败:', result.error);
   }
   ```

## 常见问题

认证、多租户、登录检查、挂起与超时的一般说明见 **[认证指南](./AUTHENTICATION.md#常见问题)**。以下为执行侧补充。

### 执行与超时

**Q: 命令执行超时怎么办？**  
A: 增加超时时间（默认 5 分钟），例如延长至 10 分钟：

```typescript
await sdk.executeStream(prompt, () => {}, { timeout: 10 * 60 * 1000 });
```

## 相关文档

- **[认证指南](./AUTHENTICATION.md)** — 登录与 API Key、多租户
- **[示例代码](./examples/)** — `basic-usage.ts`、`batch-processing.ts`、`image-analysis.ts` 等

运行测试与用例说明见下文 [测试](#测试)。

### 示例文件一览

- `basic-usage.ts` — 基础使用
- `batch-processing.ts` — 批量处理
- `image-analysis.ts` — 图像分析
- `session-management.ts` — 会话管理
- `complete-example.ts` — 综合示例

## 测试

### 运行回归测试

```bash
pnpm test
```

SDK 包含完整的回归测试套件（63 个测试用例），确保每次修改都不会破坏现有功能。

- **测试统计**: 63 个测试，100% 通过率，~200ms 执行
- **测试文档**: [tests/README.md](./tests/README.md) - 完整的测试说明

## 许可证

MIT

## 贡献

欢迎提交 Issue 和 Pull Request！

**贡献流程**:

1. Fork 本仓库
2. 创建功能分支
3. 提交更改
4. **运行测试** (`pnpm test`) 确保所有测试通过
5. 推送到分支
6. 创建 Pull Request

**重要**: 所有 PR 必须通过回归测试才能合并。
