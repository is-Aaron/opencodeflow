/**
 * 工作流描述列表模块 — 类型定义
 */

export interface WorkflowDescriptionItem {
  id: string;
  name: string;
  /** 与 workflows 表及 payload 中 workflow.description 同步的冗余字段 */
  description: string | null;
  publishedAt: string;
  updatedAt: string;
}
