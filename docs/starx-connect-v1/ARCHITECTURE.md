# StarX Connect V1 — System Architecture (M02)

## 1. High-Level Request Flow

```mermaid
flowchart TD
    Host["External AI Hosts (ChatGPT, Codex, Antigravity, Claude, VS Code, Cursor, Windsurf)"]
    Dev["Developer Apps / @starx-flow/sdk"]
    Edge["src/proxy.ts (Correlation ID, no-store, noindex)"]
    WellKnown["/.well-known/oauth-* (RFC 9728 / RFC 8414)"]
    OAuth["/api/connect/oauth/* + /oauth/consent (PKCE S256, CIMD/DCR, Rotate, Revoke)"]
    MCP["/api/mcp (WebStandardStreamableHTTPServerTransport, stateless)"]
    DevAPI["/api/developer/v1/* (OpenAPI 3.1, Cursor, Idempotency)"]
    AuthZ["12-Way Effective Authorization + Rate Limiter (connect_rate_limit_buckets)"]
    Cat["Canonical Connect Tool Catalog (src/lib/connect/toolCatalog.ts)"]
    GW["Unified Tool Gateway (executeCapability — 20-step existing engine)"]
    Core["SXIE / Autopilot / Workforce / CRM / Scheduling / Knowledge / Widget"]
    DB["Supabase PostgreSQL 17.6 (RLS + connect_* + existing tables)"]

    Host --> Edge
    Dev --> Edge
    Edge --> WellKnown
    Edge --> OAuth
    Edge --> MCP
    Edge --> DevAPI
    MCP --> AuthZ
    DevAPI --> AuthZ
    AuthZ --> Cat
    Cat -->|"Reads (isolated) & ALL Mutations"| GW
    GW --> Core
    Core --> DB
    OAuth --> DB
```

## 2. Logical Components → Actual Repository Paths (Zero Unnecessary Microservices)

| # | Logical Component | Planned Path | Reuse / New |
|---|---|---|---|
| 1 | Remote MCP Server | `src/app/api/mcp/route.ts` (upgraded behind `CONNECT_MCP_ENABLED`) | Upgrade existing |
| 2 | OAuth 2.1 Auth Server | `src/lib/connect/oauthServer.ts`, `src/app/api/connect/oauth/{register,authorize,token,revoke}/route.ts` | New (replaces Sales coupling) |
| 3 | Discovery Metadata | `src/app/.well-known/oauth-protected-resource/[[...path]]/route.ts`, `src/app/.well-known/oauth-authorization-server/route.ts` | Upgrade existing |
| 4 | External Client Registry + CIMD | `src/lib/connect/clientRegistry.ts` (`connect_oauth_clients`, `egressGuard` CIMD fetch) | New |
| 5 | Developer App / Key Registry | `src/lib/connect/developerKeys.ts` (extends `public.developer_api_keys`) | Extend existing |
| 6 | Consent & Connection Management | `src/app/oauth/consent/page.tsx`, `src/lib/connect/consent.ts` (`connect_oauth_grants`) | New |
| 7 | Tool Capability Registry | `src/lib/connect/toolCatalog.ts` (`58` reconciled tools) | New (maps to `capabilityRegistry.ts`) |
| 8 | Schema & OpenAPI Generator | `scripts/generate-connect-contracts.ts` → `contracts/connect-v1.openapi.yaml` + `contracts/connect-tools-manifest.v1.jsonl` | New |
| 9 | Unified Tool Gateway Adapter | `src/lib/connect/gatewayAdapter.ts` (+ additive `'external_oauth_client' \| 'developer_api_key'` in `src/lib/autopilot/types.ts`) | New adapter / minimal edit |
| 10 | Error & Response Contracts | `src/lib/connect/contracts.ts` (correlation IDs, typed envelopes, sensitive-field redaction) | New |
| 11 | Developer REST API v1 | `src/app/api/developer/v1/**` | New |
| 12 | Developer SDK | `packages/developer-sdk/` (`@starx-flow/sdk`, zero runtime deps, TS-first) | New workspace package |
| 13 | Host Compatibility Adapters | `src/lib/connect/hostAdapters.ts` (`io.modelcontextprotocol/ui` vs OpenAI `_meta` vs text fallback) | New |
| 14 | Interactive MCP App UIs | `packages/connect-ui/` (self-contained sandboxed HTML/CSS/JS `ui://` templates + React previews) | New |
| 15 | Agentic Onboarding | `src/lib/connect/onboarding.ts`, `src/app/api/onboarding/**` (`connect_onboarding_sessions`, `connect_trial_ledger`) | New |
| 16 | External Auth Context | `src/lib/connect/authContext.ts` (12-way restrictive intersection) | New |
| 17 | Commercial Attribution | `src/lib/connect/attribution.ts` (`connect_usage_attribution`, zero double-charge) | New |
| 18 | Abuse / Rate Limiting | `src/lib/connect/rateLimit.ts` (`connect_rate_limit_buckets` atomic DB window) | New |
| 19 | Execution Verification | Reused `cap.verify()` in `gateway.ts` + `/api/developer/v1/executions/[id]` | Reuse existing |
| 20 | Audit & Observability | `connect_security_events` (immutable) + `recordCommandAudit()` + `connect_acquisition_events` | Extend existing |
| 21 | Customer Connect UI | `src/app/dashboard/connect/page.tsx` + `src/components/dashboard/DashboardSidebar.tsx` link | New |
| 22 | Command Connect UI | `src/app/command/connect/page.tsx` + `src/app/api/command/connect/route.ts` + `CommandShell.tsx` integration | New |
| 23 | Distribution & Docs | `src/app/docs/connect/**`, `src/app/support/page.tsx`, `plugins/{shared,openai,antigravity,claude,vscode,cursor,windsurf}/`, `server.json`, PNG brand icons | New |

## 3. Feature Flags & Emergency Kill Switches
- `CONNECT_ENABLED` (env) AND DB flag `connect.global_enabled` (default **`false`** until M27!).
- `CONNECT_MCP_ENABLED` (default **`false`** — `/api/mcp` returns `503`).
- `CONNECT_DEV_API_ENABLED` (default **`false`**).
- `SALES_MCP_ENABLED` (remains **`false`** — paused founder-assisted Sales Ops stays strictly isolated!).
- Any Connect failure or emergency pause disables Connect **without** affecting CRM, Inbox, Calendar, Autopilot, Workforce, or the public website.
