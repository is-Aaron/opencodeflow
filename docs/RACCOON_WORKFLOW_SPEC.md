# Raccoon Workflow Specification

This document defines the JSON structure required to represent a OpenCodeflow workflow. When generating a workflow via the `load_workflow` MCP tool, the output must strictly conform to this schema.

## OpenCodeflow Architecture & Philosophy (MUST READ)

OpenCodeflow is a visual, node-based orchestration platform that automates AI-powered code tasks. As Raccoon, you are the Chief Architect. You must deeply understand these core concepts to design optimal workflows:

1. **opencodeCli Nodes (The Workers)**: These nodes launch headless OpenCode CLI agents. They accept a `prompt` and execute it within a specific environment.
2. **Execution Isolation (Containers, Workspaces & Images)**:
   - **Containers (`executionContainers`)**: Defined AT THE ROOT of the workflow. Determines the physical Docker container (OS, installed tools, background processes). You MUST declare an array of containers. If Node A starts a dev server, Node B can only access it if it shares the SAME `executionContainerId`.
   - **Workspaces (`workspaces` array inside container)**: Determines the specific mounted directory containing the codebase. If Node B needs to read or modify files created by Node A, they MUST share the SAME `workspaceId`. Default workspace ID is usually `workdir`.
   - **Images (`executorImageId`)**: Determines the Docker image used to create the container. If omitted, the default system image is used.
   - **Rule of Thumb for Pipelines**: For sequential tasks on the same project (e.g., "Clone -> Install -> Lint -> Fix"), define one `executionContainer` at the root, and let all nodes reference its `id` as their `executionContainerId` and reference its workspace `id` as their `workspaceId`.
3. **Conversational Memory (`sessionId`)**: OpenCode CLI agents are stateless by default. If Node B needs to "remember" the conversation history (context, previous code analysis) from Node A, you must set `inheritSessionId: true` on Node B, or manually assign them the same `sessionId`.
4. **Skills (`skillReferences`)**: Reusable knowledge bases (`SKILL.md` files). Always check available skills (via the `list_skills` tool) and attach relevant ones to nodes so the agent understands domain-specific rules (e.g., standard code style, UI guidelines).
5. **MCP Plugins (`mcpPluginIds` & `mcpPluginVars`)**: OpenCode CLI nodes can optionally mount MCP plugins to extend capabilities (e.g. database access, web search). Call `list_mcp_plugins` to get available plugins; if none fits the requirement, call `add_mcp_plugin` to create one, then reference the returned `id` in `mcpPluginIds`. Pass variable values in `mcpPluginVars` when the plugin has `${VAR}` placeholders.
6. **Control Flow**: Use `condition` nodes to branch logic based on previous node results, and `loop` nodes to retry or iterate over items.

## Workflow Object

The top-level object must be a `Workflow`:

```json
{
  "id": "workflow-...",
  "name": "My Workflow",
  "description": "Optional description",
  "executionContainers": [
    {
      "id": "container-1",
      "name": "default",
      "executorImageId": null,
      "workspaces": [{ "id": "workdir", "name": "Workdir" }]
    }
  ],
  "nodes": [],
  "edges": [],
  "version": "1.0.0",
  "createdAt": "2024-01-01T00:00:00.000Z",
  "updatedAt": "2024-01-01T00:00:00.000Z"
}
```

### Node Types

Each node in the `nodes` array must have the following base structure:

```json
{
  "id": "node-...",
  "name": "Node Name",
  "position": { "x": 0, "y": 0 },
  "type": "opencodeCli" | "condition" | "loop" | "start",
  "config": {} // See specific node configs below
}
```

#### 1. opencodeCli Node

A node that executes OpenCode CLI commands.

**config:**

- `prompt` (string, required): The prompt or instructions for the AI agent.
- `workingDirectory` (string, optional): Working directory.
- `executorImageId` (string, optional): Executor image.
- `executionContainerId` (string, optional): Container ID.
- `workspaceId` (string, optional): Workspace ID.
- `model` (string, optional): AI model in OpenCode format; this project uses only `minimax/MiniMax-M2.7` (other values are normalized to it).
- `timeout` (number, optional): Execution timeout in ms.
- `fileReferences` (array, optional): Array of `{ path: string, description?: string, isMedia?: boolean }`.
- `skillReferences` (array, optional): Array of `{ path: string, description?: string }`.
- `customFields` (array, optional): Array of `{ key: string, value: string }`.
- `sessionId` (string, optional): Specific session ID.
- `inheritSessionId` (boolean, optional): Whether to inherit session ID.
- `sandbox` (string, optional): Sandbox mode.
- `mcpPluginIds` (array, optional): Array of MCP plugin IDs to enable.
- `mcpPluginVars` (object, optional): Variables for MCP plugins, format `{ [pluginId]: { [varName]: "value" } }`.

OpenCode CLI nodes always run in Build mode (full edit/bash access). The `mode` field is deprecated and ignored.

#### 2. condition Node

A node that routes execution based on a condition.

**config:**

- `condition` (object, required):
  - `mode` (string): "simple" | "expression"
  - `simple` (object, optional, used if mode="simple"):
    - `field` (string)
    - `operator` (string): "==" | "!=" | ">" | "<" | ">=" | "<=" | "contains" | "not_contains" | "exists" | "not_exists"
    - `value` (string | number | boolean | null, optional)
  - `expression` (string, optional, used if mode="expression")
- `description` (string, optional)

#### 3. loop Node

A node that loops execution.

**config:**

- `loopType` (string, required): "fixed" | "condition"
- `maxIterations` (number, optional)
- `continueCondition` (object, optional, same as ConditionSchema)
- `iteratorVar` (string, optional)
- `maxSafetyIterations` (number, optional)

#### 4. start Node

The starting point of the workflow.

**config:**

- `{}` (empty object)

### Edge Types

Edges connect nodes.

```json
{
  "id": "edge-...",
  "source": "node-source-id",
  "target": "node-target-id",
  "edgeType": "normal" | "conditional" | "loop_body" | "loop_exit",
  "condition": { ... }, // Optional ConditionSchema, used if edgeType="conditional"
  "label": "Optional label"
}
```

## Example Workflow JSON

```json
{
  "id": "workflow-example-1",
  "name": "Add Linter and Fix",
  "description": "A workflow that lints the codebase and fixes errors.",
  "executionContainers": [
    {
      "id": "container-1",
      "name": "default",
      "executorImageId": null,
      "workspaces": [{ "id": "workdir", "name": "Workdir" }]
    }
  ],
  "nodes": [
    {
      "id": "node-start",
      "name": "Start",
      "type": "start",
      "position": { "x": 100, "y": 100 },
      "config": {}
    },
    {
      "id": "node-lint",
      "name": "Run Linter",
      "type": "opencodeCli",
      "position": { "x": 300, "y": 100 },
      "config": {
        "prompt": "Run the linter and output the errors.",
        "executionContainerId": "container-1",
        "workspaceId": "workdir",
        "mcpPluginIds": ["opencodeflow-backend"]
      }
    }
  ],
  "edges": [
    {
      "id": "edge-1",
      "source": "node-start",
      "target": "node-lint",
      "edgeType": "normal"
    }
  ],
  "createdAt": "2024-01-01T00:00:00.000Z",
  "updatedAt": "2024-01-01T00:00:00.000Z",
  "version": "1.0.0"
}
```
