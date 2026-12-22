# StarX Connect V1 — M00–M02 Planning Report (Final Acceptance Pending Implementation)

> [!IMPORTANT]
> **Status:** `PLANNING_ONLY_M00_M02_AWAITING_FOUNDER_APPROVAL`  
> **No implementation code, database migrations, production deploys, `/api/mcp` activation, or marketplace submissions have been executed.**  
> **Final acceptance score:** Not yet scored (`M00–M02` complete; target `9.7/10` upon `M25–M27` verified evidence, never `10/10`).  
> **Additional expenditure:** **`₹0`**.

See the complete planning package in this directory:
- [REPOSITORY_AUDIT.md](./REPOSITORY_AUDIT.md) — verified live baseline, 16 reusable components, 15 concrete hazards/gaps (`R-01`–`R-15`), Phase 4 carry-forwards.
- [PLATFORM_RESEARCH.md](./PLATFORM_RESEARCH.md) & [PLATFORM_COMPATIBILITY_MATRIX.md](./PLATFORM_COMPATIBILITY_MATRIX.md) — official 2025–2026 MCP (`2025-11-25`, OAuth 2.1, RFC 9728, CIMD, Streamable HTTP, `io.modelcontextprotocol/ui`), ChatGPT, Codex, Antigravity, Claude/Claude Code, VS Code/Copilot, Cursor, Windsurf, and MCP Registry findings.
- [ARCHITECTURE.md](./ARCHITECTURE.md) & [ARCHITECTURE_DECISIONS.md](./ARCHITECTURE_DECISIONS.md) — 10 ADRs, 23 logical components mapped to repo paths, kill switches.
- [MCP_PROTOCOL_CONTRACT.md](./MCP_PROTOCOL_CONTRACT.md), [OAUTH_SECURITY_MODEL.md](./OAUTH_SECURITY_MODEL.md), [DEVELOPER_API_CONTRACT.md](./DEVELOPER_API_CONTRACT.md), [DATA_AND_API_CONTRACTS.md](./DATA_AND_API_CONTRACTS.md), [TOOL_CAPABILITY_CATALOG.md](./TOOL_CAPABILITY_CATALOG.md) (`58` reconciled tools), [SECURITY_THREAT_MODEL.md](./SECURITY_THREAT_MODEL.md) (`37` threats), [COMMERCIAL_RESOURCE_POLICY.md](./COMMERCIAL_RESOURCE_POLICY.md).
- [IMPLEMENTATION_PLAN.md](./IMPLEMENTATION_PLAN.md), [REQUIREMENTS_TRACEABILITY_MATRIX.md](./REQUIREMENTS_TRACEABILITY_MATRIX.md), [ACCEPTANCE_MATRIX.md](./ACCEPTANCE_MATRIX.md) (`A01`–`A60` + `S1`–`S10`), [MARKETPLACE_REQUIREMENTS.md](./MARKETPLACE_REQUIREMENTS.md), [PUBLICATION_TRACKER.md](./PUBLICATION_TRACKER.md), [RELEASE_RUNBOOK.md](./RELEASE_RUNBOOK.md).

### Decisions Requiring Founder Approval Before M03
1. **D-C01 (Stateless MCP + Existing SDK):** Approve `WebStandardStreamableHTTPServerTransport` (`@modelcontextprotocol/sdk@1.32.3`, stateless JSON-response mode) on `/api/mcp` behind `CONNECT_MCP_ENABLED` (kept `503` until M27).
2. **D-C02 (Dedicated Connect OAuth 2.1 AS + Secrets):** Approve building `src/lib/connect/oauthServer.ts` (replacing Sales coupling on `/.well-known/*`, keeping Sales Ops paused), forbidding wildcard redirects, adding CIMD + strict DCR + `/oauth/consent` + 15m AT / rotating 30d RT reuse detection, and provisioning dedicated `CONNECT_OAUTH_SIGNING_SECRET` + `WEB_CHAT_SESSION_SECRET` before M27.
3. **D-C03 (3 Additive Migrations `74 → 77`):** Approve schema design (`connect_oauth_*`, `connect_security_events`, `connect_trial_ledger`, `connect_onboarding_sessions`, `developer_api_keys` additive columns, `connect_rate_limit_buckets`, `connect_usage_attribution`, `connect_acquisition_events`, `connect_publication_records`) for local implementation/replay (hosted apply separately gated at M26!).
4. **D-C04 (Zero-Cost Marketplace Strategy — `₹0`):** Approve skipping a dedicated VS Code extension (using `.vscode/mcp.json` + free Official MCP Registry) and building/validating the Claude Code plugin locally while **holding portal submission** (Anthropic's self-serve portal requires a paid Claude plan).
5. **D-C05 (Scope Adjustments / Hygiene Fixes):** Approve fixing `GET /api/settings/profile` (read-only bug R-07), widget origin-allowlist CORS hardening (R-08), `src/proxy.ts` coverage (R-12), and missing `/dashboard/workforce` + Command mobile nav links (R-13) inside Connect V1.
6. **D-C06 (Autonomous M03–M25 Execution):** Authorize autonomous implementation from `M03` through `M25` (stopping cleanly at `M26` before any hosted migration, `main` push, `/api/mcp` activation, or external portal submission).
