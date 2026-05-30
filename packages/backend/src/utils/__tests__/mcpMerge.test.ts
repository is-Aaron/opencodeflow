/**
 * MCP 配置合并逻辑测试
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

import { mergeMcpConfig, validateRequiredMcpVars } from '../mcpMerge.js';
import * as mcpStorage from '../mcpPluginStorage.js';

import type { McpPlugin } from '@workspace/shared';

vi.mock('../mcpPluginStorage.js', () => ({
  findById: vi.fn(),
}));

describe('mcpMerge', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('mergeMcpConfig - OpenCode format', () => {
    it('should use pluginId when serverConfig is flat (OpenCode format)', async () => {
      const plugin: McpPlugin = {
        id: 'opencodeflow-backend',
        name: 'OpenCodeflow Backend',
        serverConfig: {
          type: 'remote',
          url: 'http://opencodeflow-backend:8934/api/mcp',
          enabled: true,
        },
      };
      vi.mocked(mcpStorage).findById.mockResolvedValue(plugin);

      const result = await mergeMcpConfig(['opencodeflow-backend']);

      expect(result).toEqual({
        mcpServers: {
          'opencodeflow-backend': {
            type: 'remote',
            url: 'http://opencodeflow-backend:8934/api/mcp',
            enabled: true,
          },
        },
      });
    });

    it('should extract from OpenCode mcp format', async () => {
      const plugin: McpPlugin = {
        id: 'mcp-opencode',
        name: 'Multi MCP',
        serverConfig: {
          mcp: {
            'my-remote': {
              type: 'remote',
              url: 'https://example.com/mcp',
              enabled: true,
            },
            'my-local': {
              type: 'local',
              command: ['npx', '-y', 'my-package'],
              enabled: true,
            },
          },
        } as McpPlugin['serverConfig'],
      };
      vi.mocked(mcpStorage).findById.mockResolvedValue(plugin);

      const result = await mergeMcpConfig(['mcp-opencode']);

      expect(result.mcpServers).toHaveProperty('my-remote');
      expect(result.mcpServers).toHaveProperty('my-local');
      expect((result.mcpServers as Record<string, unknown>)['my-remote']).toEqual({
        type: 'remote',
        url: 'https://example.com/mcp',
        enabled: true,
      });
      expect((result.mcpServers as Record<string, unknown>)['my-local']).toEqual({
        type: 'local',
        command: ['npx', '-y', 'my-package'],
        enabled: true,
      });
    });

    it('should substitute ${VAR} in OpenCode format', async () => {
      const plugin: McpPlugin = {
        id: 'mcp-confluence',
        name: 'Confluence',
        serverConfig: {
          mcp: {
            'Confluence communication server': {
              type: 'local',
              command: ['npx', '-y', '@modelcontextprotocol/server-filesystem'],
              environment: { API_TOKEN: '${CONFLUENCE_TOKEN}' },
              enabled: true,
            },
          },
        } as McpPlugin['serverConfig'],
      };
      vi.mocked(mcpStorage).findById.mockResolvedValue(plugin);

      const result = await mergeMcpConfig(['mcp-confluence'], {
        'mcp-confluence': { CONFLUENCE_TOKEN: 'my-secret-token-123' },
      });

      expect(
        (result.mcpServers as Record<string, unknown>)['Confluence communication server']
      ).toEqual({
        type: 'local',
        command: ['npx', '-y', '@modelcontextprotocol/server-filesystem'],
        environment: { API_TOKEN: 'my-secret-token-123' },
        enabled: true,
      });
    });
  });

  describe('validateRequiredMcpVars', () => {
    it('should pass when all vars provided', () => {
      const plugin: McpPlugin = {
        id: 'x',
        name: 'Test',
        serverConfig: {
          type: 'local',
          command: ['npx', 'pkg'],
          environment: { API_TOKEN: '${API_TOKEN}' },
        },
      };
      expect(() => validateRequiredMcpVars(plugin, 'x', { API_TOKEN: 'secret' })).not.toThrow();
    });

    it('should throw when var missing', () => {
      const plugin: McpPlugin = {
        id: 'x',
        name: 'Test',
        serverConfig: {
          type: 'local',
          command: ['npx', 'pkg'],
          environment: { API_TOKEN: '${API_TOKEN}' },
        },
      };
      expect(() => validateRequiredMcpVars(plugin, 'x', {})).toThrow(/requires: API_TOKEN/);
    });
  });
});
