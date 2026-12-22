# StarX Connect V1 — Release & Recovery Runbook (M26–M27)

> **Status:** **M26 Hardened — STOPPED awaiting explicit founder authorization.**

## 1. Exact Pre-Release Verification (`M26`)
- `3` additive migrations (`114` baseline unchanged, `117` exact local lock):
  - `20261223010000_connect_v1_oauth_and_clients.sql`: `8B8ECCB9B3C122502BCAA5582323A337978B8DDD6DA3B30725800E45F78B9C4B`
  - `20261223020000_connect_v1_onboarding_and_trials.sql`: `C80C18B91D9DDA3554FA110D0AD36BA68A9AA73C23B899307630D12642395517`
  - `20261223030000_connect_v1_usage_analytics_and_pubs.sql`: `9BD9DF1564920A0BB6E173C53FE20E272DEE44AED7B955CDDD7666FA5FAD17AD`
- Required Vercel Production env vars (founder sets independently, keep Connect flags `false` initially):
  - `CONNECT_OAUTH_SIGNING_SECRET` (`>= 32`-byte CSPRNG; never reuse `SUPABASE_SERVICE_ROLE_KEY`)
  - `WEB_CHAT_SESSION_SECRET` (dedicated CSPRNG secret for `v2` guest cookies; legacy `v1` resumes & upgrades cleanly until `WEB_CHAT_LEGACY_SECRET_UNTIL`, default `2027-01-31T23:59:59Z`)
  - `WEB_CHAT_LEGACY_SECRET_UNTIL` (optional explicit ISO cutoff `<= 45d`)
  - `CONNECT_ENABLED=false`, `CONNECT_MCP_ENABLED=false`, `CONNECT_DEV_API_ENABLED=false`

## 2. M27 Controlled Release Sequence (Only After Founder Authorization)
1. Create local rollback ref pointing to `origin/main` (`e1e2d909a007600ecbc2a50576f816026b3e1300`).
2. Apply only the 3 approved migrations transactionally (`BEGIN; <file>; INSERT INTO supabase_migrations.schema_migrations (version, name); COMMIT;`).
3. Verify hosted PG `17.6` schema, `11/11` RLS, `0` anon/auth grants, `5/5` RPC `search_path=''`, `3` default-`false` flags, and rolled-back RPC smoke.
4. Merge/push clean `feat/starx-connect-v1` to `main`; wait for automated GitHub Actions `Vercel Production Release`.
5. Confirm `/api/health` (`200`), existing business routes (`200`), and `/api/mcp` + `/.well-known/*` return `503` while flags remain `false`.
6. Enable `CONNECT_ENABLED`, `CONNECT_MCP_ENABLED`, `CONNECT_DEV_API_ENABLED` + DB `public.feature_flags` rows.
7. Execute hosted smoke on isolated synthetic org `f51a70d3-b88d-43e5-a816-ca96e7f2fdb1`, live real-host tests (Codex, Antigravity, Claude Code, VS Code, Cursor, Windsurf), clean restore.
8. Submit only approved `₹0` directories (Official MCP Registry via GitHub OIDC, Antigravity partner intake, OpenAI after owner verification). Keep Claude Directory Portal paused unless paid plan authorized.

## 3. Emergency Disable & Rollback
- **Kill Switch (measured `40.99ms` locally on next request; zero in-memory cache):** Set `public.feature_flags` `connect.global_enabled = false` → new `/api/mcp`, `/api/developer/v1/*`, `/api/connect/oauth/*`, and `/.well-known/*` requests immediately return `503` while non-Connect routes stay `200`. In-flight requests already executing past the gate complete safely or are caught by `gateway.ts` Step 14b pre-mutation check.
- **App Rollback:** Redeploy `dpl_EjgpNCuxSV3E9mRJuojV2AJRuuuS`. All 3 migrations are purely additive and backward-compatible with Phase 4.
