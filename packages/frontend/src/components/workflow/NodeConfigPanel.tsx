/**
 * 节点配置面板组件
 * 用于配置 CLI 类型节点（opencodeCli，底层 OpenCode）
 */
import React, { useState, useEffect, useRef, useMemo, memo } from 'react';

import { OPENCODE_CLI_TIMEOUT, DEFAULT_MODEL, FILE_TYPE_ICONS, UI_ICONS } from '@workspace/shared';

import { useSkills } from '../../contexts/SkillContext';
import { getMcpPlugins, extractPlaceholdersFromConfig } from '../../services/mcpPluginApi';
import { useUIStore } from '../../stores/uiStore';
import { workflowManager } from '../../utils/workflowManager';
import { IMEAwareInput, IMEAwareTextarea } from '../IMEAwareFields';

import { McpPluginSelector } from './McpPluginSelector';

import type { McpPluginSummary } from '../../services/mcpPluginApi';
import type {
  OpenCodeCliNode,
  OpenCodeCliNodeConfig,
  FileReference,
  SkillReference,
  CustomField,
} from '../../types/workflow';
import type { ExecutionContainer } from '@workspace/shared/workflow';
import '../../styles/NodeConfigPanel.css';

interface NodeConfigPanelProps {
  node: OpenCodeCliNode | null;
  /** Focus section: only show MCP or Skills edit area (opened from node equip buttons) */
  focusSection?: 'mcp' | 'skills';
  /** 画布左侧执行容器列表，先选执行容器再选其下的工作空间（闭合系统） */
  executionContainers?: ExecutionContainer[];
  onSave: (node: OpenCodeCliNode) => void;
  onCancel: () => void;
}

const NodeConfigPanel: React.FC<NodeConfigPanelProps> = ({
  node,
  focusSection,
  executionContainers = [],
  onSave,
  onCancel,
}) => {
  const [prompt, setPrompt] = useState('');
  const [timeout, setTimeout] = useState<number>(OPENCODE_CLI_TIMEOUT.DEFAULT_MS);
  const [sessionId, setSessionId] = useState(''); // 会话ID
  const [inheritSessionId, setInheritSessionId] = useState(false); // 是否继承上游会话ID
  const [mcpPluginIds, setMcpPluginIds] = useState<string[]>([]);
  const [mcpPluginVars, setMcpPluginVars] = useState<Record<string, Record<string, string>>>({});
  const [mcpPluginsWithVars, setMcpPluginsWithVars] = useState<McpPluginSummary[]>([]);
  const [showMcpSelector, setShowMcpSelector] = useState(false);
  const [fileReferences, setFileReferences] = useState<FileReference[]>([]);
  const [newFilePath, setNewFilePath] = useState('');
  const [newFileDescription, setNewFileDescription] = useState('');
  const [skillReferences, setSkillReferences] = useState<SkillReference[]>([]);
  // 自定义字段相关 state
  const [customFields, setCustomFields] = useState<CustomField[]>([]);
  const [newFieldKey, setNewFieldKey] = useState('');
  const [newFieldValue, setNewFieldValue] = useState('');
  // Skill 搜索选择相关 state
  const [skillSearchQuery, setSkillSearchQuery] = useState('');
  const [skillDropdownOpen, setSkillDropdownOpen] = useState(false);
  const skillSearchRef = useRef<HTMLDivElement>(null);
  const [executionContainerId, setExecutionContainerId] = useState<string>('');
  const [workspaceId, setWorkspaceId] = useState<string>('');

  const { skills, skillsBasePath, loading: skillsLoading } = useSkills();
  const addNotification = useUIStore((s) => s.addNotification);

  // 已选中的 skill id 集合（用于过滤已添加的）
  const selectedSkillIds = useMemo(
    () => new Set(skillReferences.map((ref) => ref.path.split('/').pop() || ref.path)),
    [skillReferences]
  );

  // 根据搜索关键词过滤可选 Skills（排除已添加的）
  const filteredSkills = useMemo(() => {
    const query = skillSearchQuery.toLowerCase().trim();
    return skills.filter((skill) => {
      if (selectedSkillIds.has(skill.id)) return false;
      if (!query) return true;
      return (
        skill.name.toLowerCase().includes(query) || skill.description.toLowerCase().includes(query)
      );
    });
  }, [skills, skillSearchQuery, selectedSkillIds]);

  /** 已选执行容器，用于工作空间选项与 executorImageId 派生 */
  const selectedContainer = useMemo(
    () => executionContainers.find((c) => c.id === executionContainerId) ?? null,
    [executionContainers, executionContainerId]
  );

  /** 仅展示已选执行容器下的工作空间（闭合：工作空间依赖执行容器） */
  const workspaceOptions = useMemo(() => {
    if (!selectedContainer) return [];
    return selectedContainer.workspaces.map((ws) => ({
      workspaceId: ws.id,
      label: ws.name || ws.id,
    }));
  }, [selectedContainer]);

  // 点击外部关闭下拉
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (skillSearchRef.current && !skillSearchRef.current.contains(e.target as Node)) {
        setSkillDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // 当执行容器切换且当前工作空间不在新容器的 workspaces 中时清空工作空间
  useEffect(() => {
    if (!workspaceId) return;
    const isValid =
      workspaceOptions.length > 0 && workspaceOptions.some((o) => o.workspaceId === workspaceId);
    if (!isValid) {
      setWorkspaceId('');
    }
  }, [workspaceOptions, workspaceId]);

  // 当选中的执行容器已从 workflow 移除时清空（避免 stale reference；仅在有容器数据时校验，避免加载中误清）
  useEffect(() => {
    if (!executionContainerId || executionContainers.length === 0) return;
    const exists = executionContainers.some((c) => c.id === executionContainerId);
    if (!exists) {
      setExecutionContainerId('');
      setWorkspaceId('');
    }
  }, [executionContainers, executionContainerId]);

  // 加载节点配置
  useEffect(() => {
    if (node) {
      setPrompt(node.config.prompt);
      setExecutionContainerId(node.config.executionContainerId ?? '');
      setWorkspaceId(node.config.workspaceId ?? '');
      setTimeout(node.config.timeout || OPENCODE_CLI_TIMEOUT.DEFAULT_MS);
      setSessionId(node.config.sessionId || ''); // 加载会话ID
      setInheritSessionId(node.config.inheritSessionId || false); // 加载继承选项
      setMcpPluginIds(node.config.mcpPluginIds || []);
      setMcpPluginVars(node.config.mcpPluginVars || {});
      setFileReferences(node.config.fileReferences || []);
      setSkillReferences(node.config.skillReferences || []);
      setCustomFields(node.config.customFields || []);
    }
  }, [node]);

  // 当选中的 MCP 插件变更时，拉取插件详情（含 serverConfig，用于解析 ${VAR}）
  useEffect(() => {
    if (mcpPluginIds.length === 0) {
      setMcpPluginsWithVars([]);
      return;
    }
    getMcpPlugins()
      .then((res) => {
        const selected = res.plugins.filter((p) => mcpPluginIds.includes(p.id));
        setMcpPluginsWithVars(selected);
      })
      .catch(() => setMcpPluginsWithVars([]));
  }, [mcpPluginIds]);

  const handleAddFileReference = () => {
    if (!newFilePath.trim()) {
      addNotification({ type: 'warning', title: 'Please enter file path' });
      return;
    }

    const isMedia = /\.(png|jpg|jpeg|gif|webp|mp4|mov|avi)$/i.test(newFilePath);

    setFileReferences([
      ...fileReferences,
      {
        path: newFilePath,
        description: newFileDescription || undefined,
        isMedia,
      },
    ]);

    setNewFilePath('');
    setNewFileDescription('');
  };

  const handleRemoveFileReference = (index: number) => {
    setFileReferences(fileReferences.filter((_, i) => i !== index));
  };

  const handleSelectSkill = (skillId: string, skillDescription: string) => {
    setSkillReferences([
      ...skillReferences,
      {
        path: skillsBasePath ? `${skillsBasePath}/${skillId}` : skillId,
        description: skillDescription || undefined,
      },
    ]);
    setSkillSearchQuery('');
    setSkillDropdownOpen(false);
  };

  const handleRemoveSkillReference = (index: number) => {
    setSkillReferences(skillReferences.filter((_, i) => i !== index));
  };

  const setMcpPluginVar = (pluginId: string, varName: string, value: string) => {
    setMcpPluginVars((prev) => ({
      ...prev,
      [pluginId]: {
        ...(prev[pluginId] ?? {}),
        [varName]: value,
      },
    }));
  };

  const handleAddCustomField = () => {
    if (!newFieldKey.trim()) {
      addNotification({ type: 'warning', title: 'Please enter field name' });
      return;
    }

    setCustomFields([...customFields, { key: newFieldKey.trim(), value: newFieldValue }]);

    setNewFieldKey('');
    setNewFieldValue('');
  };

  const handleRemoveCustomField = (index: number) => {
    setCustomFields(customFields.filter((_, i) => i !== index));
  };

  const handleSave = () => {
    const isToolOnly = focusSection === 'mcp' || focusSection === 'skills';

    if (!isToolOnly && !prompt.trim()) {
      addNotification({ type: 'warning', title: 'Please enter prompt' });
      return;
    }

    // 校验 MCP 插件必填变量（仅当编辑 MCP 或完整配置时；仅编辑 Skills 时跳过）
    if (focusSection !== 'skills') {
      for (const plugin of mcpPluginsWithVars) {
        const varNames = extractPlaceholdersFromConfig(plugin.serverConfig);
        if (!varNames.length) continue;
        const vars = mcpPluginVars[plugin.id] ?? {};
        const missing: string[] = [];
        for (const name of varNames) {
          const val = vars[name];
          if (val === undefined || String(val).trim() === '') {
            missing.push(name);
          }
        }
        if (missing.length > 0) {
          addNotification({
            type: 'error',
            title: `MCP plugin "${plugin.name}" requires configuration`,
            message: `Please fill: ${missing.join(', ')}`,
          });
          return;
        }
      }
    }

    const baseConfig = (node?.config ?? {}) as Partial<OpenCodeCliNodeConfig>;
    // 排除 mode：opencode cli 节点始终 Build，不持久化 plan/ask
    const { mode: _mode, ...configWithoutMode } = baseConfig;
    const updatedNode: OpenCodeCliNode = {
      id: node?.id || workflowManager.generateId('opencodeCli'),
      name: (node?.name ?? 'Unnamed').trim(),
      type: 'opencodeCli',
      config: isToolOnly
        ? ({
            ...configWithoutMode,
            prompt: baseConfig.prompt ?? '',
            ...(focusSection === 'mcp' && {
              mcpPluginIds: mcpPluginIds.length > 0 ? mcpPluginIds : undefined,
              mcpPluginVars: Object.keys(mcpPluginVars).length > 0 ? mcpPluginVars : undefined,
            }),
            ...(focusSection === 'skills' && {
              skillReferences: skillReferences.length > 0 ? skillReferences : undefined,
            }),
          } as OpenCodeCliNodeConfig)
        : {
            prompt: prompt.trim(),
            executorImageId:
              executionContainerId?.trim() && workspaceId?.trim() && selectedContainer
                ? selectedContainer.executorImageId?.trim() || undefined
                : node?.config?.executorImageId?.trim() || undefined,
            executionContainerId:
              executionContainerId?.trim() && workspaceId?.trim()
                ? executionContainerId.trim()
                : undefined,
            workspaceId: workspaceId?.trim() || undefined,
            model: DEFAULT_MODEL,
            timeout: Number.isFinite(timeout)
              ? Math.max(
                  OPENCODE_CLI_TIMEOUT.MIN_MS,
                  Math.min(OPENCODE_CLI_TIMEOUT.MAX_MS, timeout)
                )
              : OPENCODE_CLI_TIMEOUT.DEFAULT_MS,
            sessionId: sessionId || undefined,
            inheritSessionId: inheritSessionId || undefined,
            fileReferences: fileReferences.length > 0 ? fileReferences : undefined,
            skillReferences: skillReferences.length > 0 ? skillReferences : undefined,
            customFields: customFields.length > 0 ? customFields : undefined,
            mcpPluginIds: mcpPluginIds.length > 0 ? mcpPluginIds : undefined,
            mcpPluginVars: Object.keys(mcpPluginVars).length > 0 ? mcpPluginVars : undefined,
          },
      position: node?.position || { x: 0, y: 0 },
    };

    onSave(updatedNode);
  };

  if (!node) {
    return null;
  }

  const isToolOnly = focusSection === 'mcp' || focusSection === 'skills';
  const panelTitle =
    focusSection === 'mcp'
      ? 'Equip MCP plugins'
      : focusSection === 'skills'
        ? 'Equip Skills'
        : 'Edit node config';

  return (
    <div className="node-config-panel">
      <div className="panel-content">
        <div className="panel-header">
          <h2>{panelTitle}</h2>
          <button className="btn-close" onClick={onCancel}>
            {UI_ICONS.remove}
          </button>
        </div>

        <div className="panel-body">
          {!isToolOnly && (
            <>
              {/* 基础信息 - 紧凑布局 */}
              <section className="config-section config-section--compact">
                <h3>Basic info</h3>

                <div className="form-row-2">
                  <div className="form-group">
                    <label htmlFor="node-execution-container">
                      执行容器 <span className="optional">(可选)</span>
                    </label>
                    <select
                      id="node-execution-container"
                      className="input-field"
                      value={
                        executionContainers.some((c) => c.id === executionContainerId)
                          ? executionContainerId
                          : ''
                      }
                      onChange={(e) => {
                        const v = e.target.value;
                        setExecutionContainerId(v || '');
                        if (!v) setWorkspaceId('');
                      }}
                      disabled={executionContainers.length === 0}
                      title="选择画布左侧的执行容器，未选择时使用系统默认"
                    >
                      <option value="">Default（系统默认）</option>
                      {executionContainers.map((c) => (
                        <option key={c.id} value={c.id} title={c.executorImageId ?? undefined}>
                          {c.name || c.id}
                        </option>
                      ))}
                    </select>
                    <small className="help-text">
                      选项与画布左侧执行容器相同。未选择时使用系统默认（default）。
                    </small>
                    {executionContainers.length === 0 && (
                      <small className="help-text">请在画布左侧添加执行容器。</small>
                    )}
                  </div>

                  <div className="form-group">
                    <label htmlFor="node-execution-workspace">
                      执行空间 <span className="optional">(可选)</span>
                    </label>
                    <select
                      id="node-execution-workspace"
                      className="input-field"
                      value={
                        workspaceOptions.some((o) => o.workspaceId === workspaceId)
                          ? workspaceId
                          : ''
                      }
                      onChange={(e) => setWorkspaceId(e.target.value || '')}
                      disabled={workspaceOptions.length === 0}
                      title="仅可选择已选执行容器下的工作空间"
                    >
                      <option value="">
                        {workspaceOptions.length === 0
                          ? executionContainerId
                            ? '无可用工作空间'
                            : '默认（系统 default / workdir）'
                          : '默认（系统 default / workdir）'}
                      </option>
                      {workspaceOptions.map((o) => (
                        <option key={o.workspaceId} value={o.workspaceId}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                    <small className="help-text">
                      仅可选择已选执行容器下的工作空间。未选择时使用系统默认（default / workdir）。
                    </small>
                  </div>
                </div>

                <div className="form-group">
                  <label htmlFor="model-readonly">AI model</label>
                  <input
                    id="model-readonly"
                    type="text"
                    className="input-field"
                    value={DEFAULT_MODEL}
                    readOnly
                    title="当前项目仅支持 MiniMax-M2.7"
                  />
                </div>
              </section>

              {/* 提示词配置 */}
              <section className="config-section">
                <h3>Prompt</h3>

                <div className="form-group">
                  <IMEAwareTextarea
                    id="prompt"
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    placeholder="Enter the instruction to execute, e.g. Analyze performance of this file"
                    className="textarea-field"
                    rows={6}
                  />
                </div>
              </section>

              {/* 自定义字段 */}
              <section className="config-section">
                <h3>Custom fields</h3>
                <small className="help-text" style={{ display: 'block', marginBottom: '8px' }}>
                  Add key-value pairs appended to the prompt (e.g. webhook URL, target file)
                </small>

                <div className="custom-fields-list">
                  {customFields.length === 0 ? (
                    <div className="empty-state">
                      <p>No custom fields added yet</p>
                    </div>
                  ) : (
                    customFields.map((field, index) => (
                      <div key={index} className="custom-field-item">
                        <div className="custom-field-content">
                          <span className="custom-field-key">{field.key}</span>
                          <span className="custom-field-separator">:</span>
                          <span className="custom-field-value">{field.value}</span>
                        </div>
                        <button
                          className="btn-remove"
                          onClick={() => handleRemoveCustomField(index)}
                          title="Remove"
                        >
                          {UI_ICONS.remove}
                        </button>
                      </div>
                    ))
                  )}
                </div>

                <div className="add-custom-field-form">
                  <IMEAwareInput
                    type="text"
                    value={newFieldKey}
                    onChange={(e) => setNewFieldKey(e.target.value)}
                    placeholder="Field name, e.g. webhook"
                    className="input-field custom-field-key-input"
                  />
                  <IMEAwareInput
                    type="text"
                    value={newFieldValue}
                    onChange={(e) => setNewFieldValue(e.target.value)}
                    placeholder="Field value, e.g. https://example.com/hook"
                    className="input-field custom-field-value-input"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && newFieldKey.trim()) {
                        e.preventDefault();
                        handleAddCustomField();
                      }
                    }}
                  />
                  <button className="btn btn-secondary" onClick={handleAddCustomField}>
                    Add
                  </button>
                </div>
              </section>

              {/* File references */}
              <section className="config-section">
                <h3>File references</h3>

                <div className="file-references-list">
                  {fileReferences.length === 0 ? (
                    <div className="empty-state">
                      <p>No file references added yet</p>
                    </div>
                  ) : (
                    fileReferences.map((ref, index) => (
                      <div key={index} className="file-reference-item">
                        <div className="file-info">
                          <span className="file-icon">
                            {ref.isMedia ? FILE_TYPE_ICONS.media : FILE_TYPE_ICONS.file}
                          </span>
                          <div className="file-details">
                            <span className="file-path">{ref.path}</span>
                            {ref.description && (
                              <span className="file-description">{ref.description}</span>
                            )}
                          </div>
                        </div>
                        <button
                          className="btn-remove"
                          onClick={() => handleRemoveFileReference(index)}
                          title="Remove"
                        >
                          {UI_ICONS.remove}
                        </button>
                      </div>
                    ))
                  )}
                </div>

                <div className="add-file-form">
                  <div className="add-file-form__row add-file-form__row--path">
                    <IMEAwareInput
                      type="text"
                      className="input-field add-file-form__path-input"
                      value={newFilePath}
                      onChange={(e) => setNewFilePath(e.target.value)}
                      placeholder="Executor file path"
                    />
                  </div>
                  <div className="add-file-form__row add-file-form__row--actions">
                    <IMEAwareInput
                      type="text"
                      value={newFileDescription}
                      onChange={(e) => setNewFileDescription(e.target.value)}
                      placeholder="Description (optional)"
                      className="add-file-form__desc"
                    />
                    <button
                      className="btn btn-secondary add-file-form__btn"
                      onClick={handleAddFileReference}
                    >
                      Add
                    </button>
                  </div>
                </div>
              </section>
            </>
          )}

          {/* MCP plugins (only when opened from node MCP button; not in double-click panel) */}
          {focusSection === 'mcp' && (
            <section className="config-section">
              <h3>MCP Plugins</h3>
              <button
                type="button"
                className="btn btn-secondary mcp-plugins-trigger"
                onClick={() => setShowMcpSelector(true)}
              >
                {mcpPluginIds.length > 0
                  ? `Plugins (${mcpPluginIds.length})`
                  : 'Select MCP plugins'}
              </button>
              {mcpPluginIds.length > 0 && (
                <div className="mcp-plugins-selected">{mcpPluginIds.join(', ')}</div>
              )}
              {showMcpSelector && (
                <McpPluginSelector
                  selectedIds={mcpPluginIds}
                  onChange={(ids) => {
                    setMcpPluginIds(ids);
                    // 移除已取消选择的插件的变量
                    setMcpPluginVars((prev) => {
                      const next = { ...prev };
                      for (const id of Object.keys(next)) {
                        if (!ids.includes(id)) delete next[id];
                      }
                      return next;
                    });
                  }}
                  onClose={() => setShowMcpSelector(false)}
                />
              )}
              {/* 已选插件的变量配置（从 serverConfig 解析 ${VAR}） */}
              {mcpPluginsWithVars.some(
                (p) => extractPlaceholdersFromConfig(p.serverConfig).length
              ) ? (
                <div className="mcp-plugin-vars-section">
                  <h4 className="config-section__sub">Plugin variables (required)</h4>
                  {mcpPluginsWithVars
                    .filter((p) => extractPlaceholdersFromConfig(p.serverConfig).length)
                    .map((plugin) => (
                      <div key={plugin.id} className="mcp-plugin-var-group">
                        <div className="mcp-plugin-var-group-title">{plugin.name}</div>
                        {extractPlaceholdersFromConfig(plugin.serverConfig).map((varName) => {
                          const isSecret = /KEY|TOKEN|SECRET|PASSWORD/i.test(varName);
                          return (
                            <div key={varName} className="mcp-plugin-var-item">
                              <label>
                                {varName.replace(/_/g, ' ')}
                                <span className="required"> *</span>
                              </label>
                              <IMEAwareInput
                                type={isSecret ? 'password' : 'text'}
                                value={mcpPluginVars[plugin.id]?.[varName] ?? ''}
                                onChange={(e) =>
                                  setMcpPluginVar(plugin.id, varName, e.target.value)
                                }
                                placeholder={
                                  isSecret ? '••••••••' : `Enter ${varName.replace(/_/g, ' ')}`
                                }
                                autoComplete={isSecret ? 'off' : undefined}
                              />
                            </div>
                          );
                        })}
                      </div>
                    ))}
                </div>
              ) : null}
            </section>
          )}

          {/* Skill references (only when opened from node Skills button; not in double-click panel) */}
          {focusSection === 'skills' && (
            <section className="config-section">
              <h3>Skill references</h3>
              <small className="help-text" style={{ display: 'block', marginBottom: '8px' }}>
                Select from Skills. Agent will read SKILL.md at execution
              </small>

              <div className="file-references-list">
                {skillReferences.length === 0 ? (
                  <div className="empty-state">
                    <p>No Skill references added yet</p>
                  </div>
                ) : (
                  skillReferences.map((ref, index) => (
                    <div key={index} className="file-reference-item">
                      <div className="file-info">
                        <span className="file-icon">{FILE_TYPE_ICONS.skill}</span>
                        <div className="file-details">
                          <span className="file-path">{ref.path.split('/').pop() || ref.path}</span>
                          {ref.description && (
                            <span className="file-description">{ref.description}</span>
                          )}
                        </div>
                      </div>
                      <button
                        className="btn-remove"
                        onClick={() => handleRemoveSkillReference(index)}
                        title="Remove"
                      >
                        {UI_ICONS.remove}
                      </button>
                    </div>
                  ))
                )}
              </div>

              {/* Skill 搜索选择器 */}
              <div className="skill-combobox" ref={skillSearchRef}>
                <IMEAwareInput
                  type="text"
                  value={skillSearchQuery}
                  onChange={(e) => {
                    setSkillSearchQuery(e.target.value);
                    setSkillDropdownOpen(true);
                  }}
                  onFocus={() => setSkillDropdownOpen(true)}
                  placeholder={
                    skillsLoading
                      ? 'Loading Skills...'
                      : skills.length === 0
                        ? 'No Skills available'
                        : 'Search Skill...'
                  }
                  className="input-field"
                  disabled={skillsLoading || skills.length === 0}
                />
                {skillDropdownOpen && filteredSkills.length > 0 && (
                  <div className="skill-dropdown">
                    {filteredSkills.map((skill) => (
                      <button
                        key={skill.id}
                        type="button"
                        className="skill-dropdown-item"
                        onClick={() => handleSelectSkill(skill.id, skill.description)}
                      >
                        <span className="skill-dropdown-name">{skill.name}</span>
                        <span className="skill-dropdown-desc">
                          {skill.description.length > 60
                            ? `${skill.description.substring(0, 60)}...`
                            : skill.description}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
                {skillDropdownOpen &&
                  filteredSkills.length === 0 &&
                  skillSearchQuery.trim() !== '' && (
                    <div className="skill-dropdown">
                      <div className="skill-dropdown-empty">No matching Skill</div>
                    </div>
                  )}
              </div>
            </section>
          )}

          {/* Advanced options (full mode only) */}
          {!isToolOnly && (
            <section className="config-section">
              <h3>Advanced options</h3>

              <div className="form-group">
                <label htmlFor="session-id">
                  Session ID <span className="optional">(optional)</span>
                </label>
                <IMEAwareInput
                  type="text"
                  id="session-id"
                  value={sessionId}
                  onChange={(e) => setSessionId(e.target.value)}
                  placeholder="Reuse context, auto-updated after execution"
                  className="input-field"
                  disabled={inheritSessionId} // 如果启用继承，则禁用手动输入
                />
                <label className="checkbox-label" style={{ marginTop: '8px' }}>
                  <input
                    type="checkbox"
                    checked={inheritSessionId}
                    onChange={(e) => {
                      setInheritSessionId(e.target.checked);
                      if (e.target.checked) {
                        setSessionId(''); // 启用继承时清空手动输入的会话ID
                      }
                    }}
                  />
                  <span>Inherit upstream node's session ID</span>
                </label>
                <small className="help-text">
                  {inheritSessionId
                    ? "Will use connected upstream node's session ID (first if multiple)"
                    : 'Session ID continues prior context. Auto-updated after OpenCode CLI execution'}
                </small>
              </div>

              <div className="form-group">
                <label htmlFor="timeout">Timeout (ms)</label>
                <IMEAwareInput
                  type="number"
                  id="timeout"
                  value={timeout}
                  onChange={(e) => setTimeout(Number(e.target.value))}
                  min={OPENCODE_CLI_TIMEOUT.MIN_MS}
                  max={OPENCODE_CLI_TIMEOUT.MAX_MS}
                  step={1000}
                  className="input-field"
                />
                <small className="help-text">
                  Default {OPENCODE_CLI_TIMEOUT.DEFAULT_MS}ms (
                  {OPENCODE_CLI_TIMEOUT.DEFAULT_MS / 60000} min)
                </small>
              </div>
            </section>
          )}
        </div>

        <div className="panel-footer">
          <button className="btn btn-secondary" onClick={onCancel}>
            Cancel
          </button>
          <button className="btn btn-primary" onClick={handleSave}>
            Save
          </button>
        </div>
      </div>
    </div>
  );
};

/**
 * Memoized NodeConfigPanel
 * Only re-renders when props change
 */
export default memo(NodeConfigPanel);
