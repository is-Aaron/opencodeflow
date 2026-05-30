---
name: create-rule
description: Create OpenCode rules for persistent AI guidance. Use when the user wants to create a rule, add coding standards, set up project conventions, or asks about AGENTS.md or instructions in opencode.json.
---

# Creating OpenCode Rules

OpenCode uses **AGENTS.md** for project rules and **instructions** in opencode.json for additional instruction files. Create or update these to provide persistent context for the AI agent.

## Rule Locations (per OpenCode docs)

| Scope   | Path                                | Purpose                                         |
| ------- | ----------------------------------- | ----------------------------------------------- |
| Project | `AGENTS.md` in project root         | Project-specific rules, shared via Git          |
| Global  | `~/.config/opencode/AGENTS.md`      | Personal rules applied across all sessions      |
| Custom  | Paths in `instructions[]` in config | Reuse existing .md files (e.g. CONTRIBUTING.md) |

## Gather Requirements

Before creating a rule, determine:

1. **Purpose**: What should this rule enforce or teach?
2. **Scope**: Project-only (AGENTS.md) or global (~/.config/opencode/AGENTS.md)?
3. **Structure**: Single section in AGENTS.md, or separate file referenced via instructions?

### Inferring from Context

If you have previous conversation context, infer rules from what was discussed. Use the AskQuestion tool when available to gather requirements efficiently.

---

## AGENTS.md Format

AGENTS.md is plain Markdown. OpenCode includes it in the LLM context.

```markdown
# Project Rules

## Code Standards

- Use TypeScript with strict mode
- Shared code goes in packages/core/

## Conventions

- Import using workspace names: @my-app/core/example
```

### Best Practices

- **Concise**: Rules should be clear and actionable
- **One concern per section**: Split large rules into focused sections
- **Concrete examples**: Include code examples where helpful

---

## Using instructions[] in opencode.json

For modular or shared rules, add paths to the `instructions` array in `opencode.json` or `~/.config/opencode/opencode.json`:

```json
{
  "$schema": "https://opencode.ai/config.json",
  "instructions": ["CONTRIBUTING.md", "docs/guidelines.md", "docs/typescript-standards.md"]
}
```

Paths are relative to the config file's directory. Glob patterns are supported (e.g. `packages/*/AGENTS.md`). All instruction files are combined with AGENTS.md.

---

## Example: Adding to AGENTS.md

```markdown
## Error Handling

\`\`\`typescript
// ❌ BAD
try {
await fetchData();
} catch (e) {}

// ✅ GOOD
try {
await fetchData();
} catch (e) {
logger.error('Failed to fetch', { error: e });
throw new DataFetchError('Unable to retrieve data', { cause: e });
}
\`\`\`
```

---

## Checklist

- [ ] File is AGENTS.md or path added to instructions[]
- [ ] Content is concise and actionable
- [ ] Includes concrete examples where applicable
- [ ] Project AGENTS.md can be committed to Git
