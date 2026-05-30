/**
 * 工作流派生时，重新生成所有附属于工作流的 ID，形成闭合的派生资产系统。
 *
 * 适用范围：发布、合并时（任意工作流→共享）
 *
 * 重新生成范围：
 * - workflow.id
 * - 所有 node.id
 * - 所有 edge.id、edge.source、edge.target
 * - 所有 executionContainer.id
 * - 所有 workspace.id
 * - 节点 config 中的 executionContainerId、workspaceId 引用
 * - workingDirectory 路径中的旧 workflowId、containerId、workspaceId（replacePaths 为 true 时）
 */

import { generateId } from '../idGenerator.js';

import { isOpenCodeCliNode } from './types.js';

import type {
  Workflow,
  WorkflowNode,
  WorkflowEdge,
  ExecutionContainer,
  ExecutionWorkspace,
} from './types.js';

export interface RegenerateWorkflowIdsOptions {
  /** 是否替换 workingDirectory 中的旧 workflowId、containerId、workspaceId 路径；默认 true。copyWorkspace=false 时应传 false 以沿用源路径 */
  replacePaths?: boolean;
}

/** 将工作流内所有 ID 重新生成，返回完全自洽的副本 */
export function regenerateWorkflowIds(
  workflow: Workflow,
  newWorkflowId: string,
  options?: RegenerateWorkflowIdsOptions
): Workflow {
  const nodeIdMap = new Map<string, string>();
  const containerIdMap = new Map<string, string>();
  const workspaceIdMap = new Map<string, string>(); // key: `${containerId}::${workspaceId}`

  const replacePaths = options?.replacePaths !== false;
  const oldWorkflowId = workflow.id;

  // 1.  regenerate executionContainer 与 workspace ID，构建映射
  let newContainers: ExecutionContainer[] | undefined;
  if (workflow.executionContainers && workflow.executionContainers.length > 0) {
    newContainers = workflow.executionContainers.map((c) => {
      const newContainerId = generateId('container');
      containerIdMap.set(c.id, newContainerId);
      const newWorkspaces: ExecutionWorkspace[] = c.workspaces.map((ws) => {
        const newWorkspaceId = generateId('ws');
        workspaceIdMap.set(`${c.id}::${ws.id}`, newWorkspaceId);
        return { ...ws, id: newWorkspaceId };
      });
      return { ...c, id: newContainerId, workspaces: newWorkspaces };
    });
  }

  // 2.  regenerate node ID，并更新 config 中的 executionContainerId、workspaceId、workingDirectory
  const newNodes: WorkflowNode[] = workflow.nodes.map((n) => {
    const newNodeId = generateId('node');
    nodeIdMap.set(n.id, newNodeId);

    if (isOpenCodeCliNode(n)) {
      const newConfig = { ...n.config };
      const ocid = newConfig.executionContainerId?.trim();
      const owid = newConfig.workspaceId?.trim();
      const lookupCid = ocid || workflow.executionContainers?.[0]?.id || '';

      if (ocid && containerIdMap.has(ocid)) {
        newConfig.executionContainerId = containerIdMap.get(ocid)!;
      } else if (!ocid && lookupCid && containerIdMap.has(lookupCid)) {
        newConfig.executionContainerId = containerIdMap.get(lookupCid)!;
      } else if (ocid && !containerIdMap.has(ocid)) {
        newConfig.executionContainerId = undefined;
        newConfig.workspaceId = undefined;
      }

      if (owid && lookupCid) {
        const nwid = workspaceIdMap.get(`${lookupCid}::${owid}`);
        if (nwid) newConfig.workspaceId = nwid;
        else newConfig.workspaceId = undefined;
      }

      if (
        replacePaths &&
        typeof newConfig.workingDirectory === 'string' &&
        newConfig.workingDirectory.trim()
      ) {
        let wd = newConfig.workingDirectory.trim();
        if (oldWorkflowId && wd.includes(oldWorkflowId)) {
          wd = wd.replace(
            new RegExp(`resources/workflows/${escapeRegex(oldWorkflowId)}`, 'g'),
            `resources/workflows/${newWorkflowId}`
          );
        }
        // 替换 containers/{oldContainerId}/workspaces/{oldWorkspaceId} 为对应的新 ID
        for (const [key, newWid] of workspaceIdMap) {
          const parts = key.split('::');
          const oldCid = parts[0];
          const oldWid = parts[1];
          if (!oldCid || !oldWid) continue;
          const newCid = containerIdMap.get(oldCid);
          if (!newCid) continue;
          const seg = `/containers/${escapeRegex(oldCid)}/workspaces/${escapeRegex(oldWid)}`;
          const repl = `/containers/${newCid}/workspaces/${newWid}`;
          wd = wd.replace(new RegExp(seg, 'g'), repl);
        }
        // 替换剩余的旧 containerId（路径中仅有 containers 段等边界情况）
        for (const [oldCid, newCid] of containerIdMap) {
          if (oldCid === newCid) continue;
          wd = wd.replace(
            new RegExp(`/containers/${escapeRegex(oldCid)}(?=/|$)`, 'g'),
            `/containers/${newCid}`
          );
        }
        newConfig.workingDirectory = wd;
      }
      return { ...n, id: newNodeId, config: newConfig } as WorkflowNode;
    }

    return { ...n, id: newNodeId } as WorkflowNode;
  });

  // 3.  regenerate edge ID，并更新 source、target（仅保留两端均有效映射的边）
  const newNodeIdSet = new Set(nodeIdMap.values());
  const newEdges: WorkflowEdge[] = workflow.edges
    .map((e) => {
      const newSource = nodeIdMap.get(e.source) ?? e.source;
      const newTarget = nodeIdMap.get(e.target) ?? e.target;
      return { ...e, source: newSource, target: newTarget };
    })
    .filter((e) => newNodeIdSet.has(e.source) && newNodeIdSet.has(e.target))
    .map((e) => ({ ...e, id: generateId('edge') }));

  return {
    ...workflow,
    id: newWorkflowId,
    nodes: newNodes,
    edges: newEdges,
    executionContainers: newContainers,
  };
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * 合并时，对并入的工作流重新生成所有附属资产 ID，返回可追加到当前画布的结果。
 * 用于 Merge import、侧栏合并工作流等场景。
 *
 * @param incomingWorkflow 要并入的工作流
 * @param currentWorkflowId 当前画布的工作流 ID（用于 workingDirectory 路径替换）
 */
export function regenerateIdsForMerge(
  incomingWorkflow: Workflow,
  currentWorkflowId: string
): { nodes: WorkflowNode[]; edges: WorkflowEdge[]; executionContainers: ExecutionContainer[] } {
  const regenerated = regenerateWorkflowIds(incomingWorkflow, currentWorkflowId, {
    replacePaths: true,
  });
  return {
    nodes: regenerated.nodes,
    edges: regenerated.edges,
    executionContainers: regenerated.executionContainers ?? [],
  };
}
