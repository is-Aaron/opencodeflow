/**
 * 工作流工具模块
 *
 * 本模块提供：
 * - 导入导出（WorkflowImportExportService）
 * - ID 生成工具
 */

import { generateId } from '@workspace/shared';
import { WorkflowSchema, WorkflowNodeSchema } from '@workspace/shared/workflow';

import type { Workflow, WorkflowNode } from '../types/workflow';

/**
 * 工作流导入导出服务
 */
class WorkflowImportExportService {
  constructor(private readonly idGenerator?: (prefix: string) => string) {}

  exportWorkflow(workflow: Workflow): Blob {
    const exportData = {
      version: '1.0',
      type: 'opencode-workflow',
      workflow,
      exportedAt: new Date().toISOString(),
    };
    return new Blob([JSON.stringify(exportData, null, 2)], {
      type: 'application/json',
    });
  }

  exportNode(node: WorkflowNode): Blob {
    const exportData = {
      version: '1.0',
      type: 'opencode-cli-node',
      node,
      exportedAt: new Date().toISOString(),
    };
    return new Blob([JSON.stringify(exportData, null, 2)], {
      type: 'application/json',
    });
  }

  async importWorkflow(file: File): Promise<Workflow> {
    let data: Record<string, unknown>;
    try {
      const text = await file.text();
      data = JSON.parse(text) as Record<string, unknown>;
    } catch {
      throw new Error('Invalid file format. Please upload a valid JSON file');
    }

    if (data.type !== 'opencode-workflow') {
      throw new Error('Not a valid workflow file');
    }

    if (data.version && data.version !== '1.0') {
      const majorVersion = String(data.version).split('.')[0];
      if (majorVersion !== '1') {
        throw new Error(`Unsupported workflow file version ${String(data.version)} (supports 1.x)`);
      }
    }

    const workflowData = data.workflow as Record<string, unknown>;
    if (!workflowData || typeof workflowData !== 'object') {
      throw new Error('Workflow file missing workflow field');
    }

    const dataToValidate = {
      ...workflowData,
      createdAt: workflowData.createdAt || new Date().toISOString(),
      updatedAt: workflowData.updatedAt || new Date().toISOString(),
    };

    const result = WorkflowSchema.safeParse(dataToValidate);
    if (!result.success) {
      const issues = result.error.issues
        .slice(0, 3)
        .map((i) => `${String(i.path.join('.'))}: ${i.message}`)
        .join('; ');
      throw new Error(`Invalid workflow file structure: ${issues}`);
    }

    const originalName = (workflowData.name as string) || 'Imported workflow';
    const importSuffix = ' (imported)';
    const workflowName = originalName.endsWith(importSuffix)
      ? originalName
      : `${originalName}${importSuffix}`;

    const id = this.idGenerator?.('workflow') ?? generateId('workflow');
    return {
      ...result.data,
      id,
      name: workflowName,
    } as Workflow;
  }

  async importNode(file: File): Promise<WorkflowNode> {
    let data: Record<string, unknown>;
    try {
      const text = await file.text();
      data = JSON.parse(text) as Record<string, unknown>;
    } catch {
      throw new Error('Invalid file format. Please upload a valid JSON file');
    }

    if (data.type !== 'opencode-cli-node') {
      throw new Error('Not a valid node config file');
    }

    if (data.version && data.version !== '1.0') {
      const majorVersion = String(data.version).split('.')[0];
      if (majorVersion !== '1') {
        throw new Error(`Unsupported node file version ${String(data.version)} (supports 1.x)`);
      }
    }

    const nodeData = data.node;
    if (!nodeData || typeof nodeData !== 'object') {
      throw new Error('Node config file missing node field');
    }

    const result = WorkflowNodeSchema.safeParse(nodeData);
    if (!result.success) {
      const issues = result.error.issues
        .slice(0, 3)
        .map((i) => `${String(i.path.join('.'))}: ${i.message}`)
        .join('; ');
      throw new Error(`Invalid node config file structure: ${issues}`);
    }

    return result.data as WorkflowNode;
  }
}

/**
 * 工作流管理器
 */
export class WorkflowManager {
  private importExport: WorkflowImportExportService;

  constructor() {
    this.importExport = new WorkflowImportExportService((prefix) => this.generateId(prefix));
  }

  exportWorkflow(workflow: Workflow): Blob {
    return this.importExport.exportWorkflow(workflow);
  }

  exportNode(node: WorkflowNode): Blob {
    return this.importExport.exportNode(node);
  }

  async importWorkflow(file: File): Promise<Workflow> {
    return this.importExport.importWorkflow(file);
  }

  async importNode(file: File): Promise<WorkflowNode> {
    return this.importExport.importNode(file);
  }

  generateId(prefix: string = 'node'): string {
    return generateId(prefix);
  }

  getOrGenerateWorkflowId(id?: string | null): string {
    return id ?? this.generateId('workflow');
  }
}

export const workflowManager = new WorkflowManager();
export default WorkflowManager;
