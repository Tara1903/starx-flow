# StarX Connect V1 — Release & Recovery Runbook (M26–M27)

> **Status:** Runbook draft from M02 planning. **Do NOT execute hosted steps until explicit M26 founder authorization.**

## 1. M26 Pre-Release Gate (Stop Before Mutation)
1. Verify release candidate SHA descends directly from current `origin/main` (`e1e2d909a007600ecbc2a50576f816026b3e1300`) with ZERO Push Protection literals.
2. Verify exact SHA-256 hashes of all 3 additive migrations (`20261223010000`, `20261223020000`, `20261223030000`).
3. Verify hosted Supabase ledger (`74` → `77`), RLS enabled on all new tables, `0` `anon`/`authenticated` table/column/RPC grants.
4. Verify required Vercel production env vars exist (names only, never printed):
   - `CONNECT_OAUTH_SIGNING_SECRET` (new dedicated `>= 32`-byte CSPRNG secret — NEVER reuse `SUPABASE_SERVICE_ROLE_KEY`!)
   - `WEB_CHAT_SESSION_SECRET` (dedicated secret for widget guest token hardening!)
   - `CONNECT_ENABLED`, `CONNECT_MCP_ENABLED`, `CONNECT_DEV_API_ENABLED` (default `false` until smoke passes!).
5. Confirm full CI + Playwright + 60-scenario matrix + honest weighted score (`target 9.7/10`, `₹0` spend).

## 2. M27 Controlled Release Sequence (After Approval)
1. Create local rollback branch pointing to current `origin/main`.
2. Apply approved 3 migrations transactionally (`BEGIN; <file>; INSERT INTO supabase_migrations.schema_migrations (version, name); COMMIT;`) — NO blanket `supabase db push`.
3. Verify hosted PG `17.6` schema, RLS, grants, and rolled-back RPC smoke (`consume_connect_auth_code`, `rotate_connect_refresh_token`, `admit_connect_rate_limit`).
4. Push clean commit to `main`; wait for automated GitHub Actions `Vercel Production Release` (zero manual Vercel promotion).
5. Verify `/api/health` (`200`), existing business routes (`200`), and `/api/mcp` still `503` while flag is off.
6. Flip `connect.global_enabled = true` + env flags strictly after pre-activation checks pass.
7. Execute hosted smoke: PRM/AS metadata, OAuth PKCE flow on isolated synthetic org `f51a70d3-b88d-43e5-a816-ca96e7f2fdb1` (never touching customer orgs!), real tool execution, tenant isolation, revocation, clean restore.
8. Execute only explicitly approved free directory submissions (OpenAI after owner ID verify, Official MCP Registry via GitHub OIDC, Antigravity partner intake).

## 3. Emergency Disable & Rollback
- **Instant Kill Switch (`< 5s`, zero redeploy):** Flip DB flag `connect.global_enabled = false` → `/api/mcp`, `/api/developer/v1/*`, `/api/connect/oauth/token` immediately fail closed (`503`) without affecting CRM, Inbox, Calendar, Autopilot, Workforce, or public site!
- **App Rollback:** Redeploy prior `dpl_EjgpNCuxSV3E9mRJuojV2AJRuuuS` — additive migrations remain backward-compatible with Phase 4 code.
