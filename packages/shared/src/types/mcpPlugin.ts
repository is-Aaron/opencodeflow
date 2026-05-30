/**
 * MCP 插件类型定义
 *
 * 插件配置统一使用 OpenCode MCP 格式，合并后写入 .opencode/opencode.json 的 mcp 字段。
 */

/**
 * MCP 服务器配置（OpenCode MCP 格式）
 *
 * - local: type: 'local', command: string[], environment?, enabled?
 * - remote: type: 'remote', url, headers?, enabled?
 * 支持 ${VAR} 占位符，由节点配置变量替换。
 */
export interface McpServerConfig {
  type: 'local' | 'remote';
  command?: string | string[];
  args?: string[];
  environment?: Record<string, string>;
  url?: string;
  headers?: Record<string, string>;
  enabled?: boolean;
}

/** 插件 serverConfig：单服务为扁平 McpServerConfig，多服务用 mcp 包装 */
export type McpPluginServerConfig = McpServerConfig | { mcp: Record<string, McpServerConfig> };

/** 必填变量声明，用于占位符 ${name} 的解析与校验 */
export interface McpRequiredVariable {
  name: string;
  label?: string;
  secret?: boolean;
}

/** MCP 插件（插件目录中的一项） */
export interface McpPlugin {
  /** 插件 ID，用于引用和文件名 */
  id: string;
  /** 显示名称 */
  name: string;
  /** 描述 */
  description?: string;
  /** MCP 服务器配置，OpenCode MCP 格式，支持 ${VAR} 占位符 */
  serverConfig: McpPluginServerConfig;
  /** 必填变量（可选， legacy）：若未声明则从 serverConfig 解析 ${VAR} */
  requiredVariables?: McpRequiredVariable[];
  /** 标签（可选） */
  tags?: string[];
  /** 是否为内置插件（平台内部标识） */
  isBuiltIn?: boolean;
  /** 创建时间 */
  createdAt?: string;
  /** 更新时间 */
  updatedAt?: string;
}
