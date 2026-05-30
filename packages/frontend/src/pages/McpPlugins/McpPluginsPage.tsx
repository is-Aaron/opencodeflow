/**
 * MCP 插件管理页面
 *
 * 功能：列表、添加、编辑、删除 MCP 插件
 * 占位符在节点选择时由前端自动解析，Add 表单无需配置 requiredVariables
 */
import React, { useState, useCallback, useEffect } from 'react';

import { UI_ICONS } from '@workspace/shared';

import { IMEAwareInput, IMEAwareTextarea } from '../../components/IMEAwareFields';
import { useConfirm } from '../../contexts/ConfirmContext';
import {
  getMcpPlugins,
  createMcpPlugin,
  updateMcpPlugin,
  deleteMcpPlugin,
} from '../../services/mcpPluginApi';
import { useUIStore } from '../../stores/uiStore';

import type { McpPlugin, McpPluginServerConfig, McpServerConfig } from '@workspace/shared';

/** 从插件 serverConfig 解析出用于展示的单个 MCP 服务配置 */
function resolveMcpServerConfig(
  serverConfig: McpPluginServerConfig | undefined
): McpServerConfig | undefined {
  if (!serverConfig) return undefined;
  if ('mcp' in serverConfig && serverConfig.mcp) {
    return Object.values(serverConfig.mcp)[0];
  }
  if ('type' in serverConfig) {
    return serverConfig;
  }
  return undefined;
}

function McpServerConfigMeta({
  serverConfig,
}: {
  serverConfig: McpPluginServerConfig | undefined;
}) {
  const config = resolveMcpServerConfig(serverConfig);
  if (!config) return null;
  const cmd = Array.isArray(config.command) ? config.command.join(' ') : config.command;
  return (
    <>
      {config.url && <span style={{ display: 'block', wordBreak: 'break-all' }}>{config.url}</span>}
      {cmd && (
        <span style={{ display: 'block', wordBreak: 'break-all' }}>
          {cmd} {config.args?.join(' ')}
        </span>
      )}
    </>
  );
}

export default function McpPluginsPage() {
  const [plugins, setPlugins] = useState<McpPlugin[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingPlugin, setEditingPlugin] = useState<McpPlugin | null>(null);
  const { confirm } = useConfirm();
  const addNotification = useUIStore((s) => s.addNotification);

  const loadPlugins = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getMcpPlugins();
      setPlugins(res.plugins as McpPlugin[]);
    } catch (err) {
      addNotification({
        type: 'error',
        title: 'Failed to load MCP plugins',
        message: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setLoading(false);
    }
  }, [addNotification]);

  useEffect(() => {
    loadPlugins();
  }, [loadPlugins]);

  const handleDelete = async (id: string) => {
    const ok = await confirm({
      title: 'Delete MCP plugin',
      message: `Delete plugin "${id}"?`,
    });
    if (!ok) return;
    try {
      await deleteMcpPlugin(id);
      addNotification({ type: 'success', title: 'Plugin deleted' });
      loadPlugins();
    } catch (err) {
      addNotification({
        type: 'error',
        title: 'Delete failed',
        message: err instanceof Error ? err.message : String(err),
      });
    }
  };

  return (
    <div className="mcp-page">
      <header className="mcp-page-header">
        <div>
          <h1 className="mcp-page-title">MCP Plugins</h1>
          <p className="mcp-page-subtitle">
            Manage MCP servers available to OpenCode CLI nodes. Select plugins per node in the
            workflow editor.
          </p>
        </div>
        <div className="mcp-page-actions">
          <button type="button" className="mcp-btn primary" onClick={() => setShowAddForm(true)}>
            Add plugin
          </button>
        </div>
      </header>

      {loading ? (
        <div className="mcp-empty">
          <p>Loading...</p>
        </div>
      ) : plugins.length === 0 ? (
        <div className="mcp-empty">
          <div className="mcp-empty-icon" aria-hidden="true">
            🔌
          </div>
          <h3>No MCP plugins</h3>
          <p>Add your first plugin to enable MCP tools in OpenCode CLI nodes</p>
          <button className="mcp-btn primary" onClick={() => setShowAddForm(true)}>
            Add plugin
          </button>
        </div>
      ) : (
        <div className="mcp-grid">
          {plugins.map((plugin) => (
            <div key={plugin.id} className="mcp-card">
              <div className="mcp-card-header">
                <h3 className="mcp-card-name">{plugin.name}</h3>
                <div className="mcp-card-actions">
                  <button
                    type="button"
                    className="mcp-card-edit"
                    onClick={() => setEditingPlugin(plugin)}
                    title="Edit"
                    aria-label={`Edit ${plugin.name}`}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    className="mcp-card-delete"
                    onClick={() => handleDelete(plugin.id)}
                    title="Delete"
                    aria-label={`Delete ${plugin.name}`}
                  >
                    &times;
                  </button>
                </div>
              </div>
              <p className="mcp-card-desc">{plugin.description || 'No description'}</p>
              <div className="mcp-card-meta">
                <code>{plugin.id}</code>
                <McpServerConfigMeta serverConfig={plugin.serverConfig} />
              </div>
            </div>
          ))}
        </div>
      )}

      {showAddForm && (
        <AddPluginForm
          onClose={() => setShowAddForm(false)}
          onAdded={() => {
            setShowAddForm(false);
            loadPlugins();
          }}
        />
      )}
      {editingPlugin && (
        <EditPluginForm
          plugin={editingPlugin}
          onClose={() => setEditingPlugin(null)}
          onSaved={() => {
            setEditingPlugin(null);
            loadPlugins();
          }}
        />
      )}
    </div>
  );
}

interface EditPluginFormProps {
  plugin: McpPlugin;
  onClose: () => void;
  onSaved: () => void;
}

function EditPluginForm({ plugin, onClose, onSaved }: EditPluginFormProps) {
  const [name, setName] = useState(plugin.name);
  const [description, setDescription] = useState(plugin.description ?? '');
  const [configJson, setConfigJson] = useState(() =>
    JSON.stringify(plugin.serverConfig ?? {}, null, 2)
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const addNotification = useUIStore((s) => s.addNotification);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError('Name is required');
      return;
    }

    let serverConfig: McpPluginServerConfig;
    try {
      serverConfig = JSON.parse(configJson) as McpPluginServerConfig;
    } catch {
      setError('Invalid JSON for serverConfig');
      return;
    }

    setSubmitting(true);
    try {
      await updateMcpPlugin(plugin.id, {
        name: name.trim(),
        description: description.trim() || undefined,
        serverConfig,
      });
      addNotification({ type: 'success', title: 'Plugin updated' });
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mcp-modal-overlay" onClick={onClose}>
      <div className="mcp-modal mcp-modal--wide" onClick={(e) => e.stopPropagation()}>
        <div className="mcp-modal-header">
          <h2>Edit MCP plugin</h2>
          <button type="button" className="mcp-modal-close" onClick={onClose} aria-label="Close">
            {UI_ICONS.remove}
          </button>
        </div>
        <form onSubmit={handleSubmit}>
          <div className="mcp-modal-body">
            <div className="mcp-form-group">
              <label>ID (read-only)</label>
              <IMEAwareInput type="text" value={plugin.id} readOnly className="mcp-form-readonly" />
            </div>
            <div className="mcp-form-group">
              <label>Name</label>
              <IMEAwareInput
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Company Docs"
                required
              />
            </div>
            <div className="mcp-form-group">
              <label>Description (optional)</label>
              <IMEAwareInput
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Brief description"
              />
            </div>
            <div className="mcp-form-group">
              <label>serverConfig (JSON)</label>
              <IMEAwareTextarea
                value={configJson}
                onChange={(e) => setConfigJson(e.target.value)}
                rows={8}
                placeholder='{"type": "remote", "url": "${BASE_URL}", "headers": {"Authorization": "Bearer ${API_KEY}"}, "enabled": true}'
              />
              <small className="mcp-form-hint">
                Use {'${VAR_NAME}'} for values users will fill when adding this plugin to a node
              </small>
            </div>
            {error && <p className="mcp-form-error">{error}</p>}
          </div>
          <div className="mcp-modal-footer">
            <button type="button" className="mcp-btn" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="mcp-btn primary" disabled={submitting}>
              {submitting ? 'Saving...' : 'Save'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface AddPluginFormProps {
  onClose: () => void;
  onAdded: () => void;
}

function AddPluginForm({ onClose, onAdded }: AddPluginFormProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [configJson, setConfigJson] = useState('{}');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const addNotification = useUIStore((s) => s.addNotification);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError('Name is required');
      return;
    }

    let serverConfig: McpPluginServerConfig;
    try {
      serverConfig = JSON.parse(configJson) as McpPluginServerConfig;
    } catch {
      setError('Invalid JSON for serverConfig');
      return;
    }

    setSubmitting(true);
    try {
      await createMcpPlugin({
        name: name.trim(),
        description: description.trim() || undefined,
        serverConfig,
      });
      addNotification({ type: 'success', title: 'Plugin added' });
      onAdded();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mcp-modal-overlay" onClick={onClose}>
      <div className="mcp-modal mcp-modal--wide" onClick={(e) => e.stopPropagation()}>
        <div className="mcp-modal-header">
          <h2>Add MCP plugin</h2>
          <button type="button" className="mcp-modal-close" onClick={onClose} aria-label="Close">
            {UI_ICONS.remove}
          </button>
        </div>
        <form onSubmit={handleSubmit}>
          <div className="mcp-modal-body">
            <div className="mcp-form-group">
              <label>Name</label>
              <IMEAwareInput
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Company Docs"
                required
              />
            </div>
            <div className="mcp-form-group">
              <label>Description (optional)</label>
              <IMEAwareInput
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Brief description"
              />
            </div>
            <div className="mcp-form-group">
              <label>serverConfig (JSON)</label>
              <IMEAwareTextarea
                value={configJson}
                onChange={(e) => setConfigJson(e.target.value)}
                rows={8}
                placeholder='{"type": "remote", "url": "${BASE_URL}", "headers": {"Authorization": "Bearer ${API_KEY}"}, "enabled": true}'
              />
              <small className="mcp-form-hint">
                Use {'${VAR_NAME}'} for values users will fill when adding this plugin to a node
              </small>
            </div>
            {error && <p className="mcp-form-error">{error}</p>}
          </div>
          <div className="mcp-modal-footer">
            <button type="button" className="mcp-btn" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="mcp-btn primary" disabled={submitting}>
              {submitting ? 'Adding...' : 'Add'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
