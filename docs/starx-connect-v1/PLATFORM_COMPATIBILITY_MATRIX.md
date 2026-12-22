# StarX Connect V1 — Platform Compatibility Matrix (M01)

**Updated:** 2026-12-22 (Planning Baseline — zero host integrations marked `Hosted Verified` until M27!)

| Platform | Tier | Transport | Auth / Discovery | UI Ext. (`io.modelcontextprotocol/ui`) | Packaging / Manifest | Skills | Planned Local Target Status (M25) | Public Marketplace / Fee | Current External Blocker |
|---|---|---|---|---|---|---|---|---|---|
| **ChatGPT** | Primary | Streamable HTTP | OAuth 2.1 + PKCE `S256` + PRM + DCR/CIMD | Yes (`_meta.openai/outputTemplate` + MCP Apps bridge) | Root `plugin.json` + `mcp.json` + `.zip` | Yes | `Package Built / Contract-Tested` | OpenAI Universal Plugin Directory (`$0`, ID verification) | OpenAI org/identity verification & portal review |
| **OpenAI Codex** | Primary | Streamable HTTP | OAuth 2.1 + PKCE / Bearer env | Fallback text/JSON | `config.toml` + `.codex-plugin/plugin.json` + `marketplace.json` | Yes (`.agents/skills/*/SKILL.md`) | `Client/Protocol Verified` | OpenAI Universal Plugin Directory (`$0`) | Same as ChatGPT |
| **Google Antigravity** | Primary | Streamable HTTP (`serverUrl`) | Native OAuth 2.1 + PKCE `S256` + PRM | Yes (inline/sidecar MCP Apps) | `plugin.json` + `skills/` + `.agents/mcp_config.json` | Yes (`SKILL.md`) | `Client Verified` (via `agy plugin validate --strict` + real test) | Antigravity Partner Catalog (`$0`, GitHub repo) | Publisher intake & catalog review |
| **Claude Code** | Primary | Streamable HTTP | OAuth 2.1 + PKCE + PRM | Text/JSON fallback | `.claude-plugin/plugin.json` + `skills/` | Yes (`SKILL.md`) | `Package Validated / Protocol Verified` | Claude Directory (`claude.ai/directory/manage`) | **Paid Claude plan (Pro/Team/Ent) required for portal submission (`₹0` stop!)** |
| **Claude (Web/Desktop)** | Secondary | Streamable HTTP | OAuth 2.1 + PKCE + PRM | Yes (`io.modelcontextprotocol/ui`) | Remote MCP connector | Via plugin | `Contract-Tested` | Claude Directory | Same paid Claude plan portal requirement |
| **VS Code / Copilot** | Secondary | Streamable HTTP (`type: "http"`) | OAuth 2.1 browser flow / prompt input | Yes (`io.modelcontextprotocol/ui`) | `.vscode/mcp.json` + MCP Registry `server.json` | N/A (instructions) | `Protocol Verified` | Official MCP Registry (`$0`, GitHub/DNS verify) | None for config; GitHub/DNS auth at M27 |
| **Cursor** | Secondary | Streamable HTTP (`url`) | OAuth 2.1 + PKCE / Bearer env | Text/JSON fallback | `.cursor/mcp.json` | Rules snippet | `Protocol Verified` | MCP Registry / `mcp.so` (`$0`) | Community directory moderation |
| **Windsurf** | Secondary | Streamable HTTP (`serverUrl`) | OAuth 2.1 + PKCE / Bearer env | Text/JSON fallback | `mcp_config.json` | Rules snippet | `Protocol Verified` | MCP Registry / community dirs (`$0`) | Community directory moderation |
| **Generic MCP Client** | Secondary | Streamable HTTP (`POST`) | OAuth 2.1 + PKCE / Bearer | Text/JSON fallback | Standard MCP endpoint + `server.json` | N/A | `Protocol Verified` (in-repo interop client) | Official MCP Registry (`$0`) | None |
| **Developer REST + SDK** | Secondary | HTTPS JSON (`REST`) | OAuth AT or `sxf_dev_*` API key | N/A | OpenAPI 3.1 + `@starx-flow/sdk` (TS/JS) | N/A | `Locally Verified` | npm (free org/user, owner approval required) | npm namespace ownership & approval |

**Classification Legend:** `Hosted Verified` · `Client Verified` · `Protocol Verified` · `Contract-Tested` · `Externally Blocked` · `Unsupported`.  
**Strict Rule:** Never classify a local mock or Antigravity-as-dev-agent session as `Client Verified` for external hosts!
