# StarX Connect V1 — Official Platform & Standard Research (M01)

**Verified Date:** 2026-12-22  
**Research Method:** Live web searches against current official protocol, SDK, and vendor documentation.  
**Policy:** Zero invented manifest formats, zero fabricated approvals, zero implied automatic recommendations.

---

## 1. Core Standards

### 1.1 Model Context Protocol (MCP) — Transport & Authorization (`2025-11-25` / 2026 updates)
- **Primary Remote Transport:** **Streamable HTTP** (supersedes legacy HTTP+SSE). On Vercel serverless, `@modelcontextprotocol/sdk@1.32.3` exposes `WebStandardStreamableHTTPServerTransport` in stateless mode (`sessionIdGenerator: undefined`, `enableJsonResponse: true`).
- **OAuth 2.1 Role Alignment:** MCP server = Resource Server; AI host = OAuth 2.1 Client. Mandatory **PKCE `S256`**, **RFC 8707 Resource Indicators** (`resource` bound to canonical `https://starx-flow.runs-on.dev/api/mcp` preventing token passthrough / confused deputy).
- **Discovery (RFC 9728):** Unauthenticated requests return `401` + `WWW-Authenticate: Bearer resource_metadata="https://starx-flow.runs-on.dev/.well-known/oauth-protected-resource"`. PRM points to RFC 8414 Authorization Server Metadata (`/.well-known/oauth-authorization-server`).
- **Client Identification:** **CIMD** (OAuth Client ID Metadata Documents — client uses an HTTPS URL it controls as `client_id`!) is the preferred open ecosystem mechanism alongside DCR (RFC 7591) fallback and pre-registered clients.
- **Official Sources:**
  - MCP Authorization Spec: https://modelcontextprotocol.io/specification/draft/basic/authorization (redirected via search grounding)
  - MCP Registry: https://registry.modelcontextprotocol.io (`server.json`, `mcp-publisher` CLI, DNS/HTTP or GitHub OIDC namespace verification; schema `https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json`)

### 1.2 MCP Apps UI Extension (`io.modelcontextprotocol/ui`)
- **Extension ID:** `io.modelcontextprotocol/ui` (unifies MCP-UI & OpenAI Apps SDK patterns). Optional, backwards-compatible, negotiated during `initialize`.
- **Mechanism:** Tools link `_meta.ui.resourceUri` → `ui://starx-flow/<widget>` served as `text/html;profile=mcp-app` inside sandboxed host iframes, communicating via **JSON-RPC over `postMessage`**, declaring `csp` and device permissions via `_meta.ui`.
- **SDK Package:** `@modelcontextprotocol/ext-apps` (optional; or emit spec-compliant JSON-RPC/HTML without adding bloat).
- **Host Support:** Reported across Claude/Claude Desktop, VS Code GitHub Copilot, Microsoft 365 Copilot, Goose, Postman, MCPJam. Non-UI hosts receive full structured JSON + text fallback!

---

## 2. Primary Platforms

### 2.1 ChatGPT (Apps SDK / MCP Connectors & Universal Plugin Directory)
- **Integration Mechanism:** Remote MCP Server (`Streamable HTTP`) + OAuth 2.1 + optional UI widgets (`_meta.openai/outputTemplate` / `io.modelcontextprotocol/ui` iframe with `window.openai` postMessage bridge) + unified `plugin.json` manifest (root or `.codex-plugin/plugin.json`, `extensions.com.openai`).
- **Auth & Discovery:** OAuth 2.1 / OIDC with PKCE + PRM (`/.well-known/oauth-protected-resource`); DCR or pre-registered client; host does **not** manage refresh vault automatically if refresh fails — server must return clear `401` re-auth challenge.
- **Packaging & Distribution:** `.zip` archive (`plugin.json`, `mcp.json`, `skills/`, `assets/`) uploaded on `developers.openai.com` Plugins dashboard; team/repo index uses `.agents/plugins/marketplace.json`.
- **Review & Eligibility:** Requires OpenAI Platform **individual or verified business identity** (unverified names rejected), `api.apps.write` / `api.apps.read` permissions, narrow predictable workflows, privacy policy URL, policy compliance. Once approved, live MCP server updates propagate automatically; manifest/skill edits require ZIP resubmit.
- **Cost / Geo:** Free developer submission; standard OpenAI supported regions. No guarantee of featured placement or automatic recommendation.

### 2.2 OpenAI Codex (CLI, IDE Extension, Desktop)
- **Integration Mechanism:** Remote MCP via `~/.codex/config.toml` (`codex mcp add starx-flow --url https://starx-flow.runs-on.dev/api/mcp`) + `AGENTS.md` + Agent Skills (`SKILL.md` in `.agents/skills/`, `$REPO_ROOT/.agents/skills/`, `$HOME/.agents/skills/`, `/etc/codex/skills`) + Plugins (`.codex-plugin/plugin.json` / root `plugin.json` + `.agents/plugins/marketplace.json`).
- **Auth & Discovery:** OAuth 2.1 browser flow triggered automatically via PRM/401, or env-var Bearer token.
- **Distribution:** Direct CLI/repo install, team `marketplace.json`, or shared OpenAI universal plugin directory (same portal & verification as ChatGPT).

### 2.3 Google Antigravity
- **Integration Mechanism:** Remote Streamable HTTP MCP via `serverUrl` in `~/.gemini/config/mcp_config.json` (global) or `.agents/mcp_config.json` (workspace) — **note:** legacy HTTP+SSE is NOT supported! Native **OAuth 2.0/2.1 + PKCE `S256`** with automatic PRM discovery.
- **Plugin Format:** `plugin.json` (or `.antigravity-plugin/plugin.json`, `$schema: https://antigravity.google/schemas/v1/plugin.json`) bundling Skills (`skills/*/SKILL.md`), MCP servers, subagents, rules, lifecycle hooks, and optional MCP Apps sidecar/inline UI (`SEP-1865` / `io.modelcontextprotocol/ui`).
- **Validation & Testing:** `agy plugin validate --strict ./plugins/antigravity` and `agy plugin install ./plugins/antigravity`.
- **Distribution:** Partner catalog (`antigravity-plugins-partners`) via version-controlled public GitHub repo + strict validation + `README`/`INSTALL.md` + Antigravity Publisher Portal intake.

### 2.4 Anthropic Claude & Claude Code
- **Integration Mechanism:**
  - **Claude.ai / Desktop / Cowork:** Remote MCP Connectors (HTTPS Streamable HTTP + OAuth 2.1) + `io.modelcontextprotocol/ui` inline UI.
  - **Claude Code:** Plugins (`.claude-plugin/plugin.json`) bundling `SKILL.md`, subagents, commands, hooks, and remote MCP server config; custom marketplaces via `/plugin marketplace add`.
- **Validation & Submission:** `claude plugin validate ./plugins/claude`. Unified **Claude Directory (`claude.ai/directory`)** via self-serve Developer Portal (**`claude.ai/directory/manage`**). Older community PR repos (`claude-community`) are deprecated!
- **Eligibility & Cost Caveat:** Self-serve portal submission requires a **paid Claude plan (Pro, Team, or Enterprise)** + connected GitHub account (repo can be private during validation, must be public when live). **Due to `₹0` expenditure cap, we deliver validated package + GitHub repo ready for submission and STOP before any paid plan upgrade!**

---

## 3. Secondary Platforms

### 3.1 Visual Studio Code & GitHub Copilot
- **Integration Mechanism:** `.vscode/mcp.json` (or global MCP config) with `"type": "http"`, `"url": "https://starx-flow.runs-on.dev/api/mcp"`, optional `"oauth": { "callbackPort": 8790 }` or `${input:token-input}` prompt.
- **UI & Auth:** Native browser OAuth handshake triggered from `MCP: List Servers` → `Start Server`, plus `io.modelcontextprotocol/ui` support.
- **Extension vs Config:** Dedicated VS Code extension is **NOT required** — MCP configuration + official MCP Registry listing (`@mcp` search in Extensions sidebar!) delivers full capability with zero maintenance bloat.
- **Publisher Verification:** GitHub account verification or DNS domain verification via official MCP Registry (`registry.modelcontextprotocol.io`). Enterprise orgs enforce allowlists.

### 3.2 Cursor
- **Integration Mechanism:** `~/.cursor/mcp.json` (global) or `<project>/.cursor/mcp.json` (project) using `"url": "https://starx-flow.runs-on.dev/api/mcp"` (Streamable HTTP + OAuth 2.1 automatic browser flow; optional Bearer `${env:...}` header).
- **Distribution:** Direct JSON snippet / deeplink + directory listings (e.g., official MCP Registry / `mcp.so`). No mandatory paid store fee.

### 3.3 Windsurf (Codeium)
- **Integration Mechanism:** `~/.codeium/windsurf/mcp_config.json` (macOS/Linux) or `%APPDATA%\codeium\windsurf\mcp_config.json` (Windows) using `"serverUrl": "https://starx-flow.runs-on.dev/api/mcp"` (also accepts `"url"`).
- **Auth:** Automatic OAuth 2.1 PKCE browser flow on `401` + PRM discovery, cached/auto-refreshed in Cascade.
- **Distribution:** Config snippet + official MCP Registry / community directories.

### 3.4 Official MCP Registry (`registry.modelcontextprotocol.io`)
- **Format:** `server.json` with `"remotes": [{"type": "streamable-http", "url": "https://starx-flow.runs-on.dev/api/mcp"}]`.
- **Namespace:** `io.github.tara1903/starx-flow` (GitHub OAuth / OIDC verified!) OR reverse-DNS `dev.runs-on.starx-flow/connect` (DNS/HTTP verified!). Note: `npm` `mcpName` cross-check needed only if publishing an npm package.
- **Tooling:** `mcp-publisher init` → `validate` → `login github` → `publish` (free, automated via GitHub Actions OIDC).

## 4. Reference Links Recorded (2026-12-22)
- Official MCP Specs & Registry: `https://modelcontextprotocol.io/`, `https://registry.modelcontextprotocol.io/`
- OpenAI Developers / Plugins: `https://developers.openai.com/`, `https://platform.openai.com/`
- Google Antigravity Docs: `https://antigravity.google/`
- Anthropic Claude Directory & Portal: `https://claude.ai/directory`, `https://claude.ai/directory/manage`
- VS Code MCP Docs: `https://code.visualstudio.com/docs/copilot/customization/mcp-servers`
- Cursor MCP Docs: `https://docs.cursor.com/context/model-context-protocol`
- Note: Search results delivered via Vertex AI grounding redirect URLs resolve to the canonical domains above; verify live portal URLs directly right before any M27 submission.
