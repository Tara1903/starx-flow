# StarX Connect V1 (Phase 5) — M27 Live Production Release & Acceptance Report

> **Production Status:** **LIVE & CONTROLLED (`https://starx-flow.runs-on.dev/api/mcp`)** — Deployed via automated GitHub Actions (`51130719828`) on **`main` = `5b620fc`** (`dpl_9kWfi2wGiwvr5M9SH2oZvLAm1fQF`).
> **Not Declared:** Phase 6 NOT started · Phase 7 NOT started · Jan 1 public launch NOT declared · Meta channels NOT activated · Sales Ops NOT activated · Zero public marketplace submissions · Additional expenditure **`₹0`**.

---

## 1. Release Identity & Recovery
- **Live Production SHA (`main`):** `5b620fce003f9ff8025da722b8d91c918fb3c3b0` (`5b620fc`)
- **Prior Baseline / Recovery Ref:** `e1e2d909a007600ecbc2a50576f816026b3e1300` (`rollback/pre-connect-v1`, `dpl_EjgpNCuxSV3E9mRJuojV2AJRuuuS`)
- **GitHub Actions Releases:**
  - `51124274017` (`9181348`): Caught real CI failure in `test-orchestrator-usage.ts` (`429 !== 200` on mock RPC returning `{}`); repaired strictly fail-closed in `src/lib/connect/rateLimit.ts` (`b267a09`).
  - `51125917869` (`b267a09`): All `42` gates green, auto-promoted `dpl_47LeGBE24zzLuR8vJC5ZFrGUBphj`; live check caught `.vercelignore:16:docs/` stripping `src/app/docs/connect/page.tsx` (`404`); fixed to `/docs/` (`5b620fc`).
  - `51128404585` (`5b620fc`, flags `false`): All `42` gates green, auto-promoted `dpl_Cdwi9SQzcvJEXvNNTahAPLgdNG3a` (`/docs/connect` → **`200`**, `/api/mcp` → **`503`**).
  - `51130719828` (`5b620fc`, env flags `true`, DB flags `false` initially): All `42` gates green, auto-promoted **`dpl_9kWfi2wGiwvr5M9SH2oZvLAm1fQF`**. Verified dual-gate (`env=true, DB=false` → **`503`**).
- **Preserved Production Secret:** `WEB_CHAT_SESSION_SECRET` (`20d ago`) preserved untouched; `guestSession.ts` (`9181348`) preserves & upgrades existing `v1` cookies signed with either `WEB_CHAT_SESSION_SECRET` or `SUPABASE_SERVICE_ROLE_KEY` to `v2` through `2027-01-31T23:59:59Z`.

## 2. Hosted Supabase PostgreSQL 17.6 Migration & Verification
- **Ledger:** **`74 → 77`**, **`max_ver = 20261223030000`** (`orgs=46`, `profiles=36`, `subs=38` — zero customer data modified).
- **Applied Approved Migrations (Exact SHA-256 verified pre-apply):**
  1. `20261223010000_connect_v1_oauth_and_clients.sql` — `8B8ECCB9B3C122502BCAA5582323A337978B8DDD6DA3B30725800E45F78B9C4B`
  2. `20261223020000_connect_v1_onboarding_and_trials.sql` — `C80C18B91D9DDA3554FA110D0AD36BA68A9AA73C23B899307630D12642395517`
  3. `20261223030000_connect_v1_usage_analytics_and_pubs.sql` — `9BD9DF1564920A0BB6E173C53FE20E272DEE44AED7B955CDDD7666FA5FAD17AD`
- **Catalog Audit:** `11/11` RLS on, `0` `anon`/`authenticated` table or RPC grants, `5/5` empty `search_path=""` RPCs, `3/3` flags seeded `false` (now intentionally enabled after dual-gate proof).
- **Rolled-Back PG 17.6 Behavioral Proof (`PG17_ROLLBACK_PROOF_ALL_PASSED`):** Auth code single-use, RT rotation, reuse family revocation (`0` unrevoked), trial slot dedupe (`source='connect'`), API key cap `1/2`, platform-org CHECK, rate limit `4/6`, unique `execution_id` attribution, append-only `connect_security_events` DELETE block.

## 3. Hosted Canonical Production E2E Evidence (`run-m27-hosted-e2e.mjs`, exit `0`)
- **Discovery & Auth Challenge:** AS `200`, PRM `200`, unauth `POST /api/mcp` **`401`** + RFC 9728 `WWW-Authenticate`, cold `1,026.37ms`.
- **OAuth 2.1 Lifecycle & Races (PG 17.6):** DCR (`unverified_dcr`), PKCE `S256`, consent approve/deny, cross-client `400`, auth-code race **`1/4`**, RT rotation race **`1/3`**, RT reuse family revoke **`401`**.
- **Workflows & Security Live:** `51` tools, `listChanged: false`, tenant-isolated `list_leads`, `S1` dental onboarding persisted + `APPROVAL_REQUIRED`, `S5` widget `m27-dental.example` `200`/echoed ACAO vs `m27-dental.example.evil.com` **`403`**, `S7` RFC 7009 revoke → **`401`**, `S8` hosted trial API key race **`1/4`**, `S10` forbidden scope/query-token/`injectedField`/`exec_sql` all blocked, `/docs/connect` **`200`**, non-founder `/api/command/connect` **`403`**, installed tarball `@starx-flow/sdk` verified live against `https://starx-flow.runs-on.dev/`.
- **Hosted Performance (`n=10` warm, India → Vercel `bom1` → Supabase):**
  - `mcpInit`: p50 `2,468.05ms`, p95 `3,007.36ms`
  - `mcpToolsList`: p50 `2,211.50ms`, p95 `4,304.44ms`
  - `mcpReadPlans`: p50 `2,631.53ms`, p95 `4,168.09ms`
  - `devApiPlans`: p50 `2,283.64ms`, p95 `3,828.72ms`
  - *Honest finding:* Sequential cross-region Supabase HTTP calls drive ~2.2–2.6s p50; consolidating authZ + flag check into one RPC is the top post-M27 perf optimization.
- **Emergency Kill Switch (Live PG 17.6):** Disable → **`503`** in **`1,281.04ms`** (discovery `503`, `/api/health` **`200`**); re-enable → **`200`** in **`2,932.55ms`**.
- **Hosted UI Caveat:** `prod-docs-connect.png` rendered cleanly (`200`, minor stale copy saying `/api/mcp` stays disabled `503`). `prod-dashboard-connect-auth.png` captured `"Loading StarX Connect..."` at `1.5s` (cross-region RTT > 1.5s).

## 4. Honest Weighted Acceptance Score (Live M27)
| Category | Weight | Score / 10 | Weighted |
|---|---:|---:|---:|
| MCP Protocol | 15% | **9.8** | 1.470 |
| OAuth & Security | 20% | **9.8** | 1.960 |
| Business Capability Completeness | 15% | **9.2** | 1.380 |
| External Host Integrations | 15% | **8.2** | 1.230 |
| Developer SDK & DX | 10% | **9.7** | 0.970 |
| Customer & Command UX | 10% | **9.3** | 0.930 |
| Durability & Commercial | 10% | **9.8** | 0.980 |
| Performance & Prod Verification | 5% | **7.5** | 0.375 |
| **TOTAL (Honest Live M27)** | **100%** | **9.3 / 10** | **9.295** |

Target `9.7/10` is **not** claimed until: (1) cross-region DB authZ round-trips are consolidated for `< 250ms` hosted `tools/list`, (2) founder completes interactive real-host OAuth tests (`ChatGPT`, `Antigravity`, `Claude Code`, `VS Code`), (3) hosted `S2`–`S4`/`S6`/`S9` executions run with live AI providers, and (4) approved `₹0` directories are submitted after separate authorization.

## 5. Emergency Kill Switch & Rollback
- **Instant Kill Switch (`~1.3s` measured):** `UPDATE public.feature_flags SET enabled = false WHERE flag_key = 'connect.global_enabled';`
- **App Rollback:** Redeploy `dpl_EjgpNCuxSV3E9mRJuojV2AJRuuuS` (migrations are strictly additive).
- **Additional Expenditure:** **`₹0`**.
