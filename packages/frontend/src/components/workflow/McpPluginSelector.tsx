/**
 * MCP 插件选择器
 * 单独点击打开，选择要加载的 MCP 插件
 */
import React, { useState, useEffect, useCallback } from 'react';

import { UI_ICONS } from '@workspace/shared';

import {
  getMcpPlugins,
  extractPlaceholdersFromConfig,
  type McpPluginSummary,
} from '../../services/mcpPluginApi';
import '../../styles/McpPluginSelector.css';

interface McpPluginSelectorProps {
  selectedIds: string[];
  onChange: (ids: string[]) => void;
  onClose: () => void;
}

export function McpPluginSelector({ selectedIds, onChange, onClose }: McpPluginSelectorProps) {
  const [plugins, setPlugins] = useState<McpPluginSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Set<string>>(new Set(selectedIds));

  useEffect(() => {
    getMcpPlugins()
      .then((res) => setPlugins(res.plugins))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    setSelected(new Set(selectedIds));
  }, [selectedIds]);

  const toggle = useCallback((id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const handleApply = useCallback(() => {
    onChange(Array.from(selected));
    onClose();
  }, [selected, onChange, onClose]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') onClose();
  };

  return (
    <div
      className="mcp-modal-overlay"
      onClick={onClose}
      onKeyDown={handleKeyDown}
      role="dialog"
      aria-modal="true"
      aria-label="Select MCP plugins"
    >
      <div className="mcp-modal mcp-plugin-selector" onClick={(e) => e.stopPropagation()}>
        <div className="mcp-modal-header">
          <h2>MCP Plugins</h2>
          <button type="button" className="mcp-modal-close" onClick={onClose} aria-label="Close">
            {UI_ICONS.remove}
          </button>
        </div>
        <div className="mcp-modal-body">
          <p className="mcp-plugin-selector-help">
            Select plugins to load when this node runs. OpenCode CLI will connect to these MCP
            servers.
          </p>
          {loading ? (
            <p className="mcp-plugin-selector-loading">Loading plugins...</p>
          ) : plugins.length === 0 ? (
            <p className="mcp-plugin-selector-empty">
              No MCP plugins available. Add plugins in MCP Plugins page.
            </p>
          ) : (
            <ul className="mcp-plugin-selector-list">
              {plugins.map((plugin) => (
                <li key={plugin.id} className="mcp-plugin-selector-item">
                  <label>
                    <input
                      type="checkbox"
                      checked={selected.has(plugin.id)}
                      onChange={() => toggle(plugin.id)}
                    />
                    <span className="mcp-plugin-selector-name">{plugin.name}</span>
                    {extractPlaceholdersFromConfig(plugin.serverConfig).length ? (
                      <span className="mcp-plugin-selector-badge mcp-plugin-selector-badge--config">
                        Requires config
                      </span>
                    ) : null}
                  </label>
                  {plugin.description && (
                    <span className="mcp-plugin-selector-desc">{plugin.description}</span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="mcp-modal-footer">
          <button type="button" className="mcp-btn" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="mcp-btn primary" onClick={handleApply}>
            Apply
          </button>
        </div>
      </div>
    </div>
  );
}
