# OpenCode Project Instructions — ODD-VANTAGE

ApolloT3ch.inc AI-powered sports intelligence and prediction platform.
Termux-native Android ARM64 workspace.

## Runtime contract
- Node.js 24 LTS (arm64), Bun 1.4.5, npm 12.2.3
- Prefer Bun for installs/scripts: `bun install`, `bun run <script>`
- Target Node 24 APIs only; avoid Node 26+-specific features

## Workspace rules
- All operations local to Termux. No AWS, Ubuntu/proot, or remote infrastructure.
- Preserve OpenCode auth/session state: `~/.config/opencode/`, `~/.local/state/opencode/`, `~/.local/share/opencode/`
- Do not modify, delete, or reinstall tools without explicit approval
- Commit `bun.lockb`; ignore `node_modules/`, `.bun/install/cache`

## MCP
- MCP support prepared at `~/.opencode/mcp.json`
- No servers registered. Register only verified servers; do not add unverified MCP endpoints.

## Project priority
ODD-VANTAGE — sports intelligence and prediction platform.