/**
 * Prompt Builder
 * 提示词构建工具，用于组装复杂的提示词
 *
 * 支持两种独立的引用类型，各自拥有专属前缀提示词：
 * - 文件引用（FileReference）— 引用源代码文件
 * - Skill 引用（SkillReference）— 引用 OpenCode Agent Skill 指导文件
 */

import type { FileReference, SkillReference, CustomField, PromptBuilderConfig } from './types';

/**
 * 提示词构建器类
 */
export class PromptBuilder {
  private instruction: string = '';
  private files: FileReference[] = [];
  private skills: SkillReference[] = [];
  private customFields: CustomField[] = [];
  private context: string = '';
  private expectedOutput: string = '';
  private constraints: string[] = [];

  constructor(config?: PromptBuilderConfig) {
    if (config) {
      this.instruction = config.instruction;
      this.files = config.files || [];
      this.skills = config.skills || [];
      this.customFields = config.customFields || [];
      this.context = config.context || '';
      this.expectedOutput = config.expectedOutput || '';
      this.constraints = config.constraints || [];
    }
  }

  /**
   * 设置主要指令
   */
  setInstruction(instruction: string): this {
    this.instruction = instruction;
    return this;
  }

  // ---------------------------------------------------------------------------
  // 文件引用接口
  // ---------------------------------------------------------------------------

  /**
   * 添加文件引用
   */
  addFile(path: string, description?: string, isMedia?: boolean): this {
    this.files.push({ path, description, isMedia });
    return this;
  }

  /**
   * 批量添加文件引用
   */
  addFiles(files: FileReference[]): this {
    this.files.push(...files);
    return this;
  }

  // ---------------------------------------------------------------------------
  // Skill 引用接口（与文件引用完全独立）
  // ---------------------------------------------------------------------------

  /**
   * 添加 Skill 引用
   * @param path - Skill 文件夹路径（Docker: /app/resources/skills/{id}）
   * @param description - 可选描述，说明此 Skill 的用途
   */
  addSkill(path: string, description?: string): this {
    this.skills.push({ path, description });
    return this;
  }

  /**
   * 批量添加 Skill 引用
   */
  addSkills(skills: SkillReference[]): this {
    this.skills.push(...skills);
    return this;
  }

  // ---------------------------------------------------------------------------
  // 自定义字段接口
  // ---------------------------------------------------------------------------

  /**
   * 添加自定义字段对
   * @param key - 字段名称
   * @param value - 字段值
   */
  addCustomField(key: string, value: string): this {
    this.customFields.push({ key, value });
    return this;
  }

  /**
   * 批量添加自定义字段对
   */
  addCustomFields(fields: CustomField[]): this {
    this.customFields.push(...fields);
    return this;
  }

  // ---------------------------------------------------------------------------
  // 上下文与约束
  // ---------------------------------------------------------------------------

  /**
   * 设置上下文
   */
  setContext(context: string): this {
    this.context = context;
    return this;
  }

  /**
   * 设置期望的输出格式
   */
  setExpectedOutput(expectedOutput: string): this {
    this.expectedOutput = expectedOutput;
    return this;
  }

  /**
   * 添加约束条件
   */
  addConstraint(constraint: string): this {
    this.constraints.push(constraint);
    return this;
  }

  /**
   * 批量添加约束条件
   */
  addConstraints(constraints: string[]): this {
    this.constraints.push(...constraints);
    return this;
  }

  // ---------------------------------------------------------------------------
  // 构建与工具方法
  // ---------------------------------------------------------------------------

  /**
   * 清空所有配置
   */
  clear(): this {
    this.instruction = '';
    this.files = [];
    this.skills = [];
    this.customFields = [];
    this.context = '';
    this.expectedOutput = '';
    this.constraints = [];
    return this;
  }

  /**
   * 构建最终的提示词
   *
   * 输出结构（各段落仅在有内容时出现）：
   *   {instruction}
   *   附加信息:               ← 自定义字段
   *   - {key}: {value}
   *   上下文：{context}
   *   引用的文件:             ← 文件引用前缀
   *   @{path} - {description}
   *   请阅读以下 Skill ...    ← Skill 引用前缀
   *   @{path}/SKILL.md - {description}
   *   要求：...
   *   期望输出格式：...
   */
  build(): string {
    const parts: string[] = [];

    // 1. 主指令
    if (this.instruction) {
      parts.push(this.instruction);
    }

    // 2. 自定义字段 — 紧跟主指令，作为补充信息
    if (this.customFields.length > 0) {
      parts.push('\n\nAdditional info:');
      for (const field of this.customFields) {
        parts.push(`\n- ${field.key}: ${field.value}`);
      }
    }

    // 3. 上下文
    if (this.context) {
      parts.push(`\n\nContext: ${this.context}`);
    }

    // 4. 文件引用 — 独立段落 + 专属前缀
    if (this.files.length > 0) {
      parts.push('\n\nReferenced files:');
      for (const file of this.files) {
        let line = `\n@${file.path}`;
        if (file.description) line += ` - ${file.description}`;
        parts.push(line);
      }
    }

    // 5. Skill 引用 — 独立段落 + 专属前缀（与文件引用完全分离）
    if (this.skills.length > 0) {
      parts.push(
        '\n\nPlease read the following Skill guidance files and follow their instructions if applicable:'
      );
      for (const skill of this.skills) {
        let line = `\n@${skill.path}/SKILL.md`;
        if (skill.description) line += ` - ${skill.description}`;
        parts.push(line);
      }
    }

    // 6. 约束条件
    if (this.constraints.length > 0) {
      parts.push('\n\nRequirements:');
      this.constraints.forEach((constraint, index) => {
        parts.push(`\n${index + 1}. ${constraint}`);
      });
    }

    // 7. 期望输出
    if (this.expectedOutput) {
      parts.push(`\n\nExpected output format: ${this.expectedOutput}`);
    }

    return parts.join('');
  }

  /**
   * 获取文件路径列表（用于某些场景下需要单独传递文件路径）
   */
  getFilePaths(): string[] {
    return this.files.map((f) => f.path);
  }

  /**
   * 获取媒体文件列表
   */
  getMediaFiles(): FileReference[] {
    return this.files.filter((f) => f.isMedia);
  }

  /**
   * 获取 Skill 路径列表
   */
  getSkillPaths(): string[] {
    return this.skills.map((s) => s.path);
  }

  /**
   * 获取 Skill 引用列表
   */
  getSkills(): SkillReference[] {
    return [...this.skills];
  }

  /**
   * 克隆当前构建器
   */
  /**
   * 获取自定义字段列表
   */
  getCustomFields(): CustomField[] {
    return [...this.customFields];
  }

  /**
   * 克隆当前构建器
   */
  clone(): PromptBuilder {
    return new PromptBuilder({
      instruction: this.instruction,
      files: [...this.files],
      skills: [...this.skills],
      customFields: [...this.customFields],
      context: this.context,
      expectedOutput: this.expectedOutput,
      constraints: [...this.constraints],
    });
  }
}

/**
 * 快速创建提示词的辅助函数
 */
export function createPrompt(instruction: string, files?: string[]): string {
  const builder = new PromptBuilder();
  builder.setInstruction(instruction);

  if (files && files.length > 0) {
    files.forEach((file) => builder.addFile(file));
  }

  return builder.build();
}

/**
 * 为代码审查创建提示词
 */
export function createCodeReviewPrompt(files: string[], focusAreas?: string[]): string {
  const builder = new PromptBuilder().setInstruction(
    'Review the following code files and identify potential issues, security vulnerabilities, and improvement suggestions'
  );

  files.forEach((file) => builder.addFile(file));

  if (focusAreas && focusAreas.length > 0) {
    builder.setContext(`Focus areas: ${focusAreas.join(', ')}`);
  }

  builder.addConstraints([
    'Provide specific code locations',
    'Indicate severity of issues',
    'Give actionable fix suggestions',
  ]);

  return builder.build();
}

/**
 * 为图像分析创建提示词
 */
export function createImageAnalysisPrompt(
  imagePaths: string[],
  analysisType: 'describe' | 'compare' | 'extract-text' = 'describe'
): string {
  const builder = new PromptBuilder();

  switch (analysisType) {
    case 'describe':
      builder.setInstruction('Analyze this image and describe its content in detail');
      break;
    case 'compare':
      builder.setInstruction('Compare these images and identify differences between them');
      break;
    case 'extract-text':
      builder.setInstruction('Extract all text content from the image');
      break;
  }

  imagePaths.forEach((path) => builder.addFile(path, undefined, true));

  return builder.build();
}

/**
 * 为重构创建提示词
 */
export function createRefactorPrompt(
  files: string[],
  refactorType: string,
  targetVersion?: string
): string {
  const builder = new PromptBuilder();

  let instruction = `Refactor the following code: ${refactorType}`;
  if (targetVersion) {
    instruction += `, target version: ${targetVersion}`;
  }

  builder.setInstruction(instruction);
  files.forEach((file) => builder.addFile(file));

  builder.addConstraints([
    'Preserve code functionality',
    'Add necessary comments',
    'Follow best practices',
  ]);

  return builder.build();
}
