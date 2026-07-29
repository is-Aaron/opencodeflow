/**
 * 会话管理示例
 */

import { OpenCodeCliSdk } from '../src';

async function sessionDemo() {
  const apiKey = process.env.MINIMAX_API_KEY;
  if (!apiKey) {
    console.error('请设置 MINIMAX_API_KEY 环境变量');
    process.exit(1);
  }

  const sdk = new OpenCodeCliSdk(apiKey, true);

  console.log('=== 列出所有会话 ===');
  const sessions = await sdk.listSessions();
  console.log('历史会话:');
  sessions.forEach((session, index) => {
    console.log(`${index + 1}. ${session}`);
  });

  if (sessions.length > 0) {
    console.log('\n=== 恢复最新会话 ===');
    const resumeResult = await sdk.resumeSession(undefined, '总结一下我们之前的讨论');
    console.log('会话恢复结果:', resumeResult.stdout);

    // 如果需要恢复特定会话
    // const sessionId = sessions[0].split(' ')[0]; // 提取会话 ID
    // const specificResult = await sdk.resumeSession(
    //   sessionId,
    //   '继续之前的重构工作'
    // );
  } else {
    console.log('\n没有历史会话');

    console.log('\n=== 创建新会话 ===');
    const newSessionResult = await sdk.executeStream('帮我分析 src/app.ts 的性能问题', () => {});
    console.log('新会话结果:', newSessionResult.stdout);
  }
}

sessionDemo().catch(console.error);
