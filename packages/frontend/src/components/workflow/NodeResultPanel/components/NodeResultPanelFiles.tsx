/**
 * 节点结果面板文件列表组件
 * 优化：使用稳定的 key，改进可访问性
 */
import React from 'react';

import { FILE_TYPE_ICONS, SECTION_ICONS } from '@workspace/shared';

import '../styles/Files.css';
import '../styles/NodeResultPanel.css';

interface NodeResultPanelFilesProps {
  files: string[];
}

export const NodeResultPanelFiles: React.FC<NodeResultPanelFilesProps> = ({ files }) => {
  return (
    <div className="content-section" role="region" aria-label="Modified files">
      <div className="section-header">
        <div className="section-title">
          <span className="section-icon" aria-hidden="true">
            {SECTION_ICONS.files}
          </span>
          <h3>Modified files</h3>
          <span className="section-badge" aria-label={`${files.length} files`}>
            {files.length}
          </span>
        </div>
      </div>
      <div className="file-list" role="list">
        {files.map((file, index) => (
          <div key={`${file}-${index}`} className="file-item" role="listitem">
            <span className="file-icon" aria-hidden="true">
              {FILE_TYPE_ICONS.file}
            </span>
            <span className="file-path" title={file}>
              {file}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};
