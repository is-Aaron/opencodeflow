#!/usr/bin/env node
/**
 * 验证 OpenCode CLI 在 --session 下的行为
 * 目的：复现 streaming + --session 时无 stdout 的问题，确认是版本/配置还是预期行为
 *
 * 运行方式：cd /workspace && node scripts/verify-opencode-session-stream.js
 * 或从 backend：npx tsx scripts/verify-opencode-session-stream.js
 */
import Docker from 'dockerode';
import { readFileSync } from 'fs';
import { join } from 'path';

// 从 .env 读取 MINIMAX_API_KEY
function loadMinimaxKey() {
  const envPath = join(process.cwd(), '.env');
  try {
    const content = readFileSync(envPath, 'utf8');
    const m = content.match(/^MINIMAX_API_KEY=(.+)$/m);
    return m ? m[1].trim() : process.env.MINIMAX_API_KEY;
  } catch {
    return process.env.MINIMAX_API_KEY;
  }
}

const apiKey = loadMinimaxKey();
if (!apiKey) {
  console.error('MINIMAX_API_KEY not found in .env or env');
  process.exit(1);
}

const PATH_ENV = (process.env.PATH || '').includes('/root/.opencode/bin')
  ? process.env.PATH
  : `/root/.opencode/bin:${process.env.PATH || ''}`;

const docker = new Docker();

async function runOpenCode(container, cwd, args, label) {
  const cmd = ['opencode', 'run', '--model', 'minimax/MiniMax-M2.7', '--format', 'json', ...args];
  console.log(`\n=== ${label} ===`);
  console.log('Cmd:', cmd.join(' '));

  const exec = await container.exec({
    Cmd: cmd,
    AttachStdout: true,
    AttachStderr: true,
    WorkingDir: cwd,
    Env: [`MINIMAX_API_KEY=${apiKey}`, `PATH=${PATH_ENV}`],
  });

  const stream = await exec.start({ hijack: true, stdin: false });
  const { PassThrough } = await import('stream');
  const outStream = new PassThrough();
  const errStream = new PassThrough();
  container.modem.demuxStream(stream, outStream, errStream);

  let stdout = '';
  let stderr = '';
  outStream.on('data', (c) => (stdout += c.toString()));
  errStream.on('data', (c) => (stderr += c.toString()));

  await new Promise((resolve, reject) => {
    stream.on('end', resolve);
    stream.on('error', reject);
  });

  const inspect = await exec.inspect();
  const exitCode = inspect.ExitCode ?? 0;
  console.log('ExitCode:', exitCode);
  console.log('stdout length:', stdout.length);
  console.log('stderr length:', stderr.length);
  if (stderr) console.log('stderr (first 500):', stderr.slice(0, 500));
  if (stdout) {
    const preview = stdout.length > 300 ? stdout.slice(0, 300) + '...' : stdout;
    console.log('stdout preview:', preview);
    const m = stdout.match(/"sessionID"\s*:\s*"([^"]+)"/);
    if (m) console.log('sessionID extracted:', m[1]);
    return m?.[1];
  }
  return undefined;
}

async function main() {
  // 使用 robot 容器，cwd 与 Raccoon 一致（workflow workspace）
  const containerName = 'opencodeflow-executor-0eda21a2fe18-mcp';
  const cwd = '/workspaces/workdir';

  let container;
  try {
    container = docker.getContainer(containerName);
  } catch (e) {
    console.error('Container not found:', containerName);
    console.log(
      'Available:',
      (await docker.listContainers())
        .filter((c) => c.Names.some((n) => n.includes('opencodeflow')))
        .map((c) => c.Names)
    );
    process.exit(1);
  }

  // Test 1: 无 --session
  const sessionId = await runOpenCode(container, cwd, ['echo step1'], 'Test 1: NO --session');
  if (!sessionId) {
    console.log('\n[!] Test 1 produced no sessionID - cannot continue. Check cwd or model.');
    return;
  }

  // Test 2: --session 用假的 ID（模拟前端传 sandboxId）
  await runOpenCode(
    container,
    cwd,
    ['--session', 'robot-sandbox-fake123', 'echo step2'],
    'Test 2: --session fake (robot-sandbox-fake123)'
  );

  // Test 3: --session 用真实 sessionID
  await runOpenCode(
    container,
    cwd,
    ['--session', sessionId, 'echo step3'],
    'Test 3: --session real (from Test 1)'
  );
}

main().catch(console.error);
