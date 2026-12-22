# StarX Connect V1 — Repository Audit (M00)

**Audited Commit:** `e1e2d909a007600ecbc2a50576f816026b3e1300` (branch `feat/starx-connect-v1`)  
**Audit Date:** 2026-12-22  
**Live Verified Production Baseline:**
- Canonical URL: `https://starx-flow.runs-on.dev/` (`dpl_EjgpNCuxSV3E9mRJuojV2AJRuuuS`, GHA run `50878975464`)
- `GET /api/health` → HTTP `200` (`nodeMajor: 24`, `pqcRuntimeSupported: true`, `database: "configured"`, `ai: "ready"`, `email: "configured"`)
- `POST /api/mcp` → HTTP `503` (`"Custom MCP connector is disabled pending confirmation."`)
- Hosted Supabase (`iotuxpcqewdzvqzncpad`, PG `17.6`): `ledger_count = 74`, `max_ver = 20261222040000`, `active_orgs = 44`, `suspended_orgs = 2`, `profiles = 36`, `subs = 38`. Local migration count: `114` SQL files.
- **Git hygiene note:** `feat/starx-agentic-workforce-v1` (`ebd355b`) was **not** merged into `feat/starx-connect-v1` because intermediate commit `bf357d8` triggers GitHub Push Protection for a synthetic `sk_live_...` test literal. Branch `feat/starx-connect-v1` starts cleanly from production `e1e2d90`.

---

## 1. Reusable Existing Components

| Area | File / Asset | Verified State | Connect V1 Reuse Strategy |
|---|---|---|---|
| MCP SDK | `@modelcontextprotocol/sdk@1.32.3` (MIT) | Installed in `package.json`; ships `McpServer`, `WebStandardStreamableHTTPServerTransport`, `client`, `validation` | Reuse directly for stateless remote MCP server on Vercel (zero new SDK install needed!). |
| Tool Gateway | `src/lib/autopilot/gateway.ts` (922 lines) | 20-step `executeCapability()`, dynamic `mcp.*`/`ext.*`, Step 14b revalidation, verification, audit | Extend `TrustedExecutionContext['actorType']` additively; route ALL Connect mutations here. |
| Capability Registry | `src/lib/autopilot/capabilityRegistry.ts` (2,345 lines) | `55` canonical capabilities, Zod schemas, risk classes, idempotency, verify/compensate | Expose safe subset + add missing read/onboarding/widget adapters via shared contracts. |
| Policy / Approval / Budget | `src/lib/autopilot/{policyEngine,approvalEngine,budgetController,executionStateMachine}.ts` | 9-level autonomy hierarchy, SHA-256 bound approvals, atomic budgets, 19-state machine | Reuse directly; add non-double-charging Connect attribution linkage. |
| Permission Intersection | `src/lib/workforce/permissions.ts` (378 lines) | `evaluateWorkforcePermissionIntersection`, no wildcard external/MCP grants | Reuse inside Connect 12-way effective authorization check. |
| Outbound SSRF Guard | `src/lib/workforce/egressGuard.ts` (392 lines) | DNS-pinned HTTPS, RFC1918/metadata block, redirect auth strip, `AbortSignal` | Reuse for **CIMD** HTTPS metadata document fetches! |
| Credential Broker | `src/lib/workforce/credentialBroker.ts` (213 lines) | HKDF-SHA256 `enc:v2:` with AAD separation | Reuse for encrypted secrets where needed (never store raw OAuth access/refresh tokens; hash them!). |
| Outbound OAuth/PKCE | `src/lib/security/oauthState.ts` (402 lines) | `generatePkcePair()`, `consume_oauth_state` RPC, HMAC cookies | Pattern reference for Connect PKCE/state binding. |
| Replay Nonce RPC | `consume_service_auth_nonce` (`20261210010000`) | Hardened `service_role`-only PostgreSQL RPC | Pattern reference (Connect uses dedicated `connect_oauth_auth_codes` single-use table). |
| Staff & Command Auth | `src/lib/auth/serverAuth.ts`, `src/lib/command/{auth,permissions}.ts` | Supabase JWT/cookie auth, 9 platform roles × 12 divisions, step-up grants | Reuse for `/oauth/consent`, `/dashboard/connect`, `/command/connect`. |
| API Keys Table | `public.developer_api_keys` (`20261220050000`) | RLS enabled, `service_role` only, `organization_id NULL`, `key_prefix`, `key_hash UNIQUE`, `scopes[]` | Extend additively for workspace-scoped developer keys (currently platform-only, unwired!). |
| Entitlements & Plans | `src/lib/plans.ts`, `src/lib/entitlements/{entitlementEngine,enforceEntitlement}.ts` | **`limits.api_keys` already defined:** `trial=1, single_platform=2, starter=5, growth=15, pro=30` | Enforce `limits.api_keys` for customer keys; add Connect rate/entitlement checks. |
| Workspaces | `src/app/api/team/workspaces/route.ts` | List, select, create (owner+multi-workspace flag), rename, soft-archive | Reuse for Connect workspace selection/creation. |
| Widget | `src/app/widget.js/route.ts` (118 lines) + `/api/chat` + `/api/chat/config` | Shadow DOM widget, signed guest token, `IngestionGateway.process()` | Harden CORS/origin allowlist/rate-limiting; build coding-agent installer + validator. |
| Public SEO / AI Discovery | `public/llms.txt`, `public/llms-full.txt`, `src/app/sitemap.ts`, `src/app/robots.ts` | Accurate channel readiness, AI crawler allowlist, `SEO_CONFIG` | Add `/docs/connect`, `contracts/connect-v1.openapi.yaml`, Connect entries. |
| Brand Assets | `public/logo.svg`, `public/brand/starx-mark*.svg`, `public/og-image.png` | Vector SVG marks + OG image exist | Generate crisp PNG icons (`128/256/512/1024px`) for marketplace listings. |

## 2. Critical Findings & Hazards Discovered in Existing Code

| ID | Severity | Location | Finding | Connect V1 Remediation |
|---|---|---|---|---|
| **R-01** | **HIGH** | `src/lib/sales/oauthServer.ts:35` | `authCodeSecret()` falls back to `SUPABASE_SERVICE_ROLE_KEY`. | New Connect OAuth requires dedicated `CONNECT_OAUTH_SIGNING_SECRET` (fail-closed `503` in prod). |
| **R-02** | **HIGH** | `src/lib/sales/oauthServer.ts:62-66` | `isAllowedOAuthRedirectUri()` uses suffix wildcards (`*.runs-on.dev`, `*.vercel.app`). | Connect forbids wildcards; enforces exact redirect URI match against registered/CIMD metadata. |
| **R-03** | **HIGH** | `src/lib/sales/oauthServer.ts:32` | `consumedOAuthJtis` uses in-memory `Map` fallback (unsafe on Vercel serverless). | Connect uses DB single-use atomic `UPDATE ... RETURNING` on `connect_oauth_auth_codes`. |
| **R-04** | **HIGH** | `src/app/api/sales/oauth/authorize/route.ts` | `GET` immediately issues auth code if authenticated — **no user consent screen or workspace picker**. | Build dedicated `/oauth/consent` UI with workspace selector, granular scopes & CSRF-protected POST. |
| **R-05** | **HIGH** | `src/app/.well-known/oauth-*` | Always returns `200` hardcoded to paused Sales-only endpoints/scopes while `/api/mcp` returns `503`. | Upgrade cleanly for Connect V1 (preserving Sales isolation; gate advertised endpoints truthfully). |
| **R-06** | **HIGH** | `src/app/api/mcp/route.ts` | Hand-rolled JSON-RPC `POST`-only Sales MCP (`2025-03-26`), bypasses Unified Tool Gateway. | Replace behind feature flag with stateless SDK `WebStandardStreamableHTTPServerTransport` + Gateway adapter. |
| **R-07** | **MEDIUM** | `src/app/api/settings/profile/route.ts:68-69` | `GET` mistakenly invokes `enforceEntitlement({ category: 'db_writes_per_min', requireWriteAccess: true })`, blocking read-only workspaces from reading settings. | Fix to read-only check when implementing M09/M10. |
| **R-08** | **MEDIUM** | `src/app/api/chat/config/route.ts` & `/api/chat/route.ts` | Hardcoded `Access-Control-Allow-Origin: *`, empty `Origin` allowed, in-memory `rateLimitMap`, `guestSession.ts` falls back to `SUPABASE_SERVICE_ROLE_KEY`. | Add dynamic Origin-reflected CORS (`Vary: Origin`) when `allowedWidgetOrigins` set, DB rate limit, dedicated secret. |
| **R-09** | **MEDIUM** | `vercel.json:42` | Global CSP `form-action 'self'` can block cross-origin OAuth redirect form submissions in strict browsers. | Use JS `fetch` POST → validated `window.location.assign()` on `/oauth/consent` + verify in Playwright. |
| **R-10** | **MEDIUM** | `src/store/onboardingStore.ts` | No `/api/onboarding/*` endpoints; client writes directly to Supabase & still includes legacy `sms` field. | Add server-side resumable onboarding APIs & Connect onboarding state table. |
| **R-11** | **MEDIUM** | Trial Eligibility | No server-side one-time trial-eligibility anti-abuse table (implicit `org.created_at + 7d`). | Add `connect_trial_ledger` (hashed normalized email/owner) before exposing `create_workspace` to external agents! |
| **R-12** | **LOW** | `src/proxy.ts:32` | Matcher omits `/api/mcp`, `/api/developer/*`, `/api/connect/*`, `/oauth/*`, `/.well-known/*`. | Extend matcher for correlation IDs, `no-store` & `noindex`. |
| **R-13** | **LOW** | `DashboardSidebar.tsx` / `CommandShell.tsx` | Customer sidebar omits `/dashboard/workforce`; Command mobile drawer omits `/command/workforce`. | Add Connect + Workforce nav links cleanly in M20/M21. |
| **R-14** | **LOW** | Missing Assets | No `src/app/docs`, `src/app/support`, `public/logo.png`, `public/favicon.ico`, `/dashboard/connect`, `/command/connect`, `/dashboard/integrations`, `/api/workforce/connections/oauth/callback`. | Create Connect docs, support route, PNG brand icons, `/dashboard/connect`, `/command/connect`. |
| **R-15** | **LOW** | `src/app/api/command/developer/route.ts` | `developer_api_keys` exists but is NOT wired into any API request authenticator or customer UI. | Wire into Connect developer API auth middleware & customer key management. |

## 3. Existing Contracts & OpenAPI Assets
- `contracts/sales-v1.openapi.yaml` (312 lines, OpenAPI 3.1.0) — great template convention for `contracts/connect-v1.openapi.yaml`.
- `contracts/sales-tools-manifest.v1.jsonl` — template convention for machine-readable tool manifest.

## 4. Phase 4 Carry-Forward Items (Tracked Honest Boundaries)
1. **9 Tier 2 OAuth apps** externally blocked (`requires_provider_app_setup`: Google Workspace ext., M365 ext., Slack, Notion, Trello, Shopify, HubSpot, QuickBooks, GitHub). Meta App Review still pending for WhatsApp/Instagram/Messenger.
2. **No authorized hosted external remote MCP endpoint** exists for live outbound MCP verification.
3. **`computeConservativeTokenReservation()`** uses a `3 chars/token` heuristic (not a mathematical hard cap).
4. **Owner-performed live authenticated prod browser spot-check** on `/dashboard/workforce`, `/command/workforce`, `/command/**` + Vault v2 rotation probe still open.
5. **Global emergency pause mutation & prod high-concurrency load soak** intentionally skipped on live prod.
6. **Supabase server-side HIBP** declined (free-tier plan limit; compensating local checks in `passwordStrength.ts`).
7. **2 immutable-audit-pinned suspended `SYN` org shells** (`f51a70d3-b88d-43e5-a816-ca96e7f2fdb1`, `f99fe16d-...`).
8. **Other prior flags:** Demo email send gap in `/api/demo`, MS Calendar hosted CRUD/outbound email interactive checks, Creem live KYC/activation, PHI health intake disabled.

> **Exposure rule:** Any Phase 4 capability that is externally blocked or partial (e.g., Meta channels, 9 Tier 2 OAuth apps) MUST be surfaced honestly as `unavailable`/`requires_provider_app_setup` in Connect tool discovery — never advertised as live!
