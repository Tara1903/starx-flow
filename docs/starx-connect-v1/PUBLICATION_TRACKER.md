# StarX Connect V1 — Publication & Distribution Tracker (`M26`)

> **Policy:** Zero public submissions executed prior to explicit M26/M27 founder authorization. `₹0` additional expenditure strictly enforced.

| Platform / Channel | Artifact / Path | Local Validation | Cost | Current Stage | Blocker / Next Gate |
|---|---|---|---|---|---|
| Official MCP Registry (`io.github.tara1903/starx-flow`) | `server.json` | JSON valid (`2025-12-11` schema) | `₹0` | `package_validated` | Gated on M27 `/api/mcp` live activation + GitHub OIDC publish |
| Google Antigravity Plugin | `plugins/antigravity/` (`assets/logo.png`) | `agy plugin validate --strict`: **PASS (`0` warnings)** | `₹0` | `package_validated` | Gated on M27 live test + partner intake |
| Claude Code / Claude Plugin | `plugins/claude/` (`.claude-plugin/icon.png`) | `claude plugin validate`: **PASS (`0` warnings, `0` advice)** | Paid plan for Portal | `package_validated` (**Portal paused under `₹0`**) | CLI quick connect works post-M27; Directory Portal requires paid Claude plan |
| OpenAI / ChatGPT Apps & Codex | `plugins/openai/` + `codex-config.toml` | JSON valid | `₹0` | `package_built` | Gated on M27 live OAuth + owner identity verification |
| VS Code / GitHub Copilot | `plugins/vscode/mcp.json` | JSON valid (zero dedicated extension per `D-C04`) | `₹0` | `package_validated` | Ready for `.vscode/mcp.json` docs post-M27 |
| Cursor | `plugins/cursor/mcp.json` | JSON valid | `₹0` | `package_validated` | Ready for live test post-M27 |
| Windsurf | `plugins/windsurf/mcp_config.json` | JSON valid | `₹0` | `package_validated` | Ready for live test post-M27 |
| Developer TypeScript SDK (`@starx-flow/sdk`) | `packages/developer-sdk/` | `tsc` exit `0`, uncertain-outcome non-retry tested | `₹0` | `package_validated` | npm publish deferred until M27 authorization |
| OpenAPI + Tool Manifest | `contracts/connect-v1.openapi.yaml`, `contracts/connect-tools-manifest.v1.jsonl` | Generated (`51` real tools) | `₹0` | `implementation_complete` | Ready for developer portal & post-M27 docs |
