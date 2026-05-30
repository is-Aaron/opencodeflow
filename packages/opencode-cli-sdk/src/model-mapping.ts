import { DEFAULT_MODEL } from '@workspace/shared';

/**
 * 将请求中的模型名规范为当前唯一支持的 OpenCode 模型（minimax/MiniMax-M2.7）。
 * 忽略历史别名与其它 provider。
 */
export function toOpenCodeModel(_model?: string): string {
  return DEFAULT_MODEL;
}
