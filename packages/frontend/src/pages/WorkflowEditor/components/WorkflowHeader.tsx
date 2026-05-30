/**
 * 工作流编辑器头部组件
 * 显示工作流名称和描述，可点击编辑
 */

import React, { useState, useCallback, useRef, useEffect } from 'react';

import { WORKFLOW_ICONS } from '@workspace/shared';

import { IMEAwareInput, IMEAwareTextarea } from '../../../components/IMEAwareFields';

interface WorkflowHeaderProps {
  workflowName: string;
  onNameChange: (name: string) => void;
  workflowDescription?: string;
  onDescriptionChange?: (description: string) => void;
}

const WorkflowHeader: React.FC<WorkflowHeaderProps> = ({
  workflowName,
  onNameChange,
  workflowDescription = '',
  onDescriptionChange,
}) => {
  const [isEditingName, setIsEditingName] = useState(false);
  const [tempName, setTempName] = useState(workflowName);
  const [isEditingDesc, setIsEditingDesc] = useState(false);
  const [tempDesc, setTempDesc] = useState(workflowDescription);
  const descInputRef = useRef<HTMLTextAreaElement>(null);

  const resizeDescInput = useCallback(() => {
    const el = descInputRef.current;
    if (!el) return;
    const lineHeight = 12 * 1.4;
    const minHeight = lineHeight + 16;
    const maxHeight = lineHeight * 4;
    el.style.overflow = 'hidden';
    el.style.minHeight = '0';
    el.style.height = '0';
    const h = Math.min(Math.max(el.scrollHeight, minHeight), maxHeight);
    el.style.height = `${h}px`;
    el.style.minHeight = '';
    el.style.overflow = '';
  }, []);

  useEffect(() => {
    if (isEditingDesc) {
      requestAnimationFrame(resizeDescInput);
    }
  }, [isEditingDesc, tempDesc, resizeDescInput]);

  const handleStartEditing = useCallback(() => {
    setTempName(workflowName);
    setIsEditingName(true);
  }, [workflowName]);

  const handleSaveName = useCallback(() => {
    const trimmedName = tempName.trim();
    if (trimmedName) {
      onNameChange(trimmedName);
    } else {
      setTempName(workflowName);
    }
    setIsEditingName(false);
  }, [tempName, workflowName, onNameChange]);

  const handleCancelEditing = useCallback(() => {
    setTempName(workflowName);
    setIsEditingName(false);
  }, [workflowName]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === 'Enter') {
        handleSaveName();
      } else if (e.key === 'Escape') {
        handleCancelEditing();
      }
    },
    [handleSaveName, handleCancelEditing]
  );

  const handleStartEditingDesc = useCallback(() => {
    setTempDesc(workflowDescription);
    setIsEditingDesc(true);
  }, [workflowDescription]);

  const handleSaveDesc = useCallback(() => {
    onDescriptionChange?.(tempDesc);
    setIsEditingDesc(false);
  }, [tempDesc, onDescriptionChange]);

  const handleCancelEditingDesc = useCallback(() => {
    setTempDesc(workflowDescription);
    setIsEditingDesc(false);
  }, [workflowDescription]);

  return (
    <header className="workflow-header">
      <div className="workflow-header__left">
        <h2 className="workflow-header__title">Workflow</h2>
        <div className="workflow-header__meta">
          {isEditingName ? (
            <IMEAwareInput
              type="text"
              className="workflow-header__name-input"
              value={tempName}
              onChange={(e) => setTempName(e.target.value)}
              onBlur={handleSaveName}
              onKeyDown={handleKeyDown}
              autoFocus
            />
          ) : (
            <span
              className="workflow-header__name"
              onClick={handleStartEditing}
              title="Click to edit workflow name"
            >
              {WORKFLOW_ICONS.workflow} {workflowName}
            </span>
          )}
          {onDescriptionChange && (
            <>
              <span className="workflow-header__separator" aria-hidden>
                ·
              </span>
              <div className="workflow-header__desc">
                {isEditingDesc ? (
                  <IMEAwareTextarea
                    ref={descInputRef}
                    className="workflow-header__desc-input"
                    value={tempDesc}
                    onChange={(e) => setTempDesc(e.target.value)}
                    onBlur={handleSaveDesc}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') handleCancelEditingDesc();
                    }}
                    placeholder="Add description (for catalog / routing)"
                    rows={1}
                    autoFocus
                  />
                ) : (
                  <span
                    className="workflow-header__desc-text"
                    onClick={handleStartEditingDesc}
                    title="Click to edit description"
                  >
                    {workflowDescription || 'Add description (for catalog / routing)'}
                  </span>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
};

export default WorkflowHeader;
