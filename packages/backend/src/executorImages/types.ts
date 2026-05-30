/**
 * 执行器镜像 - 类型定义
 */

export interface ExecutorImage {
  /** 唯一 ID（创建时自动生成），用于 API、引用 */
  id: string;
  /** 展示名称（用户可编辑） */
  name: string;
  imageRef: string;
  description: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ExecutorImageCreate {
  name: string;
  imageRef: string;
  description?: string | null;
}

export interface ExecutorImageUpdate {
  name?: string;
  imageRef?: string;
  description?: string | null;
}
