/**
 * 执行器镜像管理模块
 *
 * 独立于工作流编排，提供镜像的登记、编辑、删除、列表查看。
 * 工作流在执行时可引用此处登记的镜像。
 */

export { default as executorImagesRouter } from './router.js';
export { resolveExecutorImageRef } from './resolveImageRef.js';
export type { ExecutorImage, ExecutorImageCreate, ExecutorImageUpdate } from './types.js';
