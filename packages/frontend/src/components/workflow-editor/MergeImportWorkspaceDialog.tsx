/**
 * 合并导入时 workspace 模式选择（Copy / Fresh）
 */

import type { Workflow } from '../../types/workflow';

export interface MergeImportWorkspaceDialogProps {
  workflow: Workflow;
  onChooseCopy: () => void;
  onChooseFresh: () => void;
  onCancel: () => void;
}

export function MergeImportWorkspaceDialog({
  workflow,
  onChooseCopy,
  onChooseFresh,
  onCancel,
}: MergeImportWorkspaceDialogProps) {
  return (
    <div
      className="workflow-click-confirm-overlay"
      onClick={onCancel}
      role="dialog"
      aria-modal="true"
      aria-labelledby="merge-workspace-dialog-title"
    >
      <div className="workflow-click-confirm-dialog" onClick={(e) => e.stopPropagation()}>
        <div id="merge-workspace-dialog-title" className="workflow-click-confirm-title">
          Merge &quot;{workflow.name || 'Workflow'}&quot; from file
        </div>
        <div className="workflow-click-confirm-desc">
          How should the merged workspace content be handled? Copy requires the source workflow to
          exist on disk.
        </div>
        <div className="workflow-click-confirm-actions">
          <button className="workflow-click-confirm-btn primary" onClick={onChooseCopy}>
            Copy workspace contents
          </button>
          <button className="workflow-click-confirm-btn merge" onClick={onChooseFresh}>
            Fresh from executor image
          </button>
          <button className="workflow-click-confirm-btn cancel" onClick={onCancel}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
