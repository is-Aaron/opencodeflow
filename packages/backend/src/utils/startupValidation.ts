/**
 * 启动时配置校验（非阻塞，仅日志提示，便于排查问题）
 */

import fs from 'fs';
import path from 'path';

import { env } from '../config/env.js';

import logger from './logger.js';
import { SKILLS_DIR } from './skillStorage.js';

/**
 * 校验 skills 目录是否存在且至少包含一个有效 Skill
 * 若缺失或为空，记录 warning 便于排查配置问题（不阻塞启动）
 */
export function validateSkillsAtStartup(): void {
  try {
    if (!fs.existsSync(SKILLS_DIR)) {
      logger.warn(
        'Startup',
        'skills directory does not exist; list_skills and skills.paths will have no skills',
        { path: SKILLS_DIR }
      );
      return;
    }
    const entries = fs.readdirSync(SKILLS_DIR, { withFileTypes: true });
    let validCount = 0;
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const skillMdPath = path.join(SKILLS_DIR, entry.name, 'SKILL.md');
      try {
        if (fs.existsSync(skillMdPath)) validCount++;
      } catch {
        /* skip */
      }
    }
    if (validCount === 0) {
      logger.warn(
        'Startup',
        'skills directory is empty or has no valid skills (SKILL.md); list_skills and skills.paths will return no skills',
        { path: SKILLS_DIR }
      );
    } else {
      logger.info('Startup', 'skills validated', {
        path: SKILLS_DIR,
        skillCount: validCount,
      });
    }
  } catch (err) {
    logger.warn('Startup', 'Could not validate skills (non-fatal)', {
      path: SKILLS_DIR,
      error: (err as Error).message,
    });
  }
}

/**
 * 启动时输出 skills.paths 与 Robot 镜像配置，便于运维确认
 */
export function logSkillsConfigAtStartup(): void {
  const paths = env.opencodeSkillsPaths;
  const hasPaths = paths.length > 0;
  const source =
    process.env.OPENCODE_SKILLS_PATHS !== undefined && process.env.OPENCODE_SKILLS_PATHS !== ''
      ? 'OPENCODE_SKILLS_PATHS'
      : 'default';
  logger.info('Startup', 'skills.paths resolved', {
    paths: hasPaths ? paths : '(empty, skills.paths will be omitted)',
    source,
  });
  logger.info('Startup', 'Robot image (Raccoon)', {
    image: env.robotImage,
    note: 'Must support OpenCode skills.paths for skills discovery',
  });
}
