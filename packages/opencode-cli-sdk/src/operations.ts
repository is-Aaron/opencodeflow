/**
 * Operations
 * 高级操作封装，提供常用的代码操作功能
 */

import {
  createCodeReviewPrompt,
  createImageAnalysisPrompt,
  createRefactorPrompt,
} from './prompt-builder';

import type { CliExecutor } from './cli-executor';
import type {
  OpenCodeAgentOptions,
  OpenCodeCliResult,
  RefactorOptions,
  ImageAnalysisOptions,
  BatchProcessOptions,
  BatchProcessResult,
} from './types';

/**
 * 操作类，提供高级功能封装
 */
export class Operations {
  constructor(private executor: CliExecutor) {}

  /**
   * 分析代码文件
   */
  async analyzeCode(
    filePath: string,
    options: OpenCodeAgentOptions = {}
  ): Promise<OpenCodeCliResult> {
    const prompt = `分析此代码文件，提供代码质量评估、潜在问题和改进建议：${filePath}`;
    return this.executor.executeStream(prompt, () => {}, { ...options, force: false });
  }

  /**
   * 代码审查
   */
  async reviewCode(
    files: string[],
    focusAreas?: string[],
    options: OpenCodeAgentOptions = {}
  ): Promise<OpenCodeCliResult> {
    const prompt = createCodeReviewPrompt(files, focusAreas);
    return this.executor.executeStream(prompt, () => {}, { ...options, force: false });
  }

  /**
   * 重构代码
   */
  async refactorCode(
    files: string[],
    refactorOptions: RefactorOptions = {}
  ): Promise<OpenCodeCliResult> {
    const { refactorType = 'modernize', targetVersion, ...cliOptions } = refactorOptions;

    let refactorInstruction: string;
    switch (refactorType) {
      case 'modernize':
        refactorInstruction = '现代化语法改造';
        break;
      case 'optimize':
        refactorInstruction = '性能优化';
        break;
      case 'simplify':
        refactorInstruction = '简化代码结构';
        break;
      case 'extract':
        refactorInstruction = '提取重复代码';
        break;
      default:
        refactorInstruction = refactorType;
    }

    const prompt = createRefactorPrompt(files, refactorInstruction, targetVersion);
    return this.executor.executeStream(prompt, () => {}, {
      ...cliOptions,
      force: cliOptions.force ?? true,
    });
  }

  /**
   * 添加注释
   */
  async addComments(
    files: string[],
    commentStyle: 'jsdoc' | 'inline' | 'detailed' = 'jsdoc',
    options: OpenCodeAgentOptions = {}
  ): Promise<OpenCodeCliResult> {
    const styleMap = {
      jsdoc: 'JSDoc 格式注释',
      inline: '内联注释',
      detailed: '详细的解释性注释',
    };

    const prompt = `为以下文件添加${styleMap[commentStyle]}：${files.join(' ')}`;
    return this.executor.executeStream(prompt, () => {}, {
      ...options,
      force: options.force ?? true,
    });
  }

  /**
   * 格式化代码
   */
  async formatCode(
    files: string[],
    style: string = 'prettier',
    options: OpenCodeAgentOptions = {}
  ): Promise<OpenCodeCliResult> {
    const prompt = `使用 ${style} 格式化以下代码文件：${files.join(' ')}`;
    return this.executor.executeStream(prompt, () => {}, {
      ...options,
      force: options.force ?? true,
    });
  }

  /**
   * 修复代码问题
   */
  async fixIssues(
    files: string[],
    issueType: 'lint' | 'type' | 'security' | 'all' = 'all',
    options: OpenCodeAgentOptions = {}
  ): Promise<OpenCodeCliResult> {
    const issueMap = {
      lint: 'linter 警告和错误',
      type: '类型错误',
      security: '安全漏洞',
      all: '所有问题',
    };

    const prompt = `修复以下文件中的${issueMap[issueType]}：${files.join(' ')}`;
    return this.executor.executeStream(prompt, () => {}, {
      ...options,
      force: options.force ?? true,
    });
  }

  /**
   * 生成测试
   */
  async generateTests(
    files: string[],
    testFramework: string = 'jest',
    options: OpenCodeAgentOptions = {}
  ): Promise<OpenCodeCliResult> {
    const prompt = `为以下文件生成 ${testFramework} 单元测试：${files.join(' ')}`;
    return this.executor.executeStream(prompt, () => {}, {
      ...options,
      force: options.force ?? true,
    });
  }

  /**
   * 分析图像
   */
  async analyzeImage(
    imagePaths: string[],
    analysisOptions: ImageAnalysisOptions = {}
  ): Promise<OpenCodeCliResult> {
    const { analysisType = 'describe', customInstruction, ...cliOptions } = analysisOptions;

    let prompt: string;
    if (analysisType === 'custom' && customInstruction) {
      prompt = `${customInstruction}：${imagePaths.join(' ')}`;
    } else if (analysisType === 'custom') {
      // 如果是 custom 但没有提供 customInstruction，使用默认的 describe
      prompt = createImageAnalysisPrompt(imagePaths, 'describe');
    } else {
      prompt = createImageAnalysisPrompt(imagePaths, analysisType);
    }

    return this.executor.executeStream(prompt, () => {}, { ...cliOptions, force: false });
  }

  /**
   * 比较图像
   */
  async compareImages(
    imagePath1: string,
    imagePath2: string,
    options: OpenCodeAgentOptions = {}
  ): Promise<OpenCodeCliResult> {
    const prompt = createImageAnalysisPrompt([imagePath1, imagePath2], 'compare');
    return this.executor.executeStream(prompt, () => {}, { ...options, force: false });
  }

  /**
   * 从图像提取文本
   */
  async extractTextFromImage(
    imagePath: string,
    options: OpenCodeAgentOptions = {}
  ): Promise<OpenCodeCliResult> {
    const prompt = createImageAnalysisPrompt([imagePath], 'extract-text');
    return this.executor.executeStream(prompt, () => {}, { ...options, force: false });
  }

  /**
   * 批量处理文件
   */
  async batchProcess(
    files: string[],
    prompt: string,
    batchOptions: BatchProcessOptions = {}
  ): Promise<BatchProcessResult[]> {
    const {
      concurrency = 1,
      delayBetweenTasks = 1000,
      continueOnError = true,
      onProgress,
      ...cliOptions
    } = batchOptions;

    const results: BatchProcessResult[] = [];
    let completed = 0;

    // 串行处理
    if (concurrency === 1) {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const startTime = new Date();

        try {
          const filePrompt = `${prompt} ${file}`;
          const result = await this.executor.executeStream(filePrompt, () => {}, cliOptions);
          const endTime = new Date();

          const batchResult: BatchProcessResult = {
            file,
            result,
            index: i,
            startTime,
            endTime,
          };

          results.push(batchResult);
          completed++;

          if (onProgress) {
            onProgress(completed, files.length, batchResult);
          }

          // 添加延迟（最后一个文件除外）
          if (i < files.length - 1 && delayBetweenTasks > 0) {
            await new Promise((resolve) => setTimeout(resolve, delayBetweenTasks));
          }
        } catch (error) {
          const errorMessage = error instanceof Error ? error.message : String(error);
          const endTime = new Date();
          const errorResult: BatchProcessResult = {
            file,
            result: {
              success: false,
              stdout: '',
              stderr: errorMessage,
              exitCode: 1,
              error: errorMessage,
            },
            index: i,
            startTime,
            endTime,
          };

          results.push(errorResult);
          completed++;

          if (onProgress) {
            onProgress(completed, files.length, errorResult);
          }

          if (!continueOnError) {
            break;
          }
        }
      }
    } else {
      // 并发处理
      const chunks: string[][] = [];
      for (let i = 0; i < files.length; i += concurrency) {
        chunks.push(files.slice(i, i + concurrency));
      }

      let baseIndex = 0;
      for (const chunk of chunks) {
        const chunkStartIndex = baseIndex;
        const promises = chunk.map(async (file, chunkOffset) => {
          const currentIndex = chunkStartIndex + chunkOffset;
          const startTime = new Date();

          try {
            const filePrompt = `${prompt} ${file}`;
            const result = await this.executor.executeStream(filePrompt, () => {}, cliOptions);
            const endTime = new Date();

            return {
              file,
              result,
              index: currentIndex,
              startTime,
              endTime,
            } as BatchProcessResult;
          } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            const endTime = new Date();
            return {
              file,
              result: {
                success: false,
                stdout: '',
                stderr: errorMessage,
                exitCode: 1,
                error: errorMessage,
              },
              index: currentIndex,
              startTime,
              endTime,
            } as BatchProcessResult;
          }
        });

        const chunkResults = await Promise.all(promises);
        results.push(...chunkResults);
        baseIndex += chunk.length;

        // 按索引顺序报告进度
        if (onProgress) {
          chunkResults
            .sort((a, b) => a.index - b.index)
            .forEach((result, idx) => {
              // 使用正确的已完成数：之前批次的总数 + 当前批次中到此结果为止的数量
              const completedSoFar = baseIndex - chunk.length + idx + 1;
              onProgress(completedSoFar, files.length, result);
            });
        }

        // 在批次之间添加延迟
        if (chunks.indexOf(chunk) < chunks.length - 1 && delayBetweenTasks > 0) {
          await new Promise((resolve) => setTimeout(resolve, delayBetweenTasks));
        }
      }
    }

    return results;
  }

  /**
   * 生成文档
   */
  async generateDocumentation(
    files: string[],
    docFormat: 'markdown' | 'html' | 'api' = 'markdown',
    options: OpenCodeAgentOptions = {}
  ): Promise<OpenCodeCliResult> {
    const formatMap = {
      markdown: 'Markdown 格式',
      html: 'HTML 格式',
      api: 'API 文档格式',
    };

    const prompt = `为以下代码生成${formatMap[docFormat]}的文档：${files.join(' ')}`;
    return this.executor.executeStream(prompt, () => {}, {
      ...options,
      force: options.force ?? true,
    });
  }

  /**
   * 代码迁移
   */
  async migrateCode(
    files: string[],
    fromVersion: string,
    toVersion: string,
    options: OpenCodeAgentOptions = {}
  ): Promise<OpenCodeCliResult> {
    const prompt = `将以下代码从 ${fromVersion} 迁移到 ${toVersion}：${files.join(' ')}`;
    return this.executor.executeStream(prompt, () => {}, {
      ...options,
      force: options.force ?? true,
    });
  }

  /**
   * 性能分析
   */
  async analyzePerformance(
    files: string[],
    options: OpenCodeAgentOptions = {}
  ): Promise<OpenCodeCliResult> {
    const prompt = `分析以下代码的性能问题并提供优化建议：${files.join(' ')}`;
    return this.executor.executeStream(prompt, () => {}, { ...options, force: false });
  }

  /**
   * 安全审计
   */
  async securityAudit(
    files: string[],
    options: OpenCodeAgentOptions = {}
  ): Promise<OpenCodeCliResult> {
    const prompt = createCodeReviewPrompt(files, [
      '安全漏洞',
      '数据验证',
      '权限检查',
      '敏感信息泄露',
    ]);
    return this.executor.executeStream(prompt, () => {}, { ...options, force: false });
  }
}
