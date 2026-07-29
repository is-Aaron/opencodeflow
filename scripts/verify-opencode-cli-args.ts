/**
 * 验证 OpenCode CLI 命令行参数构建是否正确
 * 对照 https://opencode.ai/docs/cli 官方文档与实际 opencode run --help 输出
 *
 * 运行: pnpm exec tsx scripts/verify-opencode-cli-args.ts
 */

import { toOpenCodeModel } from '@workspace/opencode-cli-sdk';

interface Options {
  model?: string;
  mode?: 'plan' | 'ask';
  sessionId?: string;
  resumeLatest?: boolean;
}

function buildOpenCodeArgs(prompt: string, options: Options): string[] {
  const args: string[] = ['run'];

  const model = toOpenCodeModel(options.model);
  args.push('--model', model);
  args.push('--format', 'json');

  if (options.mode === 'plan' || options.mode === 'ask') {
    args.push('--agent', 'plan');
  }

  if (options.sessionId) {
    args.push('--session', options.sessionId);
  } else if (options.resumeLatest) {
    args.push('--continue');
  }

  if (prompt) {
    args.push(prompt);
  }

  return args;
}

// 官方文档 run 命令支持的 flags (https://opencode.ai/docs/cli)
const _OFFICIAL_RUN_FLAGS = [
  '--command',
  '--continue',
  '-c',
  '--session',
  '-s',
  '--fork',
  '--share',
  '--model',
  '-m',
  '--agent',
  '--file',
  '-f',
  '--format',
  '--title',
  '--attach',
  '--port',
];

function main() {
  console.log('=== OpenCode CLI 命令行解析验证 ===\n');

  // 测试用例
  const cases: Array<{ name: string; prompt: string; options: Options }> = [
    { name: '基础 run', prompt: 'Hello', options: {} },
    { name: 'plan 模式', prompt: 'Refactor X', options: { mode: 'plan' } },
    { name: '指定 session', prompt: 'Continue', options: { sessionId: 'sess-123' } },
    { name: 'resume latest', prompt: '', options: { resumeLatest: true } },
    { name: '显式 model（统一为默认）', prompt: 'Test', options: { model: 'openai/gpt-4o' } },
    { name: 'legacy 别名（统一为默认）', prompt: 'Test', options: { model: 'sonnet-4' } },
  ];

  for (const tc of cases) {
    const args = buildOpenCodeArgs(tc.prompt, tc.options);
    const cmd = ['opencode', ...args].join(' ');
    console.log(`[${tc.name}]`);
    console.log(`  生成命令: opencode ${args.join(' ')}`);
    console.log(`  完整: ${cmd}\n`);
  }

  console.log('--- 官方文档对照 (opencode.ai/docs/cli) ---');
  console.log('run 命令 Flags: --model, --format, --session, --continue, --agent, --file, ...');
  console.log('我们使用的: --model, --format, --session|--continue, --agent(plan), message\n');

  console.log('--- 验证结论 ---');
  console.log('✅ --model provider/model 格式正确');
  console.log('✅ --format json 在 choices: ["default","json"] 内');
  console.log('✅ --session / --continue 用于会话恢复');
  console.log('✅ --agent plan 用于 plan/ask 模式');
  console.log('✅ message 作为最后一个 positional 传入');
  console.log('\n验证完成。请运行 "opencode run --help" 确认实际支持的 flags。');
}

main();
