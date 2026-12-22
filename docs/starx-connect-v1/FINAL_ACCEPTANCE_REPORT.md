# StarX Connect V1 (Phase 5) — M26 Hardened Pre-Release Acceptance Report

> **Gate Status:** **STOPPED CLEANLY AT M26 — PRODUCTION RELEASE NOT AUTHORIZED YET.**
> Zero hosted Supabase mutations. Zero pushes to `main`. Zero Vercel deployments. Production `/api/mcp` remains HTTP **`503`**. Zero marketplace submissions. Zero paid plans purchased. Additional expenditure: **`₹0`**.

---

## 1. Hardening Summary & Candidate Identity
- **Branch:** `feat/starx-connect-v1` (cleanly descends from `origin/main` `e1e2d909a007600ecbc2a50576f816026b3e1300`)
- **Prior checkpoint:** `122f723` → **Updated commit:** *(see `CHECKPOINTS.md` / `git log -1`)*
- **Hosted Supabase (UNTOUCHED):** `iotuxpcqewdzvqzncpad` (`PG 17.6`, `ledger_count = 74`, `max_ver = 20261222040000`)
- **Local database test engine:** **PGlite (PostgreSQL 17 WASM)** via isolated local PostgREST + Auth HTTP bridge (`117/117` migrations replayed; standalone native `postgres` / Docker not installed locally).
- **Exact migration allowlist (`114` baseline unchanged + `3` additive Connect V1):**
  - `supabase/migrations/20261223010000_connect_v1_oauth_and_clients.sql` — `8B8ECCB9B3C122502BCAA5582323A337978B8DDD6DA3B30725800E45F78B9C4B`
  - `supabase/migrations/20261223020000_connect_v1_onboarding_and_trials.sql` — `C80C18B91D9DDA3554FA110D0AD36BA68A9AA73C23B899307630D12642395517`
  - `supabase/migrations/20261223030000_connect_v1_usage_analytics_and_pubs.sql` — `9BD9DF1564920A0BB6E173C53FE20E272DEE44AED7B955CDDD7666FA5FAD17AD`

## 2. Hardening Fixes Completed in This Pass
1. **Strict MCP SDK input schema (`src/lib/connect/mcpServer.ts:78`):** Changed `inputSchema: tool.inputShape` → `inputSchema: z.object(tool.inputShape).strict()`. Previously the MCP SDK stripped unknown properties (`injectedField`) before `invokeConnectTool()` saw them. Verified rejected live over HTTP!
2. **OAuth Discovery Consistency (`/.well-known/oauth-authorization-server`, `/.well-known/oauth-protected-resource`, `oauthServer.ts`):** Added `force-dynamic`, `hasConnectOAuthSigningSecret()`, and `Cache-Control: no-store`. Verified matrix live: all-off `503`, global-only AS `200`/PRM `503`, DB-outage `503`, active `200`, `sales_mcp_isolated: true`.
3. **Web Chat Bounded Secret Transition (`src/lib/chat/guestSession.ts`, `src/app/api/chat/route.ts`, `tests/test-web-chat-session.ts`):** All NEW tokens mint as `v2` strictly using dedicated `WEB_CHAT_SESSION_SECRET` (zero fallback to `SUPABASE_SERVICE_ROLE_KEY`). Legacy `v1` tokens are read-only verified **only** until `WEB_CHAT_LEGACY_SECRET_UNTIL` (default `2027-01-31T23:59:59Z`, capped at `45` days) and automatically upgraded to `v2` (`POST` returns upgraded `guestToken`; `GET` emits `x-chat-guest-token-upgraded`). Verified `6/6` transition scenarios!
4. **Surgical Distribution Packaging (`.gitignore`):** Added scoped negation strictly for `plugins/openai/.agents/plugins/marketplace.json` without weakening `.agents/` elsewhere. All `34/34` plugin/SDK/contract/icon files are now trackable.
5. **SDK Tarball Consumer Verification:** Built `@starx-flow/sdk`, packed `starx-flow-sdk-1.0.0.tgz`, installed in isolated consumer project, verified `POST 503 outcomeUncertain: true` AND verified live `getCapabilities()` + tenant-isolated `listLeads()` against the real built Next.js + PGlite HTTP server!
6. **Migration Integrity Lock (`tests/test-workforce-db-and-mcp.mjs`, `tests/test-connect-db-pglite.mjs`):** Restored strict exact `117` count, exact 3-file Phase 5 allowlist, exact SHA-256 verification, and empty `search_path` assertion on `5/5` Connect RPCs.

## 3. Live-DB Built Next.js Evidence (`run-m26-live-e2e.mjs`)
- **Discovery Matrix:** PASS (`all-off 503`, `global-only AS=200/PRM=503`, `DB-outage 503`, `active 200/401`, `sales_mcp_isolated: true`).
- **OAuth 2.1 Lifecycle & Races:** PASS (DCR `unverified_dcr`, PKCE `S256`, trusted consent approve & deny, cross-client reject `400`, concurrent auth-code **`1/4`**, concurrent RT rotation **`1/3`**, RT reuse family revocation + persisted `connect_security_events`, expired-token `401`).
- **Business Workflows (`S1`–`S10`):** See [ACCEPTANCE_MATRIX.md](file:///c:/Web%20Apps/starx-flow/docs/starx-connect-v1/ACCEPTANCE_MATRIX.md) (`S1`–`S8` & `S10` verified locally against real DB state; `S9` contract-tested).
- **Authenticated Playwright UI:** `/dashboard/connect` (`desktop`/`tablet`/`mobile`, `Authorized Apps (3)`, `API Keys (1/15)`), `/oauth/consent` (`Unverified client`, workspace selector, scopes), `/command/connect` (`founder` `200` with `7` clients / `6` grants / `2` keys / `11` security events / `51` tools; non-founder `ownerA` `403`).
- **Authenticated Performance Benchmarks (`n=20`, separate from `503`):**
  - `mcpInitialize`: p50 `100.54ms`, p95 **`125.25ms`**, p99 `125.25ms`
  - `mcpToolsList` (`51` tools): p50 `99.91ms`, p95 **`134.05ms`** *(target `<= 250ms`)*, p99 `134.05ms`
  - `mcpReadToolPlans`: p50 `117.78ms`, p95 **`135.85ms`**, p99 `135.85ms`
  - `devApiKeyAuthPlans`: p50 `96.74ms`, p95 **`137.02ms`**, p99 `137.02ms`
  - `8×` concurrent `tools/list` burst: **`94.16ms` total**
  - Live DB-backed HTTP **`429`** verified past `60 req/min`.
- **Emergency DB Kill Switch (`connect.global_enabled = false`):**
  - Measured propagation (DB update → immediate `503` on next `/api/mcp` call): **`40.99ms`** (zero in-memory flag cache; in-flight mutations also hit `gateway.ts` Step 14b).
  - Discovery during kill: **`503`**. Non-Connect `/docs/connect` during kill: **`200`**.
  - Re-enable recovery: **`101.06ms`**.

## 4. Honest Weighted Acceptance Score (Sec. 45 — Pre-Activation M26)

| Category | Weight | Score / 10 | Weighted | Evidence & Honest Deductions |
|---|---:|---:|---:|---|
| MCP Protocol | 15% | **9.6** | 1.440 | Live built HTTP `initialize`/`tools/list`/`tools/call`, strict schema fix, `listChanged: false`; `-0.4` hosted Inspector pending M27. |
| OAuth & Security | 20% | **9.6** | 1.920 | Live HTTP+PGlite races (`1/4` code, `1/3` RT, family revoke), discovery `503` matrix, `v2` guest transition, widget CORS fix; `-0.4` hosted OAuth/PG 17.6 pending M27. |
| Business Capabilities | 15% | **9.5** | 1.425 | `51` reconciled tools vs `58` planned (zero padding), `S1`–`S8`/`S10` live DB, `S9` contract-tested; `-0.5` hosted real-tenant proofs pending M27. |
| External Host Integrations | 15% | **8.2** | 1.230 | `34/34` tracked (`marketplace.json` fixed), `agy` & `claude` `0`-warning PASS; `-1.8` zero live real-host tests yet + Claude Portal paid-plan hold (`₹0`). |
| Developer SDK & DX | 10% | **9.6** | 0.960 | Tarball built, packed, installed & verified live against built server; `-0.4` npm publish deferred until M27. |
| Customer & Command UX | 10% | **9.5** | 0.950 | Authenticated Playwright verified on Dashboard, Consent & Command + `22/22` public renders; `-0.5` live hosted step-up suspend flow pending M27. |
| Durability & Commercial | 10% | **9.6** | 0.960 | Exact `117` migration lock + SHA-256, `11/11` RLS, `5/5` RPC `search_path=''`, live `1/4` key cap, `429`, `40.99ms` kill switch; `-0.4` hosted PG `17.6` apply pending M27. |
| Performance & Prod Verif. | 5% | **8.8** | 0.440 | Auth p95 `125–137ms` (`tools/list` well under `250ms`), 8× burst `94ms`; `-1.2` Vercel prod `/api/mcp` untouched until M27. |
| **TOTAL (Overall Pre-Activation)** | **100%** | **9.3 / 10** | **9.325** | **`93.3%` — Up from `9.0/10` (`+0.3`). Target `9.7/10` NOT yet claimed.** Remaining `0.4`–`0.7` gap requires M27 hosted activation, live external host tests, and standalone PG `17.6` proof. |

## 5. Remaining External Blockers & Founder Actions
- **Vercel Production Env Vars (with flags `false` initially):** `CONNECT_OAUTH_SIGNING_SECRET`, `WEB_CHAT_SESSION_SECRET`, optional `WEB_CHAT_LEGACY_SECRET_UNTIL=2027-01-31T23:59:59Z`, `CONNECT_ENABLED=false`, `CONNECT_MCP_ENABLED=false`, `CONNECT_DEV_API_ENABLED=false`.
- **Anthropic Claude Directory Portal:** Paid Claude plan required — paused under **`₹0`**.
- **Meta App Review:** WhatsApp/Instagram/Messenger public onboarding remains `requires_provider_app_setup`.
- **Live External Host Verification:** ChatGPT, Codex (not installed locally), Antigravity, Claude Code, VS Code, Cursor, Windsurf require live `/api/mcp` endpoint (`M27`).
- **Standalone Native PostgreSQL:** Local host has no `postgres`/`docker` binary; hosted PG `17.6` rolled-back verification executes at M27.
- **Additional expenditure:** **`₹0`**.
