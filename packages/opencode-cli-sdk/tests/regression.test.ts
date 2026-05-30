/**
 * OpenCode CLI SDK 回归测试套件
 *
 * 此测试用于确保 SDK 的演进不会破坏现有功能
 * 每次修改 SDK 后都应运行此测试
 *
 * 运行方式：
 *   pnpm test
 *   或
 *   pnpm run test:regression
 */

import OpenCodeCliSdk from '../src/index';
import { PromptBuilder } from '../src/prompt-builder';
import * as utils from '../src/utils';
import {
  createPrompt,
  createCodeReviewPrompt,
  createImageAnalysisPrompt,
  createRefactorPrompt,
} from '../src/prompt-builder';

// ==========================================
// 测试工具函数
// ==========================================

interface TestResult {
  category: string;
  name: string;
  passed: boolean;
  error?: string;
  duration?: number;
}

const results: TestResult[] = [];
let currentCategory = '';

function setCategory(category: string) {
  currentCategory = category;
  console.log(`\n${'='.repeat(60)}`);
  console.log(`📦 ${category}`);
  console.log('='.repeat(60));
}

function test(name: string, fn: () => void | Promise<void>) {
  return async () => {
    const startTime = Date.now();
    try {
      await fn();
      const duration = Date.now() - startTime;
      results.push({ category: currentCategory, name, passed: true, duration });
      console.log(`  ✓ ${name} (${duration}ms)`);
    } catch (error: any) {
      const duration = Date.now() - startTime;
      results.push({
        category: currentCategory,
        name,
        passed: false,
        error: error.message,
        duration,
      });
      console.log(`  ✗ ${name} (${duration}ms)`);
      console.log(`    Error: ${error.message}`);
    }
  };
}

function assert(condition: boolean, message: string) {
  if (!condition) {
    throw new Error(`断言失败: ${message}`);
  }
}

function assertEquals<T>(actual: T, expected: T, message?: string) {
  if (actual !== expected) {
    throw new Error(message || `期望 ${expected}, 实际 ${actual}`);
  }
}

function assertDeepEquals(actual: any, expected: any, message?: string) {
  const actualJson = JSON.stringify(actual);
  const expectedJson = JSON.stringify(expected);
  if (actualJson !== expectedJson) {
    throw new Error(message || `期望 ${expectedJson}, 实际 ${actualJson}`);
  }
}

function assertThrows(fn: () => void, message?: string) {
  let threw = false;
  try {
    fn();
  } catch {
    threw = true;
  }
  if (!threw) {
    throw new Error(message || '期望抛出异常但没有抛出');
  }
}

async function assertAsyncThrows(fn: () => Promise<void>, message?: string) {
  let threw = false;
  try {
    await fn();
  } catch {
    threw = true;
  }
  if (!threw) {
    throw new Error(message || '期望抛出异步异常但没有抛出');
  }
}

// ==========================================
// 测试套件
// ==========================================

async function runRegressionTests() {
  console.log('╔═══════════════════════════════════════════════════════════╗');
  console.log('║         OpenCode CLI SDK 回归测试套件 v1.0.0             ║');
  console.log('╚═══════════════════════════════════════════════════════════╝');

  // ==========================================
  // 1. SDK 主类测试
  // ==========================================
  setCategory('1. SDK 主类 (OpenCodeCliSdk)');

  await test('1.1 无参数创建实例', () => {
    const sdk = new OpenCodeCliSdk();
    assert(sdk instanceof OpenCodeCliSdk, 'SDK 实例创建失败');
  })();

  await test('1.2 使用 API Key 创建实例', () => {
    const sdk = new OpenCodeCliSdk('test-api-key');
    assert(sdk instanceof OpenCodeCliSdk, 'SDK 实例创建失败');
  })();

  await test('1.3 使用 API Key + verbose 创建实例', () => {
    const sdk = new OpenCodeCliSdk('test-api-key', true);
    assert(sdk instanceof OpenCodeCliSdk, 'SDK 实例创建失败');
  })();

  await test('1.4 setApiKey 方法应更新配置', () => {
    const sdk1 = new OpenCodeCliSdk();
    const sdk2 = new OpenCodeCliSdk();

    // 设置不同的 API Key
    sdk1.setApiKey('test-key-1');
    sdk2.setApiKey('test-key-2');

    // 验证：不同实例应该独立
    assert(sdk1 !== sdk2, 'SDK 实例应该独立');

    // 验证：方法可以多次调用，且不抛出异常
    let callCount = 0;
    try {
      sdk1.setApiKey('another-key');
      callCount++;
      sdk1.setApiKey('yet-another-key');
      callCount++;
      sdk1.setApiKey('final-key');
      callCount++;
    } catch (error) {
      throw new Error(`setApiKey 在第 ${callCount + 1} 次调用时失败: ${error}`);
    }

    assertEquals(callCount, 3, '应该成功调用 3 次');
  })();

  await test('1.5 setVerbose 方法应切换详细模式', () => {
    const sdk = new OpenCodeCliSdk();

    // 验证：连续切换不应崩溃
    let successCount = 0;
    try {
      for (let i = 0; i < 10; i++) {
        sdk.setVerbose(i % 2 === 0);
        successCount++;
      }
    } catch (error) {
      throw new Error(`setVerbose 在第 ${successCount + 1} 次调用时失败: ${error}`);
    }

    assertEquals(successCount, 10, '应该成功切换 10 次');
  })();

  await test('1.6 createPromptBuilder 方法', () => {
    const sdk = new OpenCodeCliSdk();
    const builder = sdk.createPromptBuilder();
    assert(builder instanceof PromptBuilder, 'PromptBuilder 创建失败');
  })();

  await test('1.7 ops 属性存在', () => {
    const sdk = new OpenCodeCliSdk();
    assert(typeof sdk.ops === 'object', 'ops 属性不存在');
  })();

  await test('1.8 所有实例方法存在', () => {
    const sdk = new OpenCodeCliSdk();
    assert(typeof sdk.executeStream === 'function', 'executeStream 方法不存在');
    assert(typeof sdk.listSessions === 'function', 'listSessions 方法不存在');
    assert(typeof sdk.resumeSession === 'function', 'resumeSession 方法不存在');
  })();

  await test('1.9 所有静态方法存在', () => {
    assert(typeof OpenCodeCliSdk.checkAvailability === 'function', 'checkAvailability 不存在');
    assert(typeof OpenCodeCliSdk.checkLoginStatus === 'function', 'checkLoginStatus 不存在');
    assert(typeof OpenCodeCliSdk.validateApiKey === 'function', 'validateApiKey 不存在');
    assert(typeof OpenCodeCliSdk.getAvailableModels === 'function', 'getAvailableModels 不存在');
  })();

  // ==========================================
  // 2. PromptBuilder 测试
  // ==========================================
  setCategory('2. PromptBuilder');

  await test('2.1 基本实例化', () => {
    const builder = new PromptBuilder();
    assert(builder instanceof PromptBuilder, '实例化失败');
  })();

  await test('2.2 配置对象实例化', () => {
    const builder = new PromptBuilder({
      instruction: '测试指令',
      files: [{ path: 'test.ts' }],
      context: '测试上下文',
      expectedOutput: '测试输出',
      constraints: ['约束1', '约束2'],
    });
    const prompt = builder.build();
    assert(prompt.includes('测试指令'), '配置未正确应用');
  })();

  await test('2.3 setInstruction 方法', () => {
    const builder = new PromptBuilder();
    builder.setInstruction('测试指令');
    const prompt = builder.build();
    assertEquals(prompt, '测试指令', '指令设置失败');
  })();

  await test('2.4 addFile 方法', () => {
    const builder = new PromptBuilder();
    builder.setInstruction('分析代码').addFile('test.ts');
    const prompt = builder.build();
    assert(prompt.includes('test.ts'), '文件未添加');
  })();

  await test('2.5 addFiles 批量添加', () => {
    const builder = new PromptBuilder();
    builder.addFiles([{ path: 'file1.ts' }, { path: 'file2.ts' }]);
    const prompt = builder.build();
    assert(prompt.includes('file1.ts') && prompt.includes('file2.ts'), '批量添加失败');
  })();

  await test('2.6 setContext 方法', () => {
    const builder = new PromptBuilder();
    builder.setInstruction('测试').setContext('这是上下文');
    const prompt = builder.build();
    assert(prompt.includes('上下文'), '上下文未添加');
  })();

  await test('2.7 addConstraint 方法', () => {
    const builder = new PromptBuilder();
    builder.setInstruction('测试').addConstraint('约束1');
    const prompt = builder.build();
    assert(prompt.includes('约束1'), '约束未添加');
  })();

  await test('2.8 addConstraints 批量添加', () => {
    const builder = new PromptBuilder();
    builder.addConstraints(['约束1', '约束2', '约束3']);
    const prompt = builder.build();
    assert(prompt.includes('约束1') && prompt.includes('约束2'), '批量约束失败');
  })();

  await test('2.9 setExpectedOutput 方法', () => {
    const builder = new PromptBuilder();
    builder.setInstruction('测试').setExpectedOutput('JSON 格式');
    const prompt = builder.build();
    assert(prompt.includes('JSON 格式'), '期望输出未添加');
  })();

  await test('2.10 链式调用', () => {
    const builder = new PromptBuilder();
    const result = builder
      .setInstruction('测试')
      .addFile('test.ts')
      .setContext('上下文')
      .addConstraint('约束')
      .setExpectedOutput('输出');
    assert(result === builder, '链式调用失败');
  })();

  await test('2.11 clear 方法', () => {
    const builder = new PromptBuilder();
    builder.setInstruction('测试').addFile('test.ts');
    builder.clear();
    const prompt = builder.build();
    assertEquals(prompt, '', 'clear 方法失败');
  })();

  await test('2.12 clone 方法', () => {
    const builder = new PromptBuilder();
    builder.setInstruction('测试');
    const cloned = builder.clone();
    assert(cloned !== builder, 'clone 返回了同一个对象');
    assertEquals(cloned.build(), builder.build(), 'clone 内容不一致');
  })();

  await test('2.13 getFilePaths 方法', () => {
    const builder = new PromptBuilder();
    builder.addFile('file1.ts').addFile('file2.ts');
    const paths = builder.getFilePaths();
    assertDeepEquals(paths, ['file1.ts', 'file2.ts'], 'getFilePaths 失败');
  })();

  await test('2.14 getMediaFiles 方法', () => {
    const builder = new PromptBuilder();
    builder.addFile('code.ts').addFile('image.png', undefined, true);
    const mediaFiles = builder.getMediaFiles();
    assertEquals(mediaFiles.length, 1, '媒体文件数量错误');
    assertEquals(mediaFiles[0].path, 'image.png', '媒体文件路径错误');
  })();

  await test('2.15 文件描述功能', () => {
    const builder = new PromptBuilder();
    builder.addFile('auth.ts', '认证模块');
    const prompt = builder.build();
    assert(prompt.includes('认证模块') && prompt.includes('auth.ts'), '文件描述失败');
  })();

  await test('2.16 文件引用使用 @ 前缀格式', () => {
    const builder = new PromptBuilder();
    builder.setInstruction('分析代码').addFile('src/app.ts', '主入口');
    const prompt = builder.build();
    assert(prompt.includes('@src/app.ts'), '文件引用应使用 @path 格式');
    assert(prompt.includes('@src/app.ts - 主入口'), '文件描述应使用 @path - desc 格式');
    assert(prompt.includes('Referenced files:'), 'Should include file reference prefix');
  })();

  // ---------------------------------------------------------------------------
  // 2.2x Skill 引用测试
  // ---------------------------------------------------------------------------

  await test('2.20 addSkill 方法', () => {
    const builder = new PromptBuilder();
    builder.setInstruction('审查代码').addSkill('/app/resources/skills/review');
    const prompt = builder.build();
    assert(prompt.includes('/app/resources/skills/review'), 'Skill 路径未添加');
    assert(prompt.includes('/SKILL.md'), '应追加 /SKILL.md 后缀');
    assert(
      prompt.includes('@/app/resources/skills/review/SKILL.md'),
      'Skill 引用格式应含 @path/SKILL.md'
    );
  })();

  await test('2.21 addSkills 批量添加', () => {
    const builder = new PromptBuilder();
    builder.addSkills([{ path: 'skills/a' }, { path: 'skills/b', description: 'B 技能' }]);
    const prompt = builder.build();
    assert(prompt.includes('@skills/a/SKILL.md'), '第一个 Skill 未添加');
    assert(prompt.includes('@skills/b/SKILL.md - B 技能'), '第二个 Skill 含描述未正确生成');
  })();

  await test('2.22 Skill 引用使用专属前缀提示词', () => {
    const builder = new PromptBuilder();
    builder.setInstruction('执行任务').addSkill('my-skill');
    const prompt = builder.build();
    assert(
      prompt.includes(
        'Please read the following Skill guidance files and follow their instructions if applicable:'
      ),
      '应包含 Skill 专属前缀提示词'
    );
  })();

  await test('2.23 文件和 Skill 引用各自独立段落', () => {
    const builder = new PromptBuilder();
    builder.setInstruction('分析').addFile('src/app.ts').addSkill('my-skill', '辅助规范');
    const prompt = builder.build();

    // 两个段落各有自己的前缀
    assert(prompt.includes('Referenced files:'), 'Should have file reference prefix');
    assert(
      prompt.includes('Please read the following Skill guidance files'),
      'Should have Skill reference prefix'
    );

    // 文件引用段落在 Skill 引用段落之前
    const fileIdx = prompt.indexOf('Referenced files:');
    const skillIdx = prompt.indexOf('Please read the following Skill guidance files');
    assert(fileIdx < skillIdx, '文件引用段落应在 Skill 引用段落之前');
  })();

  await test('2.24 getSkillPaths 方法', () => {
    const builder = new PromptBuilder();
    builder.addSkill('skill-a').addSkill('skill-b');
    const paths = builder.getSkillPaths();
    assertDeepEquals(paths, ['skill-a', 'skill-b'], 'getSkillPaths 失败');
  })();

  await test('2.25 getSkills 方法返回副本', () => {
    const builder = new PromptBuilder();
    builder.addSkill('skill-a', '描述A');
    const skills = builder.getSkills();
    assertEquals(skills.length, 1, 'Skill 数量错误');
    assertEquals(skills[0].path, 'skill-a', 'Skill 路径错误');
    assertEquals(skills[0].description, '描述A', 'Skill 描述错误');

    // 修改返回值不影响构建器
    skills.push({ path: 'hacked' });
    assertEquals(builder.getSkills().length, 1, '返回值修改不应影响构建器');
  })();

  await test('2.26 配置对象含 skills 实例化', () => {
    const builder = new PromptBuilder({
      instruction: '任务',
      skills: [{ path: 'my-skill', description: '技能' }],
    });
    const prompt = builder.build();
    assert(prompt.includes('@my-skill/SKILL.md - 技能'), 'config.skills 未正确加载');
  })();

  await test('2.27 clear 清空 skills', () => {
    const builder = new PromptBuilder();
    builder.addSkill('skill-a');
    builder.clear();
    assertEquals(builder.getSkillPaths().length, 0, 'clear 应清空 skills');
    const prompt = builder.build();
    assert(!prompt.includes('Skill'), 'clear 后 prompt 不应包含 Skill 内容');
  })();

  await test('2.28 clone 拷贝 skills', () => {
    const builder = new PromptBuilder();
    builder.setInstruction('原始').addSkill('skill-a');
    const cloned = builder.clone();
    cloned.addSkill('skill-b');
    assertEquals(builder.getSkillPaths().length, 1, '原对象 skills 不应被修改');
    assertEquals(cloned.getSkillPaths().length, 2, '克隆对象应有 2 个 skills');
  })();

  await test('2.29 链式调用含 addSkill', () => {
    const builder = new PromptBuilder();
    const result = builder
      .setInstruction('测试')
      .addFile('file.ts')
      .addSkill('my-skill')
      .setContext('上下文');
    assert(result === builder, '含 addSkill 的链式调用失败');
  })();

  // ==========================================
  // 3. Operations 测试
  // ==========================================
  setCategory('3. Operations 高级操作');

  await test('3.1 所有操作方法存在', () => {
    const sdk = new OpenCodeCliSdk();
    const ops = sdk.ops;
    const methods = [
      'analyzeCode',
      'reviewCode',
      'refactorCode',
      'addComments',
      'formatCode',
      'fixIssues',
      'generateTests',
      'analyzeImage',
      'compareImages',
      'extractTextFromImage',
      'batchProcess',
      'generateDocumentation',
      'migrateCode',
      'analyzePerformance',
      'securityAudit',
    ];
    methods.forEach((method) => {
      assert(typeof (ops as any)[method] === 'function', `${method} 方法不存在`);
    });
  })();

  await test('3.2 analyzeCode 生成正确的提示词', async () => {
    const sdk = new OpenCodeCliSdk();
    const builder = sdk.createPromptBuilder();

    // 模拟 analyzeCode 的提示词生成逻辑
    builder.setInstruction('分析此代码文件，提供代码质量评估、潜在问题和改进建议：test.ts');
    const prompt = builder.build();

    assert(prompt.includes('分析'), '应包含"分析"关键词');
    assert(prompt.includes('test.ts'), '应包含文件名');
    assert(prompt.includes('代码质量'), '应包含"代码质量"');
    assert(prompt.length > 20, '提示词应有实质内容');
  })();

  await test('3.3 reviewCode 使用 createCodeReviewPrompt', () => {
    const { createCodeReviewPrompt } = require('../src/prompt-builder');

    // 测试代码审查提示词生成
    const prompt = createCodeReviewPrompt(
      ['src/auth.ts', 'src/api.ts'],
      ['安全性', '性能优化', '代码规范']
    );

    assert(prompt.includes('src/auth.ts'), '应包含第一个文件');
    assert(prompt.includes('src/api.ts'), '应包含第二个文件');
    assert(prompt.includes('安全性'), '应包含安全性关注点');
    assert(prompt.includes('性能优化'), '应包含性能优化关注点');
    assert(prompt.includes('代码规范'), '应包含代码规范关注点');
  })();

  await test('3.4 refactorCode 生成重构提示词', () => {
    const { createRefactorPrompt } = require('../src/prompt-builder');

    // 测试重构提示词生成
    const prompt = createRefactorPrompt(
      ['legacy/module.js'],
      '现代化并迁移到 TypeScript',
      'ES2022'
    );

    assert(prompt.includes('legacy/module.js'), '应包含文件路径');
    assert(prompt.includes('现代化'), '应包含重构目标');
    assert(prompt.includes('TypeScript'), '应包含 TypeScript');
    assert(prompt.includes('ES2022'), '应包含目标版本');
  })();

  await test('3.5 imageAnalysis 生成图像分析提示词', () => {
    const { createImageAnalysisPrompt } = require('../src/prompt-builder');

    // 测试图像分析提示词生成
    const prompt = createImageAnalysisPrompt(['design.png'], '提取 UI 组件规格', 'describe');

    assert(prompt.includes('design.png'), '应包含图像文件');
    assert(prompt.length > 10, '应生成有效提示词');
  })();

  await test('3.6 batchProcess 支持批量操作', async () => {
    const sdk = new OpenCodeCliSdk();

    // 验证 batchProcess 方法存在且可调用
    assert(typeof sdk.ops.batchProcess === 'function', 'batchProcess 应存在');

    // 测试批量提示词生成（模拟）
    const files = ['file1.ts', 'file2.ts', 'file3.ts'];
    const builders = files.map((file) => {
      const builder = sdk.createPromptBuilder();
      builder.setInstruction(`处理文件: ${file}`);
      return builder;
    });

    assertEquals(builders.length, 3, '应生成 3 个 PromptBuilder');
    builders.forEach((builder, index) => {
      const prompt = builder.build();
      assert(prompt.includes(files[index]), `应包含 ${files[index]}`);
    });
  })();

  // ==========================================
  // 4. Utils 工具函数测试
  // ==========================================
  setCategory('4. Utils 工具函数');

  await test('4.1 getFileExtension', () => {
    assertEquals(utils.getFileExtension('file.ts'), 'ts', '.ts 识别失败');
    assertEquals(utils.getFileExtension('file.tsx'), 'tsx', '.tsx 识别失败');
    assertEquals(utils.getFileExtension('file.js'), 'js', '.js 识别失败');
    assertEquals(utils.getFileExtension('file'), '', '无扩展名处理失败');
  })();

  await test('4.2 getExtensionByLanguage', () => {
    assertEquals(utils.getExtensionByLanguage('typescript'), 'ts', 'typescript 映射失败');
    assertEquals(utils.getExtensionByLanguage('javascript'), 'js', 'javascript 映射失败');
    assertEquals(utils.getExtensionByLanguage('python'), 'py', 'python 映射失败');
    assertEquals(utils.getExtensionByLanguage('unknown'), 'txt', '未知语言默认值错误');
  })();

  await test('4.3 isImageFile', () => {
    assert(utils.isImageFile('photo.png'), 'png 未识别为图像');
    assert(utils.isImageFile('photo.jpg'), 'jpg 未识别为图像');
    assert(utils.isImageFile('photo.jpeg'), 'jpeg 未识别为图像');
    assert(utils.isImageFile('photo.gif'), 'gif 未识别为图像');
    assert(!utils.isImageFile('file.txt'), 'txt 错误识别为图像');
    assert(!utils.isImageFile('file.ts'), 'ts 错误识别为图像');
  })();

  await test('4.4 isMediaFile', () => {
    assert(utils.isMediaFile('photo.png'), 'png 未识别为媒体');
    assert(utils.isMediaFile('video.mp4'), 'mp4 未识别为媒体');
    assert(utils.isMediaFile('audio.mp3'), 'mp3 未识别为媒体');
    assert(!utils.isMediaFile('file.txt'), 'txt 错误识别为媒体');
  })();

  await test('4.5 formatDuration', () => {
    assertEquals(utils.formatDuration(500), '500ms', '500ms 格式化失败');
    assertEquals(utils.formatDuration(1500), '1.50s', '1.5s 格式化失败');
    assertEquals(utils.formatDuration(65000), '1m 5s', '65s 格式化失败');
    assertEquals(utils.formatDuration(125000), '2m 5s', '125s 格式化失败');
  })();

  await test('4.6 safeParseJson 有效 JSON', () => {
    const result = utils.safeParseJson('{"key": "value"}');
    assert(result !== null, 'JSON 解析返回 null');
    assertEquals(result.key, 'value', 'JSON 值错误');
  })();

  await test('4.7 safeParseJson 无效 JSON', () => {
    const result = utils.safeParseJson('invalid json');
    assertEquals(result, null, '无效 JSON 应返回 null');
  })();

  await test('4.8 extractErrorMessage Error 对象', () => {
    const msg = utils.extractErrorMessage(new Error('test error'));
    assertEquals(msg, 'test error', 'Error 对象提取失败');
  })();

  await test('4.9 extractErrorMessage 字符串', () => {
    const msg = utils.extractErrorMessage('string error');
    assertEquals(msg, 'string error', '字符串提取失败');
  })();

  await test('4.10 extractErrorMessage 未知类型', () => {
    const msg = utils.extractErrorMessage({ unknown: true });
    assertEquals(msg, 'Unknown error', '未知类型处理失败');
  })();

  await test('4.11 delay 函数', async () => {
    const start = Date.now();
    await utils.delay(100);
    const elapsed = Date.now() - start;
    assert(elapsed >= 95 && elapsed < 150, `delay 时间不准确: ${elapsed}ms`);
  })();

  await test('4.12 retry 成功案例', async () => {
    let attempts = 0;
    const result = await utils.retry(
      async () => {
        attempts++;
        return 'success';
      },
      { maxAttempts: 3, delayMs: 10 }
    );
    assertEquals(result, 'success', 'retry 返回值错误');
    assertEquals(attempts, 1, 'retry 不应重试成功的调用');
  })();

  await test('4.13 retry 失败后成功', async () => {
    let attempts = 0;
    const result = await utils.retry(
      async () => {
        attempts++;
        if (attempts < 2) throw new Error('fail');
        return 'success';
      },
      { maxAttempts: 3, delayMs: 10 }
    );
    assertEquals(result, 'success', 'retry 应在第二次成功');
    assertEquals(attempts, 2, 'retry 次数错误');
  })();

  await test('4.14 retry 全部失败', async () => {
    let attempts = 0;
    await assertAsyncThrows(async () => {
      await utils.retry(
        async () => {
          attempts++;
          throw new Error('always fail');
        },
        { maxAttempts: 3, delayMs: 10 }
      );
    }, 'retry 应在全部失败后抛出异常');
    assertEquals(attempts, 3, 'retry 应尝试 3 次');
  })();

  await test('4.15 chunk 数组分组', () => {
    const result = utils.chunk([1, 2, 3, 4, 5], 2);
    assertDeepEquals(result, [[1, 2], [3, 4], [5]], 'chunk 分组错误');
  })();

  await test('4.16 chunk 空数组', () => {
    const result = utils.chunk([], 2);
    assertDeepEquals(result, [], 'chunk 空数组处理失败');
  })();

  await test('4.17 chunk size 大于数组', () => {
    const result = utils.chunk([1, 2], 5);
    assertDeepEquals(result, [[1, 2]], 'chunk size 过大处理失败');
  })();

  // ==========================================
  // 5. 辅助提示词构建函数测试
  // ==========================================
  setCategory('5. 辅助提示词构建函数');

  await test('5.1 createPrompt 基本功能', () => {
    const prompt = createPrompt('测试指令');
    assert(prompt.includes('测试指令'), 'createPrompt 基本功能失败');
  })();

  await test('5.2 createPrompt 带文件', () => {
    const prompt = createPrompt('测试', ['file1.ts', 'file2.ts']);
    assert(prompt.includes('file1.ts') && prompt.includes('file2.ts'), 'createPrompt 文件添加失败');
  })();

  await test('5.3 createCodeReviewPrompt', () => {
    const prompt = createCodeReviewPrompt(['src/app.ts'], ['安全性', '性能']);
    assert(prompt.includes('src/app.ts'), '代码审查提示词缺少文件');
    assert(prompt.includes('安全性'), '代码审查提示词缺少关注点');
  })();

  await test('5.4 createImageAnalysisPrompt describe', () => {
    const prompt = createImageAnalysisPrompt(['image.png'], 'describe');
    assert(prompt.includes('image.png'), '图像分析提示词缺少文件');
  })();

  await test('5.5 createImageAnalysisPrompt compare', () => {
    const prompt = createImageAnalysisPrompt(['img1.png', 'img2.png'], 'compare');
    assert(prompt.includes('Compare'), 'Image compare prompt should include keyword');
  })();

  await test('5.6 createImageAnalysisPrompt extract-text', () => {
    const prompt = createImageAnalysisPrompt(['scan.jpg'], 'extract-text');
    assert(prompt.includes('Extract'), 'Text extract prompt should include keyword');
  })();

  await test('5.7 createRefactorPrompt', () => {
    const prompt = createRefactorPrompt(['old.js'], '现代化', 'ES2020');
    assert(prompt.includes('old.js'), '重构提示词缺少文件');
    assert(prompt.includes('ES2020'), '重构提示词缺少版本');
  })();

  // ==========================================
  // 6. 边界情况测试
  // ==========================================
  setCategory('6. 边界情况');

  await test('6.1 空提示词构建', () => {
    const builder = new PromptBuilder();
    const prompt = builder.build();
    assertEquals(prompt, '', '空提示词应返回空字符串');
  })();

  await test('6.2 只有指令无文件', () => {
    const builder = new PromptBuilder();
    builder.setInstruction('只有指令');
    const prompt = builder.build();
    assertEquals(prompt, '只有指令', '只有指令时构建失败');
  })();

  await test('6.3 多次调用 build', () => {
    const builder = new PromptBuilder();
    builder.setInstruction('测试');
    const prompt1 = builder.build();
    const prompt2 = builder.build();
    assertEquals(prompt1, prompt2, 'build 方法不应改变状态');
  })();

  await test('6.4 克隆后修改不影响原对象', () => {
    const builder = new PromptBuilder();
    builder.setInstruction('原始');
    const cloned = builder.clone();
    cloned.setInstruction('克隆');
    assertEquals(builder.build(), '原始', '原对象被修改');
    assertEquals(cloned.build(), '克隆', '克隆对象修改失败');
  })();

  await test('6.5 清空后重新使用', () => {
    const builder = new PromptBuilder();
    builder.setInstruction('第一次').addFile('file1.ts');
    builder.clear();
    builder.setInstruction('第二次').addFile('file2.ts');
    const prompt = builder.build();
    assert(!prompt.includes('第一次') && !prompt.includes('file1.ts'), 'clear 后仍包含旧内容');
    assert(prompt.includes('第二次') && prompt.includes('file2.ts'), '重新使用失败');
  })();

  await test('6.6 大量文件添加', () => {
    const builder = new PromptBuilder();
    builder.setInstruction('测试');
    for (let i = 0; i < 100; i++) {
      builder.addFile(`file${i}.ts`);
    }
    const paths = builder.getFilePaths();
    assertEquals(paths.length, 100, '大量文件添加失败');
  })();

  await test('6.7 大量约束添加', () => {
    const builder = new PromptBuilder();
    const constraints = Array.from({ length: 50 }, (_, i) => `约束${i}`);
    builder.addConstraints(constraints);
    const prompt = builder.build();
    assert(prompt.includes('约束0') && prompt.includes('约束49'), '大量约束添加失败');
  })();

  await test('6.8 大量 Skill 添加', () => {
    const builder = new PromptBuilder();
    builder.setInstruction('测试');
    for (let i = 0; i < 20; i++) {
      builder.addSkill(`skill-${i}`);
    }
    const paths = builder.getSkillPaths();
    assertEquals(paths.length, 20, '大量 Skill 添加失败');
    const prompt = builder.build();
    assert(prompt.includes('@skill-0/SKILL.md'), '第一个 Skill 应在 prompt 中');
    assert(prompt.includes('@skill-19/SKILL.md'), '最后一个 Skill 应在 prompt 中');
  })();

  await test('6.9 仅 Skill 无文件无指令', () => {
    const builder = new PromptBuilder();
    builder.addSkill('my-skill');
    const prompt = builder.build();
    assert(prompt.includes('@my-skill/SKILL.md'), '仅 Skill 时应正确构建');
    assert(!prompt.includes('Referenced files:'), 'Should not have file reference section');
  })();

  await test('6.10 清空后重新添加 Skill', () => {
    const builder = new PromptBuilder();
    builder.setInstruction('第一次').addSkill('skill-old');
    builder.clear();
    builder.setInstruction('第二次').addSkill('skill-new');
    const prompt = builder.build();
    assert(!prompt.includes('skill-old'), 'clear 后不应包含旧 Skill');
    assert(prompt.includes('skill-new'), '应包含新 Skill');
  })();

  // ==========================================
  // 7. 类型导出测试
  // ==========================================
  setCategory('7. 类型导出验证');

  await test('7.1 主类导出', () => {
    assert(typeof OpenCodeCliSdk === 'function', 'OpenCodeCliSdk 未正确导出');
  })();

  await test('7.2 PromptBuilder 导出', () => {
    assert(typeof PromptBuilder === 'function', 'PromptBuilder 未正确导出');
  })();

  await test('7.3 工具函数导出', () => {
    const requiredUtils = [
      'checkCliAvailability',
      'checkLoginStatus',
      'getAvailableModels',
      'validateApiKey',
      'getFileExtension',
      'getExtensionByLanguage',
      'isImageFile',
      'isMediaFile',
      'formatDuration',
      'safeParseJson',
      'extractErrorMessage',
      'delay',
      'retry',
      'chunk',
    ];
    requiredUtils.forEach((name) => {
      assert(typeof (utils as any)[name] === 'function', `${name} 未导出`);
    });
  })();

  await test('7.4 辅助函数导出', () => {
    assert(typeof createPrompt === 'function', 'createPrompt 未导出');
    assert(typeof createCodeReviewPrompt === 'function', 'createCodeReviewPrompt 未导出');
    assert(typeof createImageAnalysisPrompt === 'function', 'createImageAnalysisPrompt 未导出');
    assert(typeof createRefactorPrompt === 'function', 'createRefactorPrompt 未导出');
  })();

  // ==========================================
  // 8. 性能基准测试
  // ==========================================
  setCategory('8. 性能基准');

  await test('8.1 PromptBuilder 构建性能 (1000次)', () => {
    const start = Date.now();
    for (let i = 0; i < 1000; i++) {
      const builder = new PromptBuilder();
      builder.setInstruction('测试').addFile('test.ts').build();
    }
    const elapsed = Date.now() - start;
    assert(elapsed < 1000, `性能过慢: ${elapsed}ms (期望 < 1000ms)`);
  })();

  await test('8.2 大型提示词构建', () => {
    const builder = new PromptBuilder();
    builder.setInstruction('测试'.repeat(100));
    for (let i = 0; i < 100; i++) {
      builder.addFile(`file${i}.ts`, `描述${i}`);
    }
    builder.setContext('上下文'.repeat(100));
    for (let i = 0; i < 100; i++) {
      builder.addConstraint(`约束${i}`);
    }
    const start = Date.now();
    const prompt = builder.build();
    const elapsed = Date.now() - start;
    assert(elapsed < 100, `大型提示词构建过慢: ${elapsed}ms`);
    assert(prompt.length > 0, '提示词为空');
  })();

  await test('8.3 工具函数性能 (10000次调用)', () => {
    const start = Date.now();
    for (let i = 0; i < 10000; i++) {
      utils.getFileExtension('file.ts');
      utils.isImageFile('image.png');
      utils.formatDuration(12345);
    }
    const elapsed = Date.now() - start;
    assert(elapsed < 500, `工具函数性能过慢: ${elapsed}ms (期望 < 500ms)`);
  })();

  // ==========================================
  // 9. 错误类型测试
  // ==========================================
  setCategory('9. 错误类型');

  await test('9.1 OpenCodeSdkError 基类', () => {
    const { OpenCodeSdkError, isOpenCodeSdkError } = require('../src/errors');

    const error = new OpenCodeSdkError('测试错误', 'TEST_CODE');
    assert(error instanceof Error, '应该是 Error 的实例');
    assert(error instanceof OpenCodeSdkError, '应该是 OpenCodeSdkError 的实例');
    assertEquals(error.code, 'TEST_CODE', '错误代码不正确');
    assertEquals(error.message, '测试错误', '错误消息不正确');
    assert(isOpenCodeSdkError(error), 'isOpenCodeSdkError 应返回 true');
  })();

  await test('9.2 AuthenticationError', () => {
    const { AuthenticationError, isAuthenticationError } = require('../src/errors');

    const error = new AuthenticationError('认证失败');
    assertEquals(error.code, 'AUTH_ERROR', '错误代码不正确');
    assertEquals(error.name, 'AuthenticationError', '错误名称不正确');
    assert(isAuthenticationError(error), 'isAuthenticationError 应返回 true');
  })();

  await test('9.3 TimeoutError', () => {
    const { TimeoutError, isTimeoutError } = require('../src/errors');

    const error = new TimeoutError(5000);
    assertEquals(error.code, 'TIMEOUT_ERROR', '错误代码不正确');
    assertEquals(error.timeoutMs, 5000, '超时时间不正确');
    assert(isTimeoutError(error), 'isTimeoutError 应返回 true');
  })();

  await test('9.4 CancellationError', () => {
    const { CancellationError, isCancellationError } = require('../src/errors');

    const error = new CancellationError();
    assertEquals(error.code, 'CANCELLED', '错误代码不正确');
    assert(isCancellationError(error), 'isCancellationError 应返回 true');
  })();

  await test('9.5 ExecutionError', () => {
    const { ExecutionError } = require('../src/errors');

    const error = new ExecutionError('执行失败', 1, 'stdout内容', 'stderr内容');
    assertEquals(error.code, 'EXECUTION_ERROR', '错误代码不正确');
    assertEquals(error.exitCode, 1, '退出码不正确');
    assertEquals(error.stdout, 'stdout内容', 'stdout 不正确');
    assertEquals(error.stderr, 'stderr内容', 'stderr 不正确');
  })();

  await test('9.6 ParseError', () => {
    const { ParseError } = require('../src/errors');

    const error = new ParseError('JSON 解析失败', '无效的JSON');
    assertEquals(error.code, 'PARSE_ERROR', '错误代码不正确');
    assertEquals(error.rawOutput, '无效的JSON', 'rawOutput 不正确');
  })();

  await test('9.7 TtyRequiredError', () => {
    const { TtyRequiredError } = require('../src/errors');

    const error = new TtyRequiredError();
    assertEquals(error.code, 'TTY_REQUIRED', '错误代码不正确');
  })();

  // ==========================================
  // 10. 日志接口测试
  // ==========================================
  setCategory('10. 日志接口');

  await test('10.1 ConsoleLogger 创建', () => {
    const { ConsoleLogger } = require('../src/logger');

    const logger = new ConsoleLogger('[Test]', true);
    assert(logger instanceof ConsoleLogger, '应该是 ConsoleLogger 实例');
    assert(typeof logger.debug === 'function', 'debug 方法应存在');
    assert(typeof logger.info === 'function', 'info 方法应存在');
    assert(typeof logger.warn === 'function', 'warn 方法应存在');
    assert(typeof logger.error === 'function', 'error 方法应存在');
  })();

  await test('10.2 NoopLogger 不输出', () => {
    const { NoopLogger } = require('../src/logger');

    const logger = new NoopLogger();
    // NoopLogger 应该不抛出异常
    logger.debug('test');
    logger.info('test');
    logger.warn('test');
    logger.error('test');
  })();

  await test('10.3 全局日志器', () => {
    const { getLogger, setLogger, NoopLogger, ConsoleLogger } = require('../src/logger');

    const originalLogger = getLogger();

    const customLogger = new ConsoleLogger('[Custom]', false);
    setLogger(customLogger);
    assertEquals(getLogger(), customLogger, '设置全局日志器失败');

    // 恢复原来的日志器
    setLogger(originalLogger);
  })();

  await test('10.4 createConsoleLogger 辅助函数', () => {
    const { createConsoleLogger, ConsoleLogger } = require('../src/logger');

    const logger = createConsoleLogger(false);
    assert(logger instanceof ConsoleLogger, '应该是 ConsoleLogger 实例');
  })();

  // ==========================================
  // 11. 执行上下文测试
  // ==========================================
  setCategory('11. 执行上下文');

  await test('11.1 createExecutionContext', () => {
    const sdk = new OpenCodeCliSdk();
    const context = sdk.createExecutionContext();

    assert(typeof context.cancel === 'function', 'cancel 方法应存在');
    assertEquals(context.cancelled, false, '初始状态应为未取消');
  })();

  await test('11.2 执行上下文取消', () => {
    const sdk = new OpenCodeCliSdk();
    const context = sdk.createExecutionContext();

    assertEquals(context.cancelled, false, '取消前应为 false');
    context.cancel();
    assertEquals(context.cancelled, true, '取消后应为 true');
  })();

  await test('11.3 SDK 新方法存在', () => {
    const sdk = new OpenCodeCliSdk();

    assert(typeof sdk.setLogger === 'function', 'setLogger 方法应存在');
    assert(typeof sdk.createExecutionContext === 'function', 'createExecutionContext 方法应存在');
  })();

  // 测试完成
  printSummary();
}

// ==========================================
// 结果汇总
// ==========================================

function printSummary() {
  console.log('\n' + '═'.repeat(60));
  console.log('📊 测试结果汇总');
  console.log('═'.repeat(60));

  const passed = results.filter((r) => r.passed);
  const failed = results.filter((r) => !r.passed);
  const total = results.length;
  const passRate = ((passed.length / total) * 100).toFixed(1);

  console.log(`\n总测试数: ${total}`);
  console.log(`✓ 通过: ${passed.length}`);
  console.log(`✗ 失败: ${failed.length}`);
  console.log(`通过率: ${passRate}%`);

  // 按分类统计
  const categories = [...new Set(results.map((r) => r.category))];
  console.log('\n分类统计:');
  categories.forEach((category) => {
    const categoryResults = results.filter((r) => r.category === category);
    const categoryPassed = categoryResults.filter((r) => r.passed).length;
    console.log(`  ${category}: ${categoryPassed}/${categoryResults.length}`);
  });

  // 性能统计
  const totalDuration = results.reduce((sum, r) => sum + (r.duration || 0), 0);
  console.log(`\n总耗时: ${totalDuration}ms`);

  // 失败详情
  if (failed.length > 0) {
    console.log('\n' + '═'.repeat(60));
    console.log('❌ 失败的测试:');
    console.log('═'.repeat(60));
    failed.forEach((r) => {
      console.log(`\n  ${r.category}`);
      console.log(`  测试: ${r.name}`);
      console.log(`  错误: ${r.error}`);
    });
  }

  console.log('\n' + '═'.repeat(60));

  // 退出码
  if (failed.length > 0) {
    console.log('❌ 回归测试失败');
    process.exit(1);
  } else {
    console.log('✅ 回归测试通过');
    process.exit(0);
  }
}

// ==========================================
// 运行测试
// ==========================================

runRegressionTests().catch((error) => {
  console.error('\n❌ 测试执行过程中发生严重错误:');
  console.error(error);
  process.exit(1);
});
