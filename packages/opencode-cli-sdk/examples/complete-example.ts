/**
 * 完整示例：展示如何在其他项目中使用 opencode-cli-sdk
 *
 * 这个示例演示了一个完整的代码质量检查工具
 */

import OpenCodeCliSdk, { OpenCodeCliResult, BatchProcessResult } from '@workspace/opencode-cli-sdk';

/**
 * 代码质量检查工具类
 */
class CodeQualityChecker {
  private sdk: OpenCodeCliSdk;

  constructor(apiKey: string) {
    this.sdk = new OpenCodeCliSdk(apiKey, true);
  }

  /**
   * 完整的代码审查流程
   */
  async fullReview(files: string[]): Promise<{
    security: OpenCodeCliResult;
    performance: OpenCodeCliResult;
    quality: OpenCodeCliResult;
    summary: string;
  }> {
    console.log('🔍 开始代码审查...\n');

    // 1. 安全审计
    console.log('1️⃣ 执行安全审计...');
    const security = await this.sdk.ops.securityAudit(files);
    console.log(security.success ? '✅ 完成' : '❌ 失败');

    // 2. 性能分析
    console.log('2️⃣ 执行性能分析...');
    const performance = await this.sdk.ops.analyzePerformance(files);
    console.log(performance.success ? '✅ 完成' : '❌ 失败');

    // 3. 代码质量审查
    console.log('3️⃣ 执行代码质量审查...');
    const quality = await this.sdk.ops.reviewCode(files, ['代码可读性', '最佳实践', '潜在bug']);
    console.log(quality.success ? '✅ 完成' : '❌ 失败');

    // 4. 生成总结
    console.log('\n📊 生成审查报告...');
    const summaryPrompt = this.sdk
      .createPromptBuilder()
      .setInstruction('基于以下审查结果，生成一份简洁的总结报告')
      .setContext(
        `
        安全审计: ${security.stdout}
        性能分析: ${performance.stdout}
        质量审查: ${quality.stdout}
      `
      )
      .setExpectedOutput('Markdown 格式的总结报告')
      .build();

    const summaryResult = await this.sdk.executeStream(summaryPrompt, () => {});

    return {
      security,
      performance,
      quality,
      summary: summaryResult.stdout,
    };
  }

  /**
   * 批量重构遗留代码
   */
  async modernizeLegacyCode(files: string[]): Promise<BatchProcessResult[]> {
    console.log(`🔧 开始重构 ${files.length} 个文件...\n`);

    let completed = 0;
    const results = await this.sdk.ops.batchProcess(
      files,
      '将此代码重构为现代 ES6+ 语法，使用 async/await、箭头函数、解构等特性',
      {
        concurrency: 2, // 并发处理 2 个文件
        delayBetweenTasks: 1500, // 1.5 秒延迟
        force: true,
        continueOnError: true,
        onProgress: (done, total, current) => {
          completed = done;
          const percentage = ((done / total) * 100).toFixed(1);
          console.log(`[${percentage}%] ${current.file}`);

          if (current.result.success) {
            const duration = current.result.duration || 0;
            console.log(`  ✅ 成功 (${(duration / 1000).toFixed(2)}s)`);
          } else {
            console.log(`  ❌ 失败: ${current.result.error}`);
          }
        },
      }
    );

    console.log(
      `\n✨ 重构完成！成功: ${results.filter((r) => r.result.success).length}/${files.length}`
    );

    return results;
  }

  /**
   * UI 设计验证
   */
  async validateUIImplementation(
    designFile: string,
    componentFiles: string[],
    styleFiles: string[]
  ): Promise<OpenCodeCliResult> {
    console.log('🎨 开始 UI 设计验证...\n');

    // 1. 分析设计稿
    console.log('1️⃣ 分析设计稿...');
    const designAnalysis = await this.sdk.ops.analyzeImage([designFile], {
      analysisType: 'custom',
      customInstruction:
        '详细描述这个UI设计的：1. 布局结构 2. 颜色方案 3. 间距和对齐 4. 字体和大小 5. 关键UI元素',
    });
    console.log('✅ 完成\n');

    // 2. 对比实现
    console.log('2️⃣ 对比代码实现与设计稿...');
    const prompt = this.sdk
      .createPromptBuilder()
      .setInstruction('对比设计稿和代码实现，找出所有不一致的地方')
      .addFile(designFile, '设计稿', true)
      .addFiles(componentFiles.map((f) => ({ path: f, description: '组件代码' })))
      .addFiles(styleFiles.map((f) => ({ path: f, description: '样式代码' })))
      .addConstraints([
        '检查布局结构是否一致',
        '检查颜色值是否匹配',
        '检查间距和对齐',
        '检查字体和大小',
        '检查响应式设计',
        '列出所有差异并给出修改建议',
      ])
      .setExpectedOutput('结构化的差异列表和修改建议')
      .build();

    const comparison = await this.sdk.executeStream(prompt, () => {});
    console.log('✅ 完成\n');

    return comparison;
  }

  /**
   * 自动生成测试套件
   */
  async generateTestSuite(sourceFiles: string[]): Promise<OpenCodeCliResult[]> {
    console.log(`🧪 为 ${sourceFiles.length} 个文件生成测试...\n`);

    const results: OpenCodeCliResult[] = [];

    for (const file of sourceFiles) {
      console.log(`📝 处理: ${file}`);

      // 生成测试
      const testResult = await this.sdk.ops.generateTests([file], 'jest', {
        force: true,
      });

      if (testResult.success) {
        console.log('  ✅ 测试生成成功');
        results.push(testResult);
      } else {
        console.log(`  ❌ 测试生成失败: ${testResult.error}`);
      }
    }

    console.log(`\n✨ 完成！成功生成 ${results.length}/${sourceFiles.length} 个测试文件`);

    return results;
  }

  /**
   * 图像批量分析
   */
  async analyzeDesignAssets(imageFiles: string[]): Promise<void> {
    console.log(`🖼️ 分析 ${imageFiles.length} 个设计资源...\n`);

    for (const image of imageFiles) {
      console.log(`📷 分析: ${image}`);

      const result = await this.sdk.ops.analyzeImage([image], {
        analysisType: 'custom',
        customInstruction: '描述这个设计资源的用途、风格、颜色方案和建议的使用场景',
      });

      if (result.success) {
        console.log(`✅ 完成\n${result.stdout}\n`);
      } else {
        console.log(`❌ 失败: ${result.error}\n`);
      }

      // 添加延迟
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  }

  /**
   * 会话式交互示例
   */
  async interactiveRefactoring(file: string): Promise<void> {
    console.log('💬 开始交互式重构...\n');

    // 第一轮：分析
    console.log('1️⃣ 分析代码...');
    const analysis = await this.sdk.executeStream(
      `分析 ${file} 并列出所有需要改进的地方`,
      () => {}
    );
    console.log(`✅ 分析完成\n${analysis.stdout}\n`);

    // 获取会话 ID（从输出中提取或使用最新会话）
    const sessions = await this.sdk.listSessions();
    console.log(`📋 当前会话数: ${sessions.length}`);

    // 第二轮：应用修改
    console.log('\n2️⃣ 应用改进建议...');
    const refactor = await this.sdk.resumeSession(
      undefined, // 使用最新会话
      '现在应用你刚才建议的所有改进',
      { force: true }
    );
    console.log(refactor.success ? '✅ 重构完成' : '❌ 重构失败');

    // 第三轮：验证
    console.log('\n3️⃣ 验证修改...');
    const verify = await this.sdk.resumeSession(undefined, '验证修改后的代码是否符合最佳实践');
    console.log(`✅ 验证完成\n${verify.stdout}`);
  }
}

// ============================================================================
// 使用示例
// ============================================================================

async function main() {
  // 从环境变量获取 API Key
  const apiKey = process.env.MINIMAX_API_KEY;
  if (!apiKey) {
    console.error('❌ 请设置 MINIMAX_API_KEY 环境变量');
    process.exit(1);
  }

  // 创建工具实例
  const checker = new CodeQualityChecker(apiKey);

  // 示例 1: 完整代码审查
  console.log('═══════════════════════════════════════');
  console.log('示例 1: 完整代码审查');
  console.log('═══════════════════════════════════════\n');

  const reviewResult = await checker.fullReview(['src/api.ts', 'src/auth.ts']);

  console.log('\n📊 审查总结:');
  console.log(reviewResult.summary);

  // 示例 2: 批量重构
  console.log('\n═══════════════════════════════════════');
  console.log('示例 2: 批量重构遗留代码');
  console.log('═══════════════════════════════════════\n');

  await checker.modernizeLegacyCode(['src/legacy/module1.js', 'src/legacy/module2.js']);

  // 示例 3: UI 验证
  console.log('\n═══════════════════════════════════════');
  console.log('示例 3: UI 设计验证');
  console.log('═══════════════════════════════════════\n');

  const uiResult = await checker.validateUIImplementation(
    'designs/homepage.png',
    ['src/components/Homepage.tsx'],
    ['src/styles/homepage.css']
  );

  console.log('🎨 UI 验证结果:');
  console.log(uiResult.stdout);

  // 示例 4: 生成测试
  console.log('\n═══════════════════════════════════════');
  console.log('示例 4: 自动生成测试');
  console.log('═══════════════════════════════════════\n');

  await checker.generateTestSuite(['src/utils.ts', 'src/helpers.ts']);

  // 示例 5: 交互式重构
  console.log('\n═══════════════════════════════════════');
  console.log('示例 5: 交互式重构');
  console.log('═══════════════════════════════════════\n');

  await checker.interactiveRefactoring('src/complex-logic.ts');

  console.log('\n✨ 所有示例执行完成！');
}

// 运行示例
if (require.main === module) {
  main().catch((error) => {
    console.error('❌ 执行出错:', error);
    process.exit(1);
  });
}

export { CodeQualityChecker };
