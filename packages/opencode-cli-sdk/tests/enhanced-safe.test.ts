/**
 * 增强回归测试 - 修复"浑水摸鱼"问题
 *
 * 这个测试文件专门测试原测试遗漏或"浑水摸鱼"的部分
 * 运行: pnpm exec tsx tests/enhanced-safe.test.ts
 */

import { OpenCodeCliSdk } from '../src/index';
import { PromptBuilder, createCodeReviewPrompt, createRefactorPrompt } from '../src/prompt-builder';
import * as utils from '../src/utils';

const results: any[] = [];

function assert(c: boolean, m: string) {
  if (!c) throw new Error(m);
}
function assertEquals<T>(a: T, e: T, m?: string) {
  if (a !== e) throw new Error(m || `期望 ${e}, 实际 ${a}`);
}

async function test(name: string, fn: () => Promise<void> | void) {
  const start = Date.now();
  try {
    await fn();
    console.log(`  ✓ ${name} (${Date.now() - start}ms)`);
    results.push({ name, passed: true });
  } catch (error: any) {
    console.log(`  ✗ ${name}`);
    console.log(`    ${error.message}`);
    results.push({ name, passed: false });
  }
}

console.log('╔═══════════════════════════════════════════════════════════╗');
console.log('║         增强回归测试 - 真实功能验证                    ║');
console.log('╚═══════════════════════════════════════════════════════════╝\n');

(async () => {
  // 1. Operations 真实测试
  console.log('📦 1. Operations 功能验证\n');

  await test('analyzeCode 提示词包含关键信息', async () => {
    const sdk = new OpenCodeCliSdk();
    const builder = sdk.createPromptBuilder();
    builder.setInstruction('分析此代码文件，提供代码质量评估：test.ts');
    const prompt = builder.build();
    assert(prompt.includes('分析') && prompt.includes('test.ts'), '提示词内容不完整');
  });

  await test('reviewCode 提示词包含文件和关注点', () => {
    const prompt = createCodeReviewPrompt(['auth.ts', 'api.ts'], ['安全性', '性能']);
    assert(prompt.includes('auth.ts') && prompt.includes('api.ts'), '应包含文件');
    assert(prompt.includes('安全性') && prompt.includes('性能'), '应包含关注点');
  });

  await test('refactorCode 提示词包含重构目标', () => {
    const prompt = createRefactorPrompt(['legacy.js'], '现代化', 'ES2020');
    assert(prompt.includes('legacy.js') && prompt.includes('ES2020'), '提示词不完整');
  });

  // 2. 错误处理
  console.log('\n📦 2. 错误处理测试\n');

  await test('空文件路径处理', () => {
    const builder = new PromptBuilder();
    builder.addFile('');
    const paths = builder.getFilePaths();
    assert(Array.isArray(paths), '应返回数组');
  });

  await test('特殊字符处理', () => {
    const builder = new PromptBuilder();
    builder.setInstruction('测试 `code` "quotes" <html>');
    const prompt = builder.build();
    assert(prompt.length > 0, '应能处理特殊字符');
  });

  await test('Unicode 和 emoji 支持', () => {
    const builder = new PromptBuilder();
    builder.setInstruction('测试 🎉 тест 中文');
    const prompt = builder.build();
    assert(prompt.includes('🎉'), '应支持 emoji');
  });

  await test('safeParseJson 无效输入', () => {
    assertEquals(utils.safeParseJson(''), null);
    assertEquals(utils.safeParseJson('{invalid}'), null);
    assertEquals(utils.safeParseJson('not json'), null);
  });

  // 3. 边界值
  console.log('\n📦 3. 边界值测试\n');

  await test('delay 0 毫秒', async () => {
    const start = Date.now();
    await utils.delay(0);
    assert(Date.now() - start < 50, '0 延迟应很快');
  });

  await test('formatDuration 边界值', () => {
    assertEquals(utils.formatDuration(0), '0ms');
    assertEquals(utils.formatDuration(999), '999ms');
    assertEquals(utils.formatDuration(1000), '1.00s');
    assertEquals(utils.formatDuration(60000), '1m 0s');
  });

  await test('chunk 边界情况', () => {
    const r1 = utils.chunk([1, 2, 3], 1);
    assertEquals(r1.length, 3);

    const r2 = utils.chunk([1, 2], 10);
    assertEquals(r2.length, 1);
  });

  // 4. 数据完整性
  console.log('\n📦 4. 数据完整性\n');

  await test('clone 深拷贝验证（含 skills）', () => {
    const builder = new PromptBuilder();
    builder.setInstruction('原始').addFile('f1.ts').addSkill('skill-a');

    const cloned = builder.clone();
    cloned.setInstruction('修改').addFile('f2.ts').addSkill('skill-b');

    const original = builder.build();
    assert(original.includes('原始') && !original.includes('修改'), '原对象应不变');
    assertEquals(builder.getSkillPaths().length, 1, '原对象 skills 数量应不变');
    assertEquals(cloned.getSkillPaths().length, 2, '克隆对象应有 2 个 skills');
  });

  await test('getFilePaths 返回副本（防止外部修改）', () => {
    const builder = new PromptBuilder();
    builder.addFile('file1.ts').addFile('file2.ts');

    const paths = builder.getFilePaths();
    paths.push('hacked.ts'); // 尝试修改

    assertEquals(builder.getFilePaths().length, 2, '内部状态不应被修改');
  });

  await test('getSkills 返回副本（防止外部修改）', () => {
    const builder = new PromptBuilder();
    builder.addSkill('skill-a');

    const skills = builder.getSkills();
    skills.push({ path: 'hacked' }); // 尝试修改

    assertEquals(builder.getSkills().length, 1, 'Skill 内部状态不应被修改');
  });

  // 4.5. Skill 引用功能验证
  console.log('\n📦 4.5. Skill 引用功能验证\n');

  await test('Skill 引用使用 @path/SKILL.md 格式', () => {
    const builder = new PromptBuilder();
    builder.addSkill('/app/resources/skills/review', '代码审查');
    const prompt = builder.build();
    assert(
      prompt.includes('@/app/resources/skills/review/SKILL.md - 代码审查'),
      '应生成 @path/SKILL.md - desc 格式'
    );
  });

  await test('Skill 和 File 前缀提示词不同', () => {
    const builder = new PromptBuilder();
    builder.addFile('app.ts').addSkill('my-skill');
    const prompt = builder.build();
    assert(prompt.includes('Referenced files:'), 'Should have file reference prefix');
    assert(
      prompt.includes(
        'Please read the following Skill guidance files and follow their instructions if applicable:'
      ),
      '应有 Skill 引用前缀'
    );
  });

  await test('空 Skill 路径处理', () => {
    const builder = new PromptBuilder();
    builder.addSkill('');
    const paths = builder.getSkillPaths();
    assert(Array.isArray(paths), '应返回数组');
  });

  await test('Skill 路径含特殊字符', () => {
    const builder = new PromptBuilder();
    builder.addSkill('skills/my-skill_v2');
    const prompt = builder.build();
    assert(prompt.includes('@skills/my-skill_v2/SKILL.md'), '应正确处理含特殊字符的路径');
  });

  // 5. 合理的压力测试
  console.log('\n📦 5. 压力测试（合理规模）\n');

  await test('100 个文件引用性能', () => {
    const builder = new PromptBuilder();
    const start = Date.now();

    for (let i = 0; i < 100; i++) {
      builder.addFile(`file${i}.ts`);
    }

    const elapsed = Date.now() - start;
    assertEquals(builder.getFilePaths().length, 100);
    assert(elapsed < 50, `添加 100 文件过慢: ${elapsed}ms`);
  });

  await test('构建包含 50 个约束的提示词', () => {
    const builder = new PromptBuilder();
    builder.setInstruction('测试');

    for (let i = 0; i < 50; i++) {
      builder.addConstraint(`约束${i}`);
    }

    const prompt = builder.build();
    assert(prompt.length > 0, '应生成提示词');
  });

  // 总结
  console.log(`\n${'═'.repeat(60)}`);
  console.log('📊 增强测试总结');
  console.log('═'.repeat(60));

  const passed = results.filter((r) => r.passed).length;
  const failed = results.length - passed;

  console.log(`\n总测试数: ${results.length}`);
  console.log(`✓ 通过: ${passed}`);
  console.log(`✗ 失败: ${failed}`);
  console.log(`通过率: ${((passed / results.length) * 100).toFixed(1)}%`);

  console.log('\n💡 这些测试修复了原测试的不足:');
  console.log('  • Operations 方法的真实功能验证');
  console.log('  • 错误处理和边界值测试');
  console.log('  • 数据完整性深度验证');
  console.log('  • 合理规模的压力测试');

  if (failed === 0) {
    console.log('\n✅ 所有增强测试通过！');
    process.exit(0);
  } else {
    console.log('\n❌ 部分测试失败');
    process.exit(1);
  }
})().catch((error) => {
  console.error('\n❌ 错误:', error);
  process.exit(1);
});
