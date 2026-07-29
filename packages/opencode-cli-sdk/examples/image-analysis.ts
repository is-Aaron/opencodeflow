/**
 * 图像分析示例
 */

import { OpenCodeCliSdk } from '../src';

async function analyzeDesignImplementation() {
  const apiKey = process.env.MINIMAX_API_KEY;
  if (!apiKey) {
    console.error('请设置 MINIMAX_API_KEY 环境变量');
    process.exit(1);
  }

  const sdk = new OpenCodeCliSdk(apiKey, true);

  console.log('=== 示例 1: 分析单个图像 ===');
  const imageResult = await sdk.ops.analyzeImage(['designs/homepage.png'], {
    analysisType: 'describe',
  });
  console.log('图像描述:', imageResult.stdout);

  console.log('\n=== 示例 2: 比较两个图像 ===');
  const compareResult = await sdk.ops.compareImages('designs/before.png', 'designs/after.png');
  console.log('差异分析:', compareResult.stdout);

  console.log('\n=== 示例 3: 从图像提取文本 ===');
  const textResult = await sdk.ops.extractTextFromImage('screenshots/error-message.png');
  console.log('提取的文本:', textResult.stdout);

  console.log('\n=== 示例 4: 验证 UI 实现与设计稿的一致性 ===');
  const validationPrompt = sdk
    .createPromptBuilder()
    .setInstruction('对比设计稿和代码实现，检查以下方面的一致性')
    .addFile('designs/homepage.png', '设计稿', true)
    .addFile('src/components/Homepage.tsx', '组件代码')
    .addFile('src/styles/homepage.css', '样式代码')
    .addConstraint('检查布局和间距')
    .addConstraint('检查颜色和字体')
    .addConstraint('检查响应式设计')
    .addConstraint('列出所有不一致的地方')
    .build();

  const validationResult = await sdk.executeStream(validationPrompt, () => {});
  console.log('一致性检查结果:', validationResult.stdout);

  console.log('\n=== 示例 5: 自定义图像分析 ===');
  const customResult = await sdk.ops.analyzeImage(['designs/dashboard.png'], {
    analysisType: 'custom',
    customInstruction:
      '分析这个仪表板设计，提供以下信息：1. 使用的主要颜色和配色方案 2. 布局结构 3. 关键UI组件 4. 可访问性建议',
  });
  console.log('自定义分析结果:', customResult.stdout);
}

analyzeDesignImplementation().catch(console.error);
