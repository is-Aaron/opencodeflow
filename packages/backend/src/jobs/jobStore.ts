/**
 * 异步任务状态存储
 *
 * 内存存储，供 POST /api/workflows/:id/jobs 使用。
 * 任务完成后保留结果一段时间供轮询，超时后清理。
 */

import type { ExecutionResult } from '@workspace/shared/workflow';

export type JobStatus = 'queued' | 'running' | 'completed' | 'failed';

export interface WorkflowJob {
  jobId: string;
  workflowId: string;
  status: JobStatus;
  workflowName?: string;
  createdAt: string;
  completedAt?: string;
  result?: ExecutionResult;
  error?: string;
}

const jobs = new Map<string, WorkflowJob>();

/** 完成态任务保留时长（毫秒），默认 1 小时 */
const COMPLETED_JOB_TTL_MS = 60 * 60 * 1000;

/** 未完成态（queued/running）最大存活时长（毫秒），用于清理进程崩溃遗留的僵尸任务，默认 2 小时 */
const INCOMPLETE_JOB_TTL_MS = 2 * 60 * 60 * 1000;

/**
 * 创建任务记录（queued 或 running）
 */
export function createJob(
  jobId: string,
  workflowId: string,
  workflowName?: string,
  status: 'queued' | 'running' = 'queued'
): void {
  jobs.set(jobId, {
    jobId,
    workflowId,
    status,
    workflowName,
    createdAt: new Date().toISOString(),
  });
}

/**
 * 更新任务为 running
 */
export function setJobRunning(jobId: string): void {
  const job = jobs.get(jobId);
  if (job) {
    job.status = 'running';
  }
}

/**
 * 更新任务为已完成
 */
export function setJobCompleted(jobId: string, result: ExecutionResult): void {
  const job = jobs.get(jobId);
  if (job) {
    job.status = 'completed';
    job.completedAt = new Date().toISOString();
    job.result = result;
  }
}

/**
 * 更新任务为失败
 */
export function setJobFailed(jobId: string, error: string): void {
  const job = jobs.get(jobId);
  if (job) {
    job.status = 'failed';
    job.completedAt = new Date().toISOString();
    job.error = error;
  }
}

/**
 * 根据 jobId 查询任务
 */
export function getJob(jobId: string): WorkflowJob | undefined {
  return jobs.get(jobId);
}

/**
 * 移除任务（用于 POST /:id/jobs 在启动执行前抛出时的僵尸清理）
 */
export function removeJob(jobId: string): boolean {
  return jobs.delete(jobId);
}

/**
 * 清理过期任务：
 * - 已完成/失败：超过 COMPLETED_JOB_TTL_MS 移除；无 completedAt 视为脏数据立即移除
 * - 未完成（queued/running）：超过 INCOMPLETE_JOB_TTL_MS 移除（进程崩溃遗留的僵尸任务）
 */
export function cleanupStaleJobs(): number {
  const now = Date.now();
  let removed = 0;
  for (const [id, job] of jobs.entries()) {
    if (job.status === 'completed' || job.status === 'failed') {
      if (job.completedAt) {
        const completed = new Date(job.completedAt).getTime();
        if (!Number.isNaN(completed) && now - completed >= COMPLETED_JOB_TTL_MS) {
          jobs.delete(id);
          removed++;
        }
      } else {
        jobs.delete(id);
        removed++;
      }
    } else {
      const created = new Date(job.createdAt).getTime();
      if (!Number.isNaN(created) && now - created >= INCOMPLETE_JOB_TTL_MS) {
        jobs.delete(id);
        removed++;
      }
    }
  }
  return removed;
}
