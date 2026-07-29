/**
 * 基础使用示例
 */

import { OpenCodeCliSdk } from '../src';

async function main() {
  // 从环境变量获取 API Key
  const apiKey = process.env.MINIMAX_API_KEY;
  if (!apiKey) {
    console.error('请设置 MINIMAX_API_KEY 环境变量');
    process.exit(1);
  }

  // 创建 SDK 实例
  const sdk = new OpenCodeCliSdk(apiKey, true); // 启用详细日志

  console.log('=== 示例 1: 简单的代码分析 ===');
  const analyzeResult = await sdk.executeStream(
    '分析这个文件并提供改进建议 src/index.ts',
    () => {}
  );
  console.log('分析结果:', analyzeResult.stdout);

  console.log('\n=== 示例 2: 使用提示词构建器 ===');
  const prompt = sdk
    .createPromptBuilder()
    .setInstruction('审查代码的安全性和性能')
    .addFile('src/api.ts', 'API 路由')
    .addFile('src/auth.ts', '认证模块')
    .addConstraint('重点关注 SQL 注入和 XSS 风险')
    .addConstraint('检查是否有性能瓶颈')
    .build();

  const reviewResult = await sdk.executeStream(prompt, () => {});
  console.log('审查结果:', reviewResult.stdout);

  console.log('\n=== 示例 3: 使用高级操作 ===');
  const refactorResult = await sdk.ops.refactorCode(['src/legacy-code.js'], {
    refactorType: 'modernize',
    targetVersion: 'ES2020',
    force: true,
  });
  console.log('重构结果:', refactorResult.success ? '成功' : '失败');

  console.log('\n=== 示例 4: 流式输出 ===');
  await sdk.executeStream(
    '为 src/utils.ts 添加详细注释',
    async (event) => {
      switch (event.type) {
        case 'start':
          console.log('开始处理...');
          break;
        case 'chunk':
          process.stdout.write('.');
          break;
        case 'end':
          console.log('\n处理完成!');
          break;
        case 'error':
          console.error('\n错误:', event.data);
          break;
      }
    },
    { force: true }
  );
}

main().catch(console.error);
