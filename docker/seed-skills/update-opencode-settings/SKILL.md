---
name: update-opencode-settings
description: Modify OpenCode config (opencode.json, tui.json). Use when the user wants to change OpenCode preferences, theme, model, provider, formatter, keybinds, MCP servers, or any OpenCode configuration.
---

# Updating OpenCode Settings

This skill guides you through modifying OpenCode configuration files. OpenCode uses JSON config (not VSCode-style settings.json). Use when the user wants to change OpenCode preferences, theme, model, formatter, or other config values.

## Config File Locations

| File           | Path                               | Purpose                             |
| -------------- | ---------------------------------- | ----------------------------------- |
| Main config    | `~/.config/opencode/opencode.json` | Model, provider, MCP, formatter     |
| TUI config     | `~/.config/opencode/tui.json`      | Theme, keybinds, scroll, diff style |
| Project config | `opencode.json` in project root    | Overrides global for this project   |

**Note**: Paths are the same on macOS, Linux, and Windows (`~` expands to user home).

## Before Modifying

1. **Read the existing config file** to understand current configuration
2. **Preserve existing settings** - configs are merged, only add/modify what the user requested
3. **Validate JSON/JSONC** - OpenCode supports comments in config
4. **Check schema**: `opencode.json` uses `$schema: "https://opencode.ai/config.json"`, `tui.json` uses `$schema: "https://opencode.ai/tui.json"`

## Common Settings

### Main Config (opencode.json)

| User Request          | Config Key    | Example                                            |
| --------------------- | ------------- | -------------------------------------------------- |
| Change model          | `model`       | `"model": "minimax/MiniMax-M2.7"`                  |
| Change theme          | (in tui.json) | See TUI section                                    |
| Add/remove MCP server | `mcp`         | `"mcp": { "my-server": { "type": "stdio", ... } }` |
| Code formatter        | `formatter`   | `"formatter": { "prettier": {} }`                  |
| Tool permissions      | `permission`  | `"permission": { "edit": "ask" }`                  |
| Autoupdate            | `autoupdate`  | `"autoupdate": false`                              |

### TUI Config (tui.json)

| User Request    | Config Key     | Example                 |
| --------------- | -------------- | ----------------------- |
| Change theme    | `theme`        | `"theme": "tokyonight"` |
| Custom keybinds | `keybinds`     | `"keybinds": {}`        |
| Scroll speed    | `scroll_speed` | `"scroll_speed": 3`     |
| Diff style      | `diff_style`   | `"diff_style": "auto"`  |

## Workflow

1. Determine which file to modify (opencode.json vs tui.json) based on the setting
2. Read the current config file
3. Add or update the requested key(s), preserve others
4. Write back with proper formatting (2-space indentation)
5. Inform the user the setting has been changed and whether a restart is needed

## Important Notes

1. **Config merging**: OpenCode merges configs from multiple sources. Later configs override earlier ones only for conflicting keys.
2. **Project overrides global**: `opencode.json` in project root overrides `~/.config/opencode/opencode.json`.
3. **JSONC supported**: Comments (`//` and `/* */`) are allowed.
4. **Restart**: Most config changes require restarting OpenCode to take effect.
