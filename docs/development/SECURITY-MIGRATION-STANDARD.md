# StarX Flow Database Security Migration Standard

## Why Previous Checks Missed Production Exposure

1. **Permissive Hosted Default ACLs (`pg_default_acl`)**: On hosted Supabase, objects created by `postgres` in `public` automatically grant `ALL` on tables/sequences and `EXECUTE` on functions to `PUBLIC`, `anon`, and `authenticated`. Any migration that omits `ENABLE ROW LEVEL SECURITY` and `REVOKE ALL` leaves the object exposed over PostgREST immediately.
2. **Partial Replay in Older Tests**: Early PGlite tests only replayed migrations `001–008` and ran queries as superuser (`postgres`), never asserting RLS coverage across every table in `public` created by subsequent migrations (`20261206100000_commercial_architecture_v1.sql`, etc.).
3. **Production Drift**: Shared/external tables (`mail_*`, `device_tokens`) existed in production without corresponding local `CREATE TABLE` migrations.

Hardenings applied in `20261209010000`–`20261209050000` revoked default `PUBLIC`/`anon`/`authenticated` grants for new `public` objects created by `postgres` (`ALTER DEFAULT PRIVILEGES`) and moved internal `SECURITY DEFINER` RLS helpers into the non-exposed `private` schema.

---

## Mandatory Checklist for Every Future Migration

1. **Row-Level Security Required on Every Exposed Table**
   - Every `CREATE TABLE public.<name>` MUST include in the same migration:
     ```sql
     ALTER TABLE public.<name> ENABLE ROW LEVEL SECURITY;
     REVOKE ALL ON TABLE public.<name> FROM PUBLIC, anon, authenticated;
     GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.<name> TO service_role;
     ```
2. **Least-Privilege Client Access**
   - Backend-only tables (billing, credit reservations, rate-limit buckets, platform overrides, internal queues, mail secrets, webhook deliveries): grant ZERO client privileges (`anon`/`authenticated`), add a `COMMENT ON TABLE` noting intentional default-deny (`service_role` only).
   - Customer-readable tables: grant ONLY required verbs (`GRANT SELECT` etc.) to `authenticated`, enforce workspace/user ownership using strict disjunction `(organization_id IS NULL AND user_id = (SELECT auth.uid())) OR (organization_id IS NOT NULL AND organization_id IN (SELECT private.auth_user_org_ids()))` (never bare `user_id = auth.uid()` without `organization_id IS NULL`), require `private.is_org_admin(organization_id)` for destructive delete/admin actions on org-owned records, and keep sensitive mutations backend-only.
   - Note on Auth password policy: `src/lib/auth/passwordStrength.ts` provides lightweight client-side blocking for a small list of common weak passwords and email-reuse, supplementing Supabase Auth's length/complexity checks; it is NOT equivalent to server-side leaked-password protection (HaveIBeenPwned integration, gated behind Supabase Pro+).
3. **Functions & `SECURITY DEFINER` Hardening**
   - Always specify `SET search_path = ''` and schema-qualify every table/function reference (`public.*`, `private.*`, `pg_catalog.*`, `auth.uid()`).
   - Revoke `EXECUTE` from `PUBLIC, anon, authenticated` by default (`GRANT EXECUTE ... TO postgres, service_role`), or place internal `SECURITY DEFINER` RLS helpers exclusively in the non-exposed `private` schema.
   - Trigger functions (`RETURNS trigger`) MUST NEVER remain executable by `anon` or `authenticated`.
4. **Extensions**
   - Install relocatable extensions into `extensions` schema (`CREATE EXTENSION IF NOT EXISTS <ext> WITH SCHEMA extensions`), never `public`.
5. **Verification Gates**
   - Run `npm run test:security` and `npx tsx tests/test-database-security-remediation.ts` before pushing migrations, and `npx tsx scripts/verify-prod-db-security.ts` + `npx supabase issues --remote` after deploying migrations to production.
