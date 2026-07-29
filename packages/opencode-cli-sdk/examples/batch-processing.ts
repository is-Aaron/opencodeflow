/**
 * 批量处理示例
 */

import { OpenCodeCliSdk } from '../src';

async function batchAddComments() {
  const apiKey = process.env.MINIMAX_API_KEY;
  if (!apiKey) {
    console.error('请设置 MINIMAX_API_KEY 环境变量');
    process.exit(1);
  }

  const sdk = new OpenCodeCliSdk(apiKey, true);

  const files = ['src/file1.ts', 'src/file2.ts', 'src/file3.ts', 'src/file4.ts', 'src/file5.ts'];

  console.log(`开始批量处理 ${files.length} 个文件...\n`);

  const results = await sdk.ops.batchProcess(files, '为此文件添加完整的 JSDoc 注释', {
    concurrency: 2, // 并发处理 2 个文件
    delayBetweenTasks: 1000, // 任务间延迟 1 秒
    force: true,
    continueOnError: true,
    onProgress: (completed, total, current) => {
      const percentage = ((completed / total) * 100).toFixed(1);
      console.log(`[${percentage}%] ${completed}/${total} - ${current.file}`);

      if (current.result.success) {
        console.log(`  ✓ 成功 (${current.result.duration}ms)`);
        if (current.result.modifiedFiles) {
          console.log(`  修改的文件: ${current.result.modifiedFiles.join(', ')}`);
        }
      } else {
        console.log(`  ✗ 失败: ${current.result.error}`);
      }
    },
  });

  // 统计结果
  const successful = results.filter((r) => r.result.success);
  const failed = results.filter((r) => !r.result.success);
  const totalTime = results.reduce((sum, r) => sum + (r.result.duration || 0), 0);

  console.log('\n=== 处理完成 ===');
  console.log(`成功: ${successful.length}`);
  console.log(`失败: ${failed.length}`);
  console.log(`总耗时: ${(totalTime / 1000).toFixed(2)}s`);

  if (failed.length > 0) {
    console.log('\n失败的文件:');
    failed.forEach((f) => {
      console.log(`  - ${f.file}: ${f.result.error}`);
    });
  }
}

batchAddComments().catch(console.error);
