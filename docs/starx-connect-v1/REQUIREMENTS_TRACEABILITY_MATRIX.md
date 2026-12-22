# StarX Connect V1 — Requirements Traceability Matrix (M02)

**Status:** Planning Complete (`M00–M02`) — Implementation Pending Founder Approval.

| Spec Sec. | Requirement | Target Artifact / Route | Milestone | Status |
|---|---|---|---|---|
| 5–6 | Repo audit, branch `feat/starx-connect-v1` from `e1e2d90`, 23 docs | `docs/starx-connect-v1/*`, `execution-state.json` | M00–M02 | **COMPLETE** |
| 7 | Official platform & MCP standards research | `PLATFORM_RESEARCH.md`, `PLATFORM_COMPATIBILITY_MATRIX.md` | M01 | **COMPLETE** |
| 8 | Shared Connect architecture (zero microservices) | `ARCHITECTURE.md`, `ARCHITECTURE_DECISIONS.md` | M02 | **COMPLETE** |
| 9 | Stateless remote MCP server (`WebStandardStreamableHTTPServerTransport`) | `src/app/api/mcp/route.ts` | M03 | Pending Approval |
| 10 | OAuth 2.1, PKCE `S256`, PRM, AS metadata, CIMD/DCR, RT rotation/reuse, revoke | `src/lib/connect/oauthServer.ts`, `/api/connect/oauth/*`, `/.well-known/*` | M04 | Pending Approval |
| 11 | Consent UI, 19 scopes, 12-way intersection, revocation | `src/app/oauth/consent/page.tsx`, `src/lib/connect/authContext.ts` | M05 | Pending Approval |
| 12 | Canonical capability registry (58 tools, shared JSON Schema) | `src/lib/connect/toolCatalog.ts` | M06 | Pending Approval |
| 13 | Unified Tool Gateway adapter (`executeCapability`) | `src/lib/connect/gatewayAdapter.ts`, `src/lib/autopilot/types.ts` | M07 | Pending Approval |
| 14 | Versioned Developer REST API `/api/developer/v1/` + OpenAPI 3.1 | `src/app/api/developer/v1/**`, `contracts/connect-v1.openapi.yaml` | M08 | Pending Approval |
| 15 | Agentic 22-step customer onboarding + trial ledger | `src/lib/connect/onboarding.ts`, `/api/onboarding/*`, `connect_trial_ledger` | M09 | Pending Approval |
| 16 | External business capability catalog (honest unavailable states) | `src/lib/connect/tools/*` | M10 | Pending Approval |
| 17 | Typed TypeScript SDK (`@starx-flow/sdk`) + examples | `packages/developer-sdk/` | M11 | Pending Approval |
| 18 | Website widget hardening & coding-agent workflows | `/api/chat*`, `guestSession.ts`, `/api/developer/v1/widget/validate` | M12 | Pending Approval |
| 19 | Interactive MCP Apps UI (`io.modelcontextprotocol/ui`) + text fallback | `packages/connect-ui/` | M13 | Pending Approval |
| 20 | ChatGPT connector + plugin + submission kit | `plugins/openai/` | M14 | Pending Approval |
| 21 | Codex MCP + `SKILL.md` + `marketplace.json` | `plugins/openai/`, `plugins/shared/skills/` | M15 | Pending Approval |
| 22 | Google Antigravity plugin (`plugin.json`, `agy plugin validate --strict`) | `plugins/antigravity/` | M16 | Pending Approval |
| 23 | Claude & Claude Code plugin (`.claude-plugin/plugin.json`, skills) | `plugins/claude/` | M17 | Pending Approval |
| 24 | VS Code / Copilot `.vscode/mcp.json` + MCP Registry `server.json` | `plugins/vscode/`, `server.json` | M18 | Pending Approval |
| 25 | Cursor, Windsurf & generic interop client | `plugins/{cursor,windsurf}/`, `tests/connect-interop-client.ts` | M19 | Pending Approval |
| 26 | Customer `/dashboard/connect` (inbound vs outbound clarity) | `src/app/dashboard/connect/page.tsx`, `DashboardSidebar.tsx` | M20 | Pending Approval |
| 27 | Command `/command/connect` (22 modules across 12 divisions) | `src/app/command/connect/page.tsx`, `/api/command/connect`, `CommandShell.tsx` | M21 | Pending Approval |
| 28 | Commercial & resource enforcement (`api_keys`, zero double-charge) | `COMMERCIAL_RESOURCE_POLICY.md`, `connect_usage_attribution` | M05–M24 | Planned |
| 29 | Privacy-preserving acquisition analytics | `connect_acquisition_events` | M20–M21 | Planned |
| 30–32 | Threat model, sensitive actions, GDPR export/erasure | `SECURITY_THREAT_MODEL.md`, `/api/gdpr/**` | M04–M24 | Planned |
| 33–34 | Durable recovery & latency benchmarks (`<=100ms`/`<=250ms` p95) | `tests/test-connect-*.ts` | M24–M25 | Planned |
| 35 | 3 additive migrations (`74 → 77`) + PG 17.6 compatibility | `supabase/migrations/202612230{1..3}0000_*.sql` | M03–M27 | Planned |
| 36 | Public `/docs/connect`, `/support`, `llms.txt`, `sitemap.ts` | `src/app/docs/connect/**`, `src/app/support/page.tsx` | M22 | Planned |
| 37 | Marketplace packages, PNG logos, 12-stage tracker | `MARKETPLACE_REQUIREMENTS.md`, `PUBLICATION_TRACKER.md` | M23 | Planned |
| 38 | Phase 4 carry-forward tracking (honest unavailable flags) | `REPOSITORY_AUDIT.md` | All | Ongoing |
| 39–40 | 10 business scenarios + 60 acceptance scenarios (`A01`–`A60`) | `ACCEPTANCE_MATRIX.md` | M24–M27 | Planned |
| 46–47 | M26 preflight stop gate → M27 controlled deploy & activation | `RELEASE_RUNBOOK.md` | M26–M27 | Planned |
