/**
 * Skill 管理页面
 *
 * 功能：
 * - 列表展示所有 Skill（卡片网格）
 * - 上传新的 Skill（支持文件夹选择或多文件选择）
 * - 查看 Skill 详情（文件列表 + 文件内容）
 * - 删除 Skill
 */

import React, { useState, useCallback, useRef, useEffect } from 'react';

import { useConfirm } from '../../contexts/ConfirmContext';
import { useSkills } from '../../contexts/SkillContext';
import {
  uploadSkill,
  deleteSkill,
  getSkill,
  getSkillFileContent,
  type SkillDetail,
  type SkillSummary,
} from '../../services/skillApi';
import { useUIStore } from '../../stores/uiStore';

// =============================================================================
// Types
// =============================================================================

interface UploadFile {
  file: File;
  relativePath: string;
}

// =============================================================================
// Sub-components
// =============================================================================

function handleActivateKey(e: React.KeyboardEvent, handler: () => void) {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    handler();
  }
}

function SkillCard({
  skill,
  onView,
  onDelete,
}: {
  skill: SkillSummary;
  onView: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  const formatTime = (dateStr: string) => {
    const d = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - d.getTime();
    const diffMin = Math.floor(diffMs / 60000);
    const diffHour = Math.floor(diffMs / 3600000);
    const diffDay = Math.floor(diffMs / 86400000);

    if (diffMin < 1) return 'Just now';
    if (diffMin < 60) return `${diffMin}m ago`;
    if (diffHour < 24) return `${diffHour}h ago`;
    if (diffDay < 7) return `${diffDay}d ago`;
    return d.toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' });
  };

  return (
    <div
      className="skill-card"
      onClick={() => onView(skill.id)}
      onKeyDown={(e) => handleActivateKey(e, () => onView(skill.id))}
      tabIndex={0}
      role="button"
      aria-label={`View Skill: ${skill.name}`}
    >
      <div className="skill-card-header">
        <h3 className="skill-card-name">{skill.name}</h3>
        <button
          className="skill-card-delete"
          onClick={(e) => {
            e.stopPropagation();
            onDelete(skill.id);
          }}
          title="Delete"
          aria-label={`Delete ${skill.name}`}
        >
          &times;
        </button>
      </div>
      <p className="skill-card-desc">{skill.description || 'No description'}</p>
      <div className="skill-card-meta">
        <span>{skill.fileCount} files</span>
        <span>{formatTime(skill.updatedAt)}</span>
      </div>
    </div>
  );
}

function UploadDialog({ onClose, onUploaded }: { onClose: () => void; onUploaded: () => void }) {
  const [files, setFiles] = useState<UploadFile[]>([]);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const modalRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = modalRef.current;
    el?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !uploading) {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose, uploading]);

  const handleFolderSelect = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = e.target.files;
    if (!selectedFiles || selectedFiles.length === 0) return;

    const uploadFiles: UploadFile[] = [];
    for (let i = 0; i < selectedFiles.length; i++) {
      const file = selectedFiles[i];
      if (!file) continue;
      let relativePath = file.webkitRelativePath || file.name;
      const parts = relativePath.split('/');
      if (parts.length > 1) {
        relativePath = parts.slice(1).join('/');
      }
      if (
        relativePath.startsWith('.') ||
        relativePath.includes('/.') ||
        relativePath.includes('__MACOSX')
      ) {
        continue;
      }
      uploadFiles.push({ file, relativePath });
    }

    setFiles(uploadFiles);
    setError(null);
    e.target.value = '';
  }, []);

  const handleUpload = useCallback(async () => {
    if (files.length === 0) return;

    const hasSkillMd = files.some(
      (f) => f.relativePath === 'SKILL.md' || f.relativePath.endsWith('/SKILL.md')
    );
    if (!hasSkillMd) {
      setError('Uploaded files must include SKILL.md');
      return;
    }

    setUploading(true);
    setError(null);

    try {
      await uploadSkill(files);
      onUploaded();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  }, [files, onClose, onUploaded]);

  const formatSize = (size: number) => {
    if (size < 1024) return `${size} B`;
    if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
    return `${(size / (1024 * 1024)).toFixed(1)} MB`;
  };

  return (
    <div className="skill-modal-overlay" onClick={onClose} role="presentation">
      <div
        className="skill-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="skill-upload-dialog-title"
        ref={modalRef}
        tabIndex={-1}
      >
        <div className="skill-modal-header">
          <h2 id="skill-upload-dialog-title">Upload Skill</h2>
          <button className="skill-modal-close" onClick={onClose} aria-label="Close">
            &times;
          </button>
        </div>

        <div className="skill-modal-body">
          <div className="skill-upload-area">
            <button
              className="skill-upload-btn primary"
              onClick={() => folderInputRef.current?.click()}
            >
              Select Skill folder
            </button>
            <p className="skill-upload-hint">
              Select folder with SKILL.md (requires name and description in YAML frontmatter)
            </p>

            <input
              ref={folderInputRef}
              type="file"
              // @ts-expect-error webkitdirectory is not in standard HTML types
              webkitdirectory="true"
              multiple
              onChange={handleFolderSelect}
              style={{ display: 'none' }}
            />
          </div>

          {files.length > 0 && (
            <div className="skill-upload-files">
              <h4>{files.length} file(s) selected</h4>
              <ul>
                {files.map((f) => (
                  <li key={f.relativePath}>
                    <span className="skill-file-path">{f.relativePath}</span>
                    <span className="skill-file-size">{formatSize(f.file.size)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {error && <div className="skill-upload-error">{error}</div>}
        </div>

        <div className="skill-modal-footer">
          <button className="skill-btn" onClick={onClose} disabled={uploading}>
            Cancel
          </button>
          <button
            className="skill-btn primary"
            onClick={handleUpload}
            disabled={files.length === 0 || uploading}
          >
            {uploading ? 'Uploading...' : 'Upload'}
          </button>
        </div>
      </div>
    </div>
  );
}

function SkillDetailPanel({
  skill,
  onBack,
  onDelete,
}: {
  skill: SkillDetail;
  onBack: () => void;
  onDelete: (id: string) => void;
}) {
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [fileContent, setFileContent] = useState<string>('');
  const [fileLoading, setFileLoading] = useState(false);
  const fileAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      fileAbortRef.current?.abort();
    };
  }, []);

  const handleFileClick = useCallback(
    async (filePath: string) => {
      if (selectedFile === filePath) {
        setSelectedFile(null);
        return;
      }

      fileAbortRef.current?.abort();
      const controller = new AbortController();
      fileAbortRef.current = controller;

      setSelectedFile(filePath);
      setFileLoading(true);

      try {
        const content = await getSkillFileContent(skill.id, filePath, controller.signal);
        if (!controller.signal.aborted) {
          setFileContent(content);
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setFileContent(`Read failed: ${err instanceof Error ? err.message : 'Unknown error'}`);
        }
      } finally {
        if (!controller.signal.aborted) {
          setFileLoading(false);
        }
      }
    },
    [skill.id, selectedFile]
  );

  const formatSize = (size: number) => {
    if (size < 1024) return `${size} B`;
    if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
    return `${(size / (1024 * 1024)).toFixed(1)} MB`;
  };

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <div className="skill-detail">
      <div className="skill-detail-header">
        <button className="skill-back-btn" onClick={onBack}>
          &larr; Back to list
        </button>
        <button className="skill-btn danger" onClick={() => onDelete(skill.id)}>
          Delete Skill
        </button>
      </div>

      <div className="skill-detail-info">
        <h2>{skill.name}</h2>
        <p className="skill-detail-desc">{skill.description || 'No description'}</p>
        <div className="skill-detail-meta">
          <span>Published: {formatDate(skill.publishedAt)}</span>
          <span>Updated: {formatDate(skill.updatedAt)}</span>
          <span>{skill.files.length} files</span>
        </div>
      </div>

      <div className="skill-detail-files">
        <h3>File list</h3>
        <div className="skill-file-list">
          {skill.files.map((file) => (
            <div key={file.path} className="skill-file-item-wrapper">
              <div
                className={`skill-file-item ${selectedFile === file.path ? 'active' : ''}`}
                onClick={() => handleFileClick(file.path)}
                onKeyDown={(e) => handleActivateKey(e, () => handleFileClick(file.path))}
                tabIndex={0}
                role="button"
                aria-expanded={selectedFile === file.path}
                aria-label={`${file.path} (${formatSize(file.size)})`}
              >
                <span className="skill-file-icon" aria-hidden="true">
                  {file.path.endsWith('.md')
                    ? '\u{1F4DD}'
                    : file.path.endsWith('.py')
                      ? '\u{1F40D}'
                      : file.path.endsWith('.sh')
                        ? '\u{1F4BB}'
                        : '\u{1F4C4}'}
                </span>
                <span className="skill-file-path">{file.path}</span>
                <span className="skill-file-size">{formatSize(file.size)}</span>
                <span className="skill-file-toggle" aria-hidden="true">
                  {selectedFile === file.path ? '\u25B2' : '\u25BC'}
                </span>
              </div>

              {selectedFile === file.path && (
                <div className="skill-file-content">
                  {fileLoading ? (
                    <div className="skill-file-loading">Loading...</div>
                  ) : (
                    <pre>
                      <code>{fileContent}</code>
                    </pre>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// =============================================================================
// Main Page Component
// =============================================================================

const SkillsPage: React.FC = () => {
  const addNotification = useUIStore((s) => s.addNotification);
  const { skills, loading, error, refreshSkills } = useSkills();
  const { confirm } = useConfirm();
  const [view, setView] = useState<'list' | 'detail'>('list');
  const [showUpload, setShowUpload] = useState(false);
  const [selectedSkill, setSelectedSkill] = useState<SkillDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const viewAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      viewAbortRef.current?.abort();
    };
  }, []);

  const handleView = useCallback(
    async (id: string) => {
      viewAbortRef.current?.abort();
      const controller = new AbortController();
      viewAbortRef.current = controller;

      setDetailLoading(true);
      try {
        const detail = await getSkill(id, controller.signal);
        if (!controller.signal.aborted) {
          setSelectedSkill(detail);
          setView('detail');
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          addNotification({
            type: 'error',
            title: 'Load failed',
            message: err instanceof Error ? err.message : 'Unknown error',
          });
        }
      } finally {
        if (!controller.signal.aborted) {
          setDetailLoading(false);
        }
      }
    },
    [addNotification]
  );

  const handleDelete = useCallback(
    async (id: string) => {
      const skill = skills.find((s) => s.id === id) || selectedSkill;
      const name = skill?.name || id;

      const ok = await confirm({
        title: 'Delete Skill',
        message: `Delete Skill "${name}"? This affects all users and cannot be undone.`,
        confirmLabel: 'Delete',
        cancelLabel: 'Cancel',
        variant: 'danger',
      });
      if (!ok) return;

      try {
        await deleteSkill(id);
        refreshSkills();
        if (view === 'detail') {
          setView('list');
          setSelectedSkill(null);
        }
      } catch (err) {
        addNotification({
          type: 'error',
          title: 'Delete failed',
          message: err instanceof Error ? err.message : 'Unknown error',
        });
      }
    },
    [skills, selectedSkill, view, refreshSkills, addNotification, confirm]
  );

  const handleUploaded = useCallback(() => {
    refreshSkills();
  }, [refreshSkills]);

  const handleBack = useCallback(() => {
    setView('list');
    setSelectedSkill(null);
  }, []);

  const handleCloseUpload = useCallback(() => {
    setShowUpload(false);
  }, []);

  if (view === 'detail' && selectedSkill) {
    return (
      <div className="skill-page">
        <SkillDetailPanel skill={selectedSkill} onBack={handleBack} onDelete={handleDelete} />
      </div>
    );
  }

  return (
    <div className="skill-page">
      <div className="skill-page-header">
        <div>
          <h1 className="skill-page-title">Skills</h1>
          <p className="skill-page-subtitle">OpenCode Agent Skills. Upload and manage.</p>
        </div>
        <div className="skill-page-actions">
          <button className="skill-btn" onClick={refreshSkills} disabled={loading} title="Refresh">
            {loading ? 'Loading...' : 'Refresh'}
          </button>
          <button className="skill-btn primary" onClick={() => setShowUpload(true)}>
            Upload Skill
          </button>
        </div>
      </div>

      {error && (
        <div className="skill-error">
          {error}
          <button onClick={refreshSkills}>Retry</button>
        </div>
      )}

      {detailLoading && <div className="skill-loading-overlay">Loading...</div>}

      {loading && skills.length === 0 ? (
        <div className="skill-empty">
          <p>Loading...</p>
        </div>
      ) : skills.length === 0 ? (
        <div className="skill-empty">
          <div className="skill-empty-icon">{'\u{1F4DA}'}</div>
          <h3>No Skills</h3>
          <p>Upload your first Skill</p>
          <button className="skill-btn primary" onClick={() => setShowUpload(true)}>
            Upload Skill
          </button>
        </div>
      ) : (
        <div className="skill-grid">
          {skills.map((skill) => (
            <SkillCard key={skill.id} skill={skill} onView={handleView} onDelete={handleDelete} />
          ))}
        </div>
      )}

      {showUpload && <UploadDialog onClose={handleCloseUpload} onUploaded={handleUploaded} />}
    </div>
  );
};

export default SkillsPage;
