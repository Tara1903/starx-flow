# StarX Connect V1 — Task Tracker (`M00`–`M27`)

**Branch:** `feat/starx-connect-v1` (base `e1e2d909a007600ecbc2a50576f816026b3e1300`)  
**Phase Status:** **`M00–M02` Planning Complete — STOPPED before `M03` awaiting founder approval.**

| Milestone | Title | Status | Notes |
|---|---|---|---|
| **M00** | Repository Audit & Planning | **DONE** | Baseline verified (`e1e2d90`, ledger `74`, `/api/mcp=503`, `npm audit=0`); hazards `R-01`–`R-15` logged. |
| **M01** | Official Platform & Standards Research | **DONE** | MCP `2025-11-25`, OAuth 2.1/RFC 9728/CIMD, `io.modelcontextprotocol/ui`, 8 hosts + MCP Registry verified. |
| **M02** | Architecture, Security & API Contracts | **DONE** | 23 docs written, 10 ADRs, 3 additive migrations, 58 reconciled tools, 37 threats, 60 acceptance tests. |
| **M03** | Remote MCP Server (`WebStandardStreamableHTTPServerTransport`) | `AWAITING_APPROVAL` | Stays flag-gated `503` until M27. |
| **M04** | OAuth 2.1 Authorization Infrastructure | `PENDING` | `CONNECT_OAUTH_SIGNING_SECRET`, PKCE `S256`, CIMD/DCR, RT rotation/reuse, revoke. |
| **M05** | Consent UI & 12-Way Permission Model | `PENDING` | `/oauth/consent`, 19 scopes, revocation enforcement. |
| **M06** | Unified External Capability Registry (`58` tools) | `PENDING` | Shared schema generator. |
| **M07** | Unified Tool Gateway Adapter | `PENDING` | Extend `actorType`; Step 14b live check. |
| **M08** | Versioned Developer REST API (`/api/developer/v1/`) | `PENDING` | OpenAPI 3.1 + workspace API keys. |
| **M09** | Agentic Customer Onboarding | `PENDING` | 22-step resumable + `connect_trial_ledger` + fix `GET /api/settings/profile`. |
| **M10** | Full External Business Capability Catalog | `PENDING` | Honest unavailable states for Meta/Tier 2. |
| **M11** | Typed Developer SDK (`packages/developer-sdk`) | `PENDING` | Local build/pack/examples. |
| **M12** | Website Widget Hardening & Coding-Agent Workflows | `PENDING` | Origin CORS, DB rate limit, dedicated guest secret, validator. |
| **M13** | Interactive Connect UI (`packages/connect-ui`) | `PENDING` | `ui://starx-flow/*` + text fallback. |
| **M14** | ChatGPT Integration | `PENDING` | `plugins/openai/` + reviewer kit. |
| **M15** | Codex Integration | `PENDING` | `config.toml` + `SKILL.md` + `marketplace.json`. |
| **M16** | Google Antigravity Integration | `PENDING` | `plugins/antigravity/` + `agy plugin validate --strict`. |
| **M17** | Claude & Claude Code Integrations | `PENDING` | `plugins/claude/` (validate locally; stop before paid portal). |
| **M18** | VS Code & GitHub Copilot Integration | `PENDING` | `.vscode/mcp.json` + `server.json`. |
| **M19** | Cursor, Windsurf & Generic Interop Client | `PENDING` | Configs + in-repo interop test client. |
| **M20** | Customer `/dashboard/connect` | `PENDING` | Inbound vs outbound distinction + sidebar links. |
| **M21** | Command `/command/connect` | `PENDING` | 22 modules + Command mobile drawer fix. |
| **M22** | Public `/docs/connect`, `/support` & Discoverability | `PENDING` | `llms.txt`, `sitemap.ts`, privacy/terms disclosures. |
| **M23** | Marketplace Packaging & Brand PNG Assets | `PENDING` | PNG marks (`128–1024px`), zip archives, manifests. |
| **M24** | Security, Durability, Commercial & Perf Hardening | `PENDING` | Adversarial, concurrency, latency p95 targets. |
| **M25** | Integrated Local Acceptance & Authenticated Playwright UI | `PENDING` | `A01`–`A60`, `S1`–`S10`, full CI gates. |
| **M26** | Migration Preflight & Founder Release Authorization | `STOP_GATE` | Exact SHA-256 hashes, ancestry, recovery plan. |
| **M27** | Authorized Prod Deploy, Activation & Submissions | `BLOCKED_ON_M26` | Transactional `74→77`, GHA deploy, flag-on `/api/mcp`. |
