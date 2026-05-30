---
name: migrate-to-skills
description: Convert OpenCode commands (.opencode/commands/*.md, ~/.config/opencode/commands/*.md) to Agent Skills format (.opencode/skills/). Use when the user wants to migrate commands to skills or consolidate commands into the skills directory.
disable-model-invocation: true
---

# Migrate OpenCode Commands to Skills

Convert OpenCode custom commands to Agent Skills format. OpenCode commands are markdown files with frontmatter; skills use a similar structure but with different frontmatter fields.

**CRITICAL: Preserve the exact body/template content. Do not modify, reformat, or "improve" it - copy verbatim.**

## Locations (per OpenCode docs)

| Level   | Source                                         | Destination                  |
| ------- | ---------------------------------------------- | ---------------------------- |
| Project | `{workspaceFolder}/**/.opencode/commands/*.md` | `.opencode/skills/`          |
| User    | `~/.config/opencode/commands/*.md`             | `~/.config/opencode/skills/` |

**Note:** OpenCode does not have a `.opencode/rules/` directory. Rules use AGENTS.md and instructions[]. This skill only migrates commands → skills.

## OpenCode Command Format

Commands have frontmatter (`description`, `agent`, `model`) and a body (the prompt template):

```markdown
---
description: Run tests with coverage
agent: build
model: minimax/MiniMax-M2.7
---

Run the full test suite with coverage report and show any failures.
Focus on the failing tests and suggest fixes.
```

## Conversion: Command .md → Skill SKILL.md

```markdown
# Before: .opencode/commands/test.md

---

description: Run tests with coverage
agent: build

---

Run the full test suite...
```

```markdown
# After: .opencode/skills/test/SKILL.md

---

name: test
description: Run tests with coverage

---

Run the full test suite...
```

Changes: Use `name` (from filename), keep `description` from frontmatter, drop `agent`/`model` (skill-specific), keep body exactly.

## Workflow

### If you have the Task tool

1. [ ] Create skills directories if needed (`.opencode/skills/` for project, `~/.config/opencode/skills/` for user)
2. Dispatch two subagents for project commands (`{workspaceFolder}/**/.opencode/commands/*.md`) and user commands (`~/.config/opencode/commands/*.md`)
3. Each subagent: find files → read → create skill preserving body exactly → delete original
4. Wait and summarize. Tell user they can ask to undo.
5. If user asks to undo: reverse the migration (recreate command from skill content, delete skill).

### If you don't have the Task tool

1. [ ] Create skills directories if needed
2. [ ] Find command files in project (`**/.opencode/commands/*.md`) and user (`~/.config/opencode/commands/*.md`) directories
3. [ ] For each: read → create skill at matching destination (project→`.opencode/skills/{name}/SKILL.md`, user→`~/.config/opencode/skills/{name}/SKILL.md`) with `name`, `description`, exact body
4. [ ] Delete originals
5. [ ] Summarize. Tell user they can ask to undo.
6. [ ] If user asks to undo: recreate each command file from the skill (frontmatter from skill `name`/`description` + `agent`/`model` if known, body from skill), then delete the skill file.

## Notes

- `name` must match directory name; 1-64 chars; lowercase alphanumeric with single hyphens; `SKILL.md` must be all caps (per OpenCode skills doc)
- `description` is required for skill discovery
- Preserve body content character-for-character
- Optionally delete originals after verifying migration works
