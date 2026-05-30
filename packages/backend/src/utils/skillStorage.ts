/**
 * Skill 文件存储服务
 *
 * 将 Skill 以文件夹形式存储在 {workflowWorkspacesBase}/skills/ 目录下。
 * Docker 下为 /app/resources/skills，与 Backend、Executor 共享同一挂载，
 * 使 Executor 容器内 OpenCode CLI 可正确解析 @path/SKILL.md 引用。
 *
 * 存储的文件夹结构与标准 OpenCode Skill 完全一致：
 *   skills/{skill-name}/
 *     SKILL.md           - 主指令文件（必需，含 name/description frontmatter）
 *     reference.md       - 可选参考文件
 *     scripts/           - 可选脚本目录
 *
 * 文件夹名 = SKILL.md frontmatter 中的 name 字段（与 OpenCode Skill 标准一致）。
 * name 和 description 通过解析 SKILL.md 的 YAML frontmatter 获取。
 * 时间戳通过文件系统 stat 获取。
 */

import fs from 'fs';
import path from 'path';

import { env } from '../config/env.js';

import logger from './logger.js';

import type { Skill, SkillFile } from '@workspace/shared';

// 存储目录：{workflowWorkspacesBase}/skills（Docker: /app/resources/skills）
export const SKILLS_DIR = path.join(env.workflowWorkspacesBase, 'skills');

// =============================================================================
// 工具函数
// =============================================================================

/**
 * 确保目录存在
 */
async function ensureDir(dirPath: string): Promise<void> {
  try {
    await fs.promises.access(dirPath);
  } catch {
    await fs.promises.mkdir(dirPath, { recursive: true });
    logger.info('SkillStorage', `Created directory: ${dirPath}`);
  }
}

/**
 * 获取 Skill 目录路径（防止路径遍历）
 *
 * name 即文件夹名（OpenCode Skill 标准：小写字母、数字、连字符）。
 * 额外移除不安全字符作为防御层。
 */
function skillDir(name: string): string {
  const safeName = name.replace(/[^a-zA-Z0-9_-]/g, '');
  return path.join(SKILLS_DIR, safeName);
}

/**
 * 去除 YAML 值两端的引号（单引号或双引号）
 */
function stripYamlQuotes(value: string): string {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

/**
 * 解析 SKILL.md YAML frontmatter
 * 提取 name 和 description 字段
 *
 * 支持以下格式：
 *   name: my-skill
 *   name: "my-skill"
 *   name: 'my-skill'
 *   description: A longer description that spans the line
 *
 * 不支持 YAML 块标量（| 或 >）等复杂多行语法。
 */
export function parseFrontmatter(content: string): { name: string; description: string } {
  const match = content.match(/^---\s*\n([\s\S]*?)\n---/);
  if (!match) {
    throw new Error('SKILL.md missing YAML frontmatter (needs --- wrapped metadata)');
  }

  const frontmatter = match[1] ?? '';
  const nameMatch = frontmatter.match(/^name:\s*(.+)$/m);
  const descMatch = frontmatter.match(/^description:\s*(.+)$/m);

  const name = nameMatch?.[1] ? stripYamlQuotes(nameMatch[1]) : '';
  const description = descMatch?.[1] ? stripYamlQuotes(descMatch[1]) : '';

  if (!name) {
    throw new Error('SKILL.md frontmatter missing name field');
  }

  return { name, description };
}

/**
 * 验证 Skill 名称是否符合 OpenCode Skill 标准
 *
 * 规则（来自 OpenCode/Skill 规范）：
 * - 最多 64 个字符
 * - 仅允许小写字母、数字和连字符（-）
 * - 必须以字母或数字开头
 */
function validateSkillName(name: string): void {
  if (name.length > 64) {
    throw new Error('Skill name cannot exceed 64 characters');
  }
  if (!/^[a-z0-9][a-z0-9-]*$/.test(name)) {
    throw new Error(
      'Skill name may only contain lowercase letters, numbers, hyphens (-), and must start with letter or number'
    );
  }
}

/**
 * 检查 resolved 路径是否在 root 目录下（防止路径遍历/符号链接攻击）
 */
function isPathInsideRoot(filePath: string, root: string): boolean {
  const resolvedRoot = path.resolve(root);
  const resolvedPath = path.resolve(filePath);
  return resolvedPath === resolvedRoot || resolvedPath.startsWith(resolvedRoot + path.sep);
}

/**
 * 安全化相对路径：移除路径遍历、多重前导斜杠、空路径
 */
function sanitizePath(relativePath: string): string {
  return relativePath.replace(/\.\./g, '').replace(/^\/+/, '').replace(/\/+/g, '/');
}

/**
 * 递归获取目录中所有文件（排除符号链接）
 */
async function listFiles(dir: string, base = ''): Promise<SkillFile[]> {
  const entries = await fs.promises.readdir(dir, { withFileTypes: true });
  const files: SkillFile[] = [];

  for (const entry of entries) {
    const relativePath = base ? `${base}/${entry.name}` : entry.name;

    // 跳过符号链接（防止遍历到目录外）
    if (entry.isSymbolicLink()) continue;

    if (entry.isDirectory()) {
      const subFiles = await listFiles(path.join(dir, entry.name), relativePath);
      files.push(...subFiles);
    } else {
      const stat = await fs.promises.stat(path.join(dir, entry.name));
      files.push({ path: relativePath, size: stat.size });
    }
  }

  return files;
}

/**
 * 从文件系统 stat 中获取时间戳
 * birthtime 在某些 Linux 文件系统上不可用，回退到 ctime
 */
function getTimestamps(stat: fs.Stats): { publishedAt: string; updatedAt: string } {
  const birthtime = stat.birthtime.getTime() > 0 ? stat.birthtime : stat.ctime;
  return {
    publishedAt: birthtime.toISOString(),
    updatedAt: stat.mtime.toISOString(),
  };
}

/**
 * 从 Skill 目录中读取完整的 Skill 对象
 *
 * - id = 文件夹名 = skill name（与 OpenCode Skill 标准一致）
 * - name / description 从 SKILL.md frontmatter 读取
 * - 时间戳从文件系统 stat 读取
 */
async function readSkillFromDir(folderName: string, dir: string): Promise<Skill> {
  const skillMdPath = path.join(dir, 'SKILL.md');
  const skillMdContent = await fs.promises.readFile(skillMdPath, 'utf-8');
  const { name, description } = parseFrontmatter(skillMdContent);

  const files = await listFiles(dir);
  const stat = await fs.promises.stat(dir);
  const { publishedAt, updatedAt } = getTimestamps(stat);

  return { id: folderName, name, description, files, publishedAt, updatedAt };
}

// =============================================================================
// CRUD 操作
// =============================================================================

/**
 * 获取所有 Skill 列表（按更新时间降序）
 */
export async function findAll(): Promise<Skill[]> {
  await ensureDir(SKILLS_DIR);

  const entries = await fs.promises.readdir(SKILLS_DIR, { withFileTypes: true });
  const results: Skill[] = [];

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;

    try {
      const dir = path.join(SKILLS_DIR, entry.name);
      const skill = await readSkillFromDir(entry.name, dir);
      results.push(skill);
    } catch (err) {
      logger.warn('SkillStorage', `Skipping invalid skill directory: ${entry.name}`, {
        error: String(err),
      });
    }
  }

  results.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  return results;
}

/**
 * 检查 Skill 是否存在（轻量级，不读取文件内容）
 */
export async function exists(name: string): Promise<boolean> {
  const dir = skillDir(name);
  try {
    await fs.promises.access(dir);
    return true;
  } catch {
    return false;
  }
}

/**
 * 根据名称查找 Skill
 */
export async function findById(name: string): Promise<Skill | null> {
  await ensureDir(SKILLS_DIR);

  const dir = skillDir(name);
  try {
    await fs.promises.access(dir);
  } catch {
    return null;
  }

  try {
    return await readSkillFromDir(name, dir);
  } catch {
    return null;
  }
}

/**
 * 创建新的 Skill
 *
 * 文件夹名直接使用 SKILL.md frontmatter 中的 name 字段，
 * 与 OpenCode Skill 标准 Skill 目录结构完全一致。
 *
 * @param skillFiles 文件列表（path + content），必须包含 SKILL.md
 * @returns 创建后的 Skill 对象
 */
export async function create(skillFiles: Array<{ path: string; content: string }>): Promise<Skill> {
  // 找到 SKILL.md（可能在根目录或子目录中）
  const skillMd = skillFiles.find((f) => f.path === 'SKILL.md' || f.path.endsWith('/SKILL.md'));

  if (!skillMd) {
    throw new Error('Uploaded files must include SKILL.md');
  }

  // 解析 frontmatter，验证名称格式
  const { name } = parseFrontmatter(skillMd.content);
  validateSkillName(name);

  // 使用 skill name 作为文件夹名（与 OpenCode Skill 标准一致）
  const dir = skillDir(name);

  // 检查是否已存在同名 Skill
  try {
    await fs.promises.access(dir);
    throw new Error(
      `Skill "${name}" already exists. Use a different name or delete the existing one.`
    );
  } catch (err) {
    // 如果是"已存在"的错误，直接抛出
    if (err instanceof Error && err.message.includes('already exists')) throw err;
    // 否则是 access 失败（目录不存在），可以继续创建
  }

  await ensureDir(dir);

  // 写入所有文件（与标准 Skill 文件夹结构一致，无额外文件）
  for (const file of skillFiles) {
    const safePath = sanitizePath(file.path);
    if (!safePath) continue;

    const filePath = path.resolve(dir, safePath);
    // 确保写入路径在 skill 目录内（防止路径遍历）
    if (!isPathInsideRoot(filePath, dir)) {
      logger.warn('SkillStorage', `Path traversal attempt blocked: ${file.path}`);
      continue;
    }

    await ensureDir(path.dirname(filePath));
    await fs.promises.writeFile(filePath, file.content, 'utf-8');
  }

  logger.info('SkillStorage', `Created skill: ${name}`);

  // 从刚写入的目录中读取完整的 skill 对象
  return readSkillFromDir(name, dir);
}

/**
 * 读取 Skill 中特定文件的内容
 */
export async function readFile(name: string, filePath: string): Promise<string | null> {
  const safePath = sanitizePath(filePath);
  if (!safePath) return null;

  const dir = skillDir(name);
  const fullPath = path.resolve(dir, safePath);

  // 确保读取路径在 skill 目录内（防止路径遍历）
  if (!isPathInsideRoot(fullPath, dir)) {
    logger.warn('SkillStorage', `Path traversal attempt blocked in readFile: ${filePath}`);
    return null;
  }

  try {
    return await fs.promises.readFile(fullPath, 'utf-8');
  } catch {
    return null;
  }
}

/**
 * 删除 Skill（整个目录）
 * @returns true 如果删除成功，false 如果不存在
 */
export async function remove(name: string): Promise<boolean> {
  const dir = skillDir(name);

  try {
    await fs.promises.access(dir);
    await fs.promises.rm(dir, { recursive: true, force: true });
    logger.info('SkillStorage', `Removed skill: ${name}`);
    return true;
  } catch {
    return false;
  }
}
