/**
 * 执行器镜像 - 类型定义
 */

export interface ExecutorImage {
  id: string;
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

/** 镜像本地状态：present=已存在 absent=未拉取 unknown=Docker 不可用或检测失败 */
export type ImageStatus = 'present' | 'absent' | 'unknown';

export interface ExecutorImageWithStatus extends ExecutorImage {
  imageStatus?: ImageStatus;
  imageStatusError?: string;
}
