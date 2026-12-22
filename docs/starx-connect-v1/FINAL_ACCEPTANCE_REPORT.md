# StarX Connect V1 (Phase 5) — M26 Pre-Release Acceptance Report

> **Gate Status:** **STOPPED CLEANLY AT M26 — AWAITING FOUNDER RELEASE AUTHORIZATION.**
> Zero hosted Supabase migrations applied. Zero pushes to `main`. Zero Vercel deployments. Production `/api/mcp` remains HTTP **`503`**. Zero public marketplace submissions. Additional expenditure: **`₹0`**.

---

## 1. Release Candidate Identity
- **Repository:** `C:\Web Apps\starx-flow` (`Tara1903/starx-flow`)
- **Branch:** `feat/starx-connect-v1` (descends directly from `origin/main` `e1e2d909a007600ecbc2a50576f816026b3e1300`)
- **Planning checkpoint:** `68c59eb` (`M00–M02`)
- **Live canonical production (UNTOUCHED):** `https://starx-flow.runs-on.dev/` (`dpl_EjgpNCuxSV3E9mRJuojV2AJRuuuS`, `/api/mcp` HTTP **`503`**)
- **Hosted Supabase (UNTOUCHED):** `iotuxpcqewdzvqzncpad` (`PG 17.6`, `ledger_count = 74`, `max_ver = 20261222040000`)
- **Local migrations:** `117` (`114` baseline + `3` additive Connect V1 migrations; `117/117` replayed cleanly in PGlite)
- **Reconciled real external tools:** **`51`** (zero fabricated Class D, arbitrary SQL, shell, Tier-2, or Meta-unapproved tools)
- **External scopes:** **`19`** (strictly workspace-scoped; `platform:*`, `vault:*`, `command:*`, `billing:*`, `sales:*` forbidden)
- **Additional expenditure:** **`₹0`**

---

## 2. Exact Authorized Migration Allowlist (SHA-256 Verified — NOT Yet Applied to Hosted DB)

| # | Migration File | Exact SHA-256 |
|---|---|---|
| 1 | `supabase/migrations/20261223010000_connect_v1_oauth_and_clients.sql` | `8B8ECCB9B3C122502BCAA5582323A337978B8DDD6DA3B30725800E45F78B9C4B` |
| 2 | `supabase/migrations/20261223020000_connect_v1_onboarding_and_trials.sql` | `C80C18B91D9DDA3554FA110D0AD36BA68A9AA73C23B899307630D12642395517` |
| 3 | `supabase/migrations/20261223030000_connect_v1_usage_analytics_and_pubs.sql` | `9BD9DF1564920A0BB6E173C53FE20E272DEE44AED7B955CDDD7666FA5FAD17AD` |

Database guarantees verified via PGlite (`tests/test-connect-db-pglite.mjs`, `7/7 PASS`):
- `11/11` new `connect_*` tables have RLS enabled (`connect_oauth_clients`, `connect_oauth_grants`, `connect_oauth_auth_codes`, `connect_oauth_tokens`, `connect_security_events`, `connect_trial_ledger`, `connect_onboarding_sessions`, `connect_rate_limit_buckets`, `connect_usage_attribution`, `connect_acquisition_events`, `connect_publication_records`).
- `0` `anon` or `authenticated` table or RPC grants on all new Connect tables and `SECURITY DEFINER` RPCs (`SET search_path = ''`).
- `3/3` kill-switch feature flags seeded **`enabled = false`** in `public.feature_flags` (`connect.global_enabled`, `connect.mcp_enabled`, `connect.dev_api_enabled`).
- `developer_api_keys` CHECK constraint prevents platform keys attaching to customer orgs.
- `connect_security_events` is strictly append-only (UPDATE/DELETE rejected by trigger).
- Atomic concurrency verified: auth code consume (`1/4`), RT rotation + reuse family revocation (`0` unrevoked in family), trial slot race (`1/4`), developer key cap race (`2/4`), DB rate limit (`5/8`), unique attribution (`execution_id`).

---

## 3. Verification Evidence Summary (Executed Locally, Zero Production Data/Creds)

| Gate / Suite | Result | Notes |
|---|---|---|
| `npx tsx scripts/generate-connect-contracts.ts` | **PASS (`0`)** | Generated `51` tools to `contracts/connect-tools-manifest.v1.jsonl` & `contracts/connect-v1.openapi.yaml` |
| `npx tsc --noEmit` & SDK `tsc` | **PASS (`0`)** | Repo + `packages/developer-sdk` compile cleanly |
| `npx tsx tests/test-connect-v1.ts` | **PASS (`16/16`)** | OAuth 2.1 PKCE/rotation/reuse revoke, DCR unverified tier, CIMD SSRF, `listChanged: false`, `51` tools, `ui://` widgets, dental simulation, SDK uncertain-outcome non-retry |
| `node tests/test-connect-db-pglite.mjs` | **PASS (`7/7`)** | Full `117/117` migration replay + RLS + grants + flags + races |
| `npm run lint` | **PASS (`0`)** | `tsc --noEmit` + `584` UI files design/motion/Safari/a11y audit (`0` violations) |
| `npm run scan:secrets` | **PASS (`0`)** | Re-verified after staging Phase 5 files (zero secret-shaped literals) |
| `npm run test:security` | **PASS (`40/40`)** | RBAC, tenant isolation, scrubbing, SSRF, migration RLS |
| `npm run test:integrity` | **PASS (`10/10`)** | Idempotency, order workspace scoping, empty states |
| `npm run test:seo` & `npm run test:seo:build` | **PASS (`28/28`)** | `1005` source + `540` built `.next/` HTML/JS artifacts, `0` violations |
| `tests/test-workforce-v1.ts` & `test-workforce-db-and-mcp.mjs` | **PASS (`13/13` + DB/MCP)** | Updated hard-coded `114` count assertion to `>= 114` |
| `tests/test-autopilot-v1.ts` & `test-autopilot-investigation-caps.mjs` | **PASS (`25/25` + `9/9`)** | Full `117`-migration replay + atomic ceilings |
| `tests/test-migration-replay.mjs` | **PASS (`117/117`)** | Lead Finder, web chat quota, tasks, orders |
| `npm run build` | **PASS (`0`)** | `319` routes compiled cleanly (webpack + TS) |
| `agy plugin validate --strict ./plugins/antigravity` | **PASS (`0`)** | `0` warnings, `0` errors (with `assets/logo.png`) |
| `claude plugin validate ./plugins/claude` | **PASS (`0`)** | `0` warnings, `0` advice (with `.claude-plugin/icon.png` + `privacyPolicyUrl`) |
| Plugin / Manifest JSON Syntax | **PASS (`12/12`)** | All `plugins/**/*.json`, `server.json`, `packages/developer-sdk/package.json` valid |
| Built Next.js HTTP E2E (`verify-connect-e2e.mjs`) | **PASS** | `POST /api/mcp` `503` disabled, `GET`/`DELETE` `405`, PRM/AS `200`, auth-before-parse `401`, flags-ON offline DB fail-closed `503` |
| Playwright UI (`1440×900`, `768×1024`, `390×844`, light+dark) | **PASS (`22/22`)** | `0` horizontal overflow, `0` page errors, `0` unexpected console errors across `/docs/connect`, `/support`, `/oauth/consent`, `/dashboard/connect`, `/command/connect` |
| Warm Loopback Latency (`p95`) | **PASS** | PRM `22.24ms`, AS `25.60ms`, MCP `503` `19.48ms`, `/docs/connect` SSR `19.44ms` (target `<= 100ms`) |

### Targeted Bugs Found & Fixed During Verification
1. **`src/lib/connect/mcpServer.ts`:** `@modelcontextprotocol/sdk@1.32.3` unconditionally overwrote `capabilities.*.listChanged` to `true` inside `registerTool`/`registerResource`/`registerPrompt`. Added explicit post-registration `server.server.registerCapabilities({ tools: { listChanged: false }, resources: { subscribe: false, listChanged: false }, prompts: { listChanged: false } })` to satisfy D-C01 strictly.
2. **`src/app/api/chat/route.ts` & `src/app/api/chat/config/route.ts`:** Removed unused `checkRateLimit` / non-HTTP route export, eliminated CORS header drop on default POST/GET responses, and extracted `src/lib/chat/widgetCors.ts` eliminating the substring `.includes('://...')` origin-allowlist bypass (`example.com.evil.com`).
3. **`src/app/api/command/connect/route.ts`:** Aligned `verifyCommandPermission` return fields (`auth.res` / `auth.actor`), `commandOk` / `commandError` signatures, and `outcome: 'succeeded'`.
4. **Plugin Validation Polish:** Added `plugins/antigravity/assets/logo.png` + `logo`, `plugins/claude/.claude-plugin/icon.png` + `icon` + `privacyPolicyUrl: https://starx-flow.runs-on.dev/privacy` + install line in `README.md`.

---

## 4. Honest Weighted Acceptance Score (Sec. 45 — Pre-Activation M26)

| Category | Weight | Score / 10 | Weighted | Key Evidence & Honest Deductions |
|---|---:|---:|---:|---|
| MCP Protocol | 15% | **9.5** | 1.425 | Real SDK stateless server, `listChanged: false`, `51` tools, `ui://` widgets, `405`/`503`; `-0.5` pending hosted HTTP Inspector round-trip (M27). |
| OAuth & Security | 20% | **9.3** | 1.860 | Dedicated secret fail-closed, PKCE `S256`, RT reuse revocation, CIMD SSRF, append-only events, `40/40` security; `-0.7` pending hosted OAuth smoke & `WEB_CHAT_SESSION_SECRET` transition. |
| Business Capability Completeness | 15% | **9.4** | 1.410 | `51` real capabilities, zero fabricated Class D/Meta/Tier-2 tools, dental simulation; `-0.6` pending live-tenant hosted mutation proofs (M27). |
| External Host Integrations | 15% | **7.8** | 1.170 | Validated OpenAI/Codex, Antigravity, Claude Code, VS Code, Cursor, Windsurf, `server.json`; `-2.2` zero live real-host tests yet + Claude Directory Portal paid-plan hold (`₹0`). |
| Developer SDK & DX | 10% | **9.2** | 0.920 | `packages/developer-sdk` builds cleanly, non-retry POST verified, OpenAPI + manifest generated; `-0.8` SDK unpublished + minor horizontal scroll inside 2-column `/docs/connect` snippet `<pre>` blocks. |
| Customer & Command UX | 10% | **9.0** | 0.900 | `22/22` Playwright renders (`0` overflow, `0` errors), nav links added; `-1.0` authenticated dashboard/Command browser flows not run locally against live Supabase. |
| Durability & Commercial | 10% | **9.4** | 0.940 | `117/117` replay, atomic races verified, `1/2/5/15/30` API key caps, default-`false` flags; `-0.6` hosted PG `17.6` migration apply pending M26 approval. |
| Performance & Prod Verification | 5% | **8.2** | 0.410 | Warm p95 `19–26ms`, `319` routes built, `540` SEO/privacy artifacts; `-1.8` hosted Vercel cold/warm `/api/mcp` untouched until M27. |
| **TOTAL (Honest Pre-Activation Score)** | **100%** | **9.0 / 10** | **9.035** | **90.4% — Target `9.7/10` NOT yet claimed.** Requires M27 activation, real-host tests, authenticated E2E, and hosted PG proof. |

---

## 5. Required Founder Environment Variables Before M27 Activation
Configure in Vercel Production (`Settings → Environment Variables`) **without** pasting values in chat/git/logs:
1. `CONNECT_OAUTH_SIGNING_SECRET` — **Required.** New `>= 32`-byte CSPRNG secret (`openssl rand -hex 32`). Never reuse `SUPABASE_SERVICE_ROLE_KEY`.
2. `WEB_CHAT_SESSION_SECRET` — **Recommended before M27.** Dedicated CSPRNG secret replacing fallback on `SUPABASE_SERVICE_ROLE_KEY` for widget guest tokens (`src/app/api/chat/route.ts`). Note: rotating cleanly immediately invalidates pre-existing anonymous browser guest cookies; plan rotation during low traffic or dual-verify briefly during rollout.
3. `CONNECT_ENABLED` — Set `false` initially during deployment; flip to `true` only after hosted smoke succeeds.
4. `CONNECT_MCP_ENABLED` — Set `false` initially; flip to `true` only after smoke succeeds.
5. `CONNECT_DEV_API_ENABLED` — Set `false` initially; flip to `true` only after smoke succeeds.

## 6. Remaining External Blockers & Phase 4 Continuity
- **Anthropic Claude Directory Portal:** Requires paid Claude Pro/Team/Enterprise plan; paused under **`₹0`** rule (local plugin validated with `0` warnings).
- **Meta App Review:** General public WhatsApp/Instagram/Messenger onboarding remains externally pending (`requires_provider_app_setup`).
- **Real External Host Interop:** Cannot run live ChatGPT / Codex / Antigravity / Claude Code / VS Code / Cursor / Windsurf tests against production until founder authorizes M27 `/api/mcp` activation.
- **OpenAI Directory Verification / Official MCP Registry:** Deferred until after M27 activation & owner ID verification (`₹0`).
- **Phase 4 Baseline Continuity:** Old `feat/starx-agentic-workforce-v1` commits (`bf357d8`/`ebd355b`) remain unmerged due to prior GitHub Push Protection block; production `e1e2d909a007600ecbc2a50576f816026b3e1300` is the clean ancestor.

## 7. Recovery & Rollback
- **Instant Kill Switch (`< 5s`, zero redeploy):** Flip `public.feature_flags` row `connect.global_enabled = false` → `/api/mcp`, `/api/developer/v1/*`, `/api/connect/oauth/*` fail closed (`503`).
- **App Rollback:** Redeploy `dpl_EjgpNCuxSV3E9mRJuojV2AJRuuuS`. All 3 migrations are purely additive and backward-compatible with Phase 4.
- **Spend:** **`₹0`** additional expenditure.
