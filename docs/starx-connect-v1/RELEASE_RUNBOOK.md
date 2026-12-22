# StarX Connect V1 — Release & Recovery Runbook (M26–M27)

> **Status:** **M26 Ready for Founder Review.** Do NOT execute hosted steps until explicit founder authorization.

## 1. M26 Pre-Release Gate (Verified Locally)
1. Release candidate on `feat/starx-connect-v1` descends cleanly from `origin/main` (`e1e2d909a007600ecbc2a50576f816026b3e1300`) with zero secret-scan hits.
2. Exact SHA-256 hashes of the 3 additive migrations:
   - `20261223010000_connect_v1_oauth_and_clients.sql`: `8B8ECCB9B3C122502BCAA5582323A337978B8DDD6DA3B30725800E45F78B9C4B`
   - `20261223020000_connect_v1_onboarding_and_trials.sql`: `C80C18B91D9DDA3554FA110D0AD36BA68A9AA73C23B899307630D12642395517`
   - `20261223030000_connect_v1_usage_analytics_and_pubs.sql`: `9BD9DF1564920A0BB6E173C53FE20E272DEE44AED7B955CDDD7666FA5FAD17AD`
3. Hosted Supabase ledger (read-only baseline): `74` → `77` after approval. All `11` new `connect_*` tables have RLS enabled and `0` `anon`/`authenticated` grants.
4. Required Vercel production env vars (names only — never printed):
   - `CONNECT_OAUTH_SIGNING_SECRET` (new dedicated `>= 32`-byte CSPRNG secret — NEVER reuse `SUPABASE_SERVICE_ROLE_KEY`)
   - `WEB_CHAT_SESSION_SECRET` (dedicated CSPRNG secret for widget guest token hardening; coordinate rotation window so existing anonymous guest cookies aren't silently broken)
   - `CONNECT_ENABLED=false`, `CONNECT_MCP_ENABLED=false`, `CONNECT_DEV_API_ENABLED=false` (default disabled until smoke passes)

## 2. M27 Controlled Release Sequence (After Explicit Founder Approval)
1. Create local rollback ref pointing to `origin/main` (`e1e2d909a007600ecbc2a50576f816026b3e1300`).
2. Apply only the 3 approved migrations transactionally (`BEGIN; <file>; INSERT INTO supabase_migrations.schema_migrations (version, name); COMMIT;`) — NO blanket `supabase db push`.
3. Verify hosted PG `17.6` schema, RLS (`11/11`), grants (`0`), default `false` flags, and rolled-back RPC smoke.
4. Merge/push clean branch commit to `main`; wait for automated GitHub Actions `Vercel Production Release` (zero manual Vercel promotion).
5. Confirm `/api/health` (`200`), existing business routes (`200`), and `/api/mcp` still `503` while flags remain `false`.
6. Enable `CONNECT_ENABLED`, `CONNECT_MCP_ENABLED`, `CONNECT_DEV_API_ENABLED` and flip `connect.global_enabled = true`, `connect.mcp_enabled = true`, `connect.dev_api_enabled = true`.
7. Execute hosted smoke on isolated synthetic org `f51a70d3-b88d-43e5-a816-ca96e7f2fdb1` (never customer orgs): PRM/AS metadata, OAuth PKCE flow, `initialize` → `tools/list` → `tools/call`, cross-tenant denial, immediate revocation, real-host interop (Codex / Antigravity / Claude Code / VS Code / Cursor / Windsurf), clean restore.
8. Submit only approved `₹0` directories (Official MCP Registry via GitHub OIDC, Antigravity partner intake, OpenAI after owner verification). Keep Claude Directory Portal paused unless paid plan authorized.

## 3. Emergency Disable & Rollback
- **Instant Kill Switch (`< 5s`, zero redeploy):** Flip `public.feature_flags` row `connect.global_enabled = false` → `/api/mcp`, `/api/developer/v1/*`, `/api/connect/oauth/*` immediately return `503` without affecting CRM, Inbox, Calendar, Autopilot, Workforce, or public site.
- **App Rollback:** Redeploy `dpl_EjgpNCuxSV3E9mRJuojV2AJRuuuS`. All 3 migrations are purely additive and backward-compatible with Phase 4 code.
