/**
 * NodeResultPanel 工具模块统一导出
 *
 * - opencodeOutputParser: OpenCode CLI 流式输出解析
 * - opencodeToolCallParser: OpenCode CLI tool_call 解析（命令、执行结果等）
 * - formatTime: 时间/时长格式化
 */

export { formatDuration, formatTime } from './formatTime';

export {
  looksLikeOpenCodeOutput,
  parseOpenCodeOutput,
  type ParsedOpenCodeOutput,
  type ParsedMessage,
  type ToolCallDetails,
} from './opencodeOutputParser';

export {
  extractToolCallDetails,
  extractToolUsePartDetails,
  findToolCallKey,
  getToolName,
} from './opencodeToolCallParser';
