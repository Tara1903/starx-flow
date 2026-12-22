# StarX Connect V1 — Publication & Distribution Tracker (`M26` Hardened)

> **Policy:** Zero public submissions executed prior to explicit M26/M27 founder authorization. `₹0` additional expenditure strictly enforced.

| Platform / Channel | Artifact / Path | Local Validation | Cost | Current Stage | Blocker / Next Gate |
|---|---|---|---|---|---|
| Official MCP Registry (`io.github.tara1903/starx-flow`) | `server.json` | JSON valid (`2025-12-11` schema) | `₹0` | `package_validated` | Gated on M27 `/api/mcp` live activation + GitHub OIDC publish |
| Google Antigravity Plugin | `plugins/antigravity/` (`assets/logo.png`) | `agy plugin validate --strict`: **PASS (`0` warnings)** | `₹0` | `package_validated` | Live remote MCP test pending M27 |
| Claude Code / Claude Plugin | `plugins/claude/` (`.claude-plugin/icon.png`) | `claude plugin validate`: **PASS (`0` warnings, `0` advice)** | Paid plan for Portal | `package_validated` (**Portal paused under `₹0`**) | CLI works post-M27; Portal requires paid Claude plan |
| OpenAI / ChatGPT Apps & Codex | `plugins/openai/` + `codex-config.toml` + `.agents/plugins/marketplace.json` | JSON valid, **`marketplace.json` tracked via surgical `.gitignore` negation** | `₹0` | `package_validated` | `codex` CLI unavailable locally; live OAuth test pending M27 |
| VS Code / GitHub Copilot | `plugins/vscode/mcp.json` | JSON valid (zero dedicated extension per `D-C04`) | `₹0` | `package_validated` | Live test pending M27 |
| Cursor | `plugins/cursor/mcp.json` | JSON valid | `₹0` | `package_validated` | Live test pending M27 |
| Windsurf | `plugins/windsurf/mcp_config.json` | JSON valid | `₹0` | `package_validated` | Live test pending M27 |
| Developer TypeScript SDK (`@starx-flow/sdk`) | `packages/developer-sdk/` | Built, `npm pack` tarball installed & verified live against built server | `₹0` | `package_validated` | npm publish deferred until M27 authorization |
| OpenAPI + Tool Manifest | `contracts/connect-v1.openapi.yaml`, `contracts/connect-tools-manifest.v1.jsonl` | Generated (`51` reconciled tools, `additionalProperties: false`) | `₹0` | `implementation_complete` | Ready for developer portal post-M27 |
