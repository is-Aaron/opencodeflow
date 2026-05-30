/**
 * 工作空间初始化工具（Fresh 模式）
 *
 * 用于发布共享时，从 executor 镜像 WORKDIR 初始化新路径。
 * 不依赖源 workspace，形成闭合的派生资产。
 */

import { DEFAULT_CONTAINER_ID, DEFAULT_WORKSPACE_ID } from '@workspace/shared/workflow';

import { reinitializeWorkspace } from '../workflow/index.js';

import type { Workflow } from '@workspace/shared/workflow';

type ContainerWorkspacePair = {
  containerId: string;
  workspaceId: string;
};

function getPairsFromWorkflow(workflow: Workflow): ContainerWorkspacePair[] {
  const pairs: ContainerWorkspacePair[] = [];
  const containers = workflow?.executionContainers;
  if (containers && containers.length > 0) {
    for (const c of containers) {
      const effectiveContainerId = c.id || DEFAULT_CONTAINER_ID;
      for (const ws of c.workspaces || []) {
        pairs.push({
          containerId: effectiveContainerId,
          workspaceId: ws.id || DEFAULT_WORKSPACE_ID,
        });
      }
    }
  } else {
    pairs.push({
      containerId: DEFAULT_CONTAINER_ID,
      workspaceId: DEFAULT_WORKSPACE_ID,
    });
  }
  return pairs;
}

/**
 * 从 executor 镜像初始化工作流的所有 workspace 路径（Fresh 模式）
 *
 * @param newWorkflowId 新工作流 ID
 * @param workflow 工作流定义（用于解析 containers/workspaces）
 * @param imageRef 可选，Docker 镜像引用；未传时使用系统默认
 */
export async function initializeWorkspaceFromImageForWorkflow(
  newWorkflowId: string,
  workflow: Workflow,
  imageRef?: string
): Promise<void> {
  const pairs = getPairsFromWorkflow(workflow);
  for (const { containerId, workspaceId } of pairs) {
    await reinitializeWorkspace(newWorkflowId, containerId, workspaceId, imageRef);
  }
}
