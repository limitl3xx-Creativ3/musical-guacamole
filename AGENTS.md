# ApolloT3ch.inc — ODD-VANTAGE

AI-powered sports intelligence and prediction platform.
Central development workspace: Android + Termux (ARM64, native — no proot/Ubuntu/AWS).

## Environment (Termux-native)
- Runtime: Node.js 24 LTS (`v24.22.3`, arm64), Bun `1.4.5`, npm `12.2.3`
- VCS: Git `2.56.1`
- Agent framework: OpenCode `v2.2.7` (curl-installer bundle, preserved as-is)
- Package manager: **Bun** preferred (`bun install`, `bun run`). Node/npm available as fallback.
- Temp: `/data/data/com.termux/files/usr/tmp` (pre-approved)

## Project layout
```
odd-vantage/
  AGENTS.md                 # this file
  .opencode/
    project-instructions.md # OpenCode project-level agent instructions
  package.json              # Bun manifest, Node 24 target
  bun.lockb                 # Bun lockfile (commit it)
  src/                      # application source
  tests/                    # test suite
  mcp/                      # local MCP tooling (see MCP section)
```

## Conventions
- Keep all operations local to Termux. No AWS, no Ubuntu/proot, no remote infra.
- Do not delete, overwrite, or reinstall existing tools without explicit approval.
- Preserve OpenCode credentials/sessions under `~/.config/opencode/` and `~/.local/state/opencode/`.
- Bun is the default runner; use `bun run <script>` from `package.json`.
- Commit `bun.lockb`; do not commit `node_modules/`.
- Node 24 LTS is the target runtime — avoid features gated behind Node 26+.

## MCP
- MCP integration support is prepared but **no servers are registered**.
- See `~/.opencode/mcp.json` (skeleton, empty servers map). Register only verified servers.

## Safety
- Destructive operations require explicit approval before execution.
- This is the central development workspace for ApolloT3ch.inc — do not relocate or repurpose without notice.