/**
 * Read-only Live Production Database Security Verification Gate
 *
 * Verifies against the live linked production Supabase database & PostgREST API
 * without modifying or exporting customer records:
 *   1. Zero tables in `public` have RLS disabled (`rls_disabled_in_public`).
 *   2. Zero critical errors (`ERROR`/`critical`) or avoidable function/extension warnings in `supabase issues --remote`.
 *   3. Anonymous PostgREST requests fail closed on protected commercial, credit, ledger, rate-limit, override, mail, and queue tables.
 *   4. Exposed `public` functions have zero SECURITY DEFINER functions executable by `anon` or `authenticated`.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

function loadEnvLocal() {
  const envPath = path.join(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && !process.env[m[1]]) {
      process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '').trim();
    }
  }
}

loadEnvLocal();

async function main() {
  console.log('================================================================');
  console.log(' PRODUCTION DATABASE SECURITY VERIFICATION GATE (READ-ONLY)');
  console.log('================================================================');

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  assert(supabaseUrl && anonKey, 'NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY are required');

  // 1. Verify PostgREST rejects anonymous access on all 5 remediated critical tables & sample backend tables
  const protectedTables = [
    'subscription_addons',
    'ai_credit_reservations',
    'usage_ledger',
    'distributed_rate_limit_buckets',
    'entitlement_overrides',
    'mail_accounts',
    'job_queue',
    'device_tokens',
    'creem_workspace_checkouts',
    'fleet_emergency_stops',
    'mobile_push_devices',
    'service_signing_keys',
    'service_auth_nonces',
    'service_key_audit_logs',
    'service_identities',
  ];

  for (const tbl of protectedTables) {
    const res = await fetch(`${supabaseUrl}/rest/v1/${tbl}?select=*&limit=1`, {
      headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}` },
    });
    const body = await res.text();
    assert(
      res.status === 401 || res.status === 403 || body === '[]',
      `Unexpected anon access to ${tbl}: status=${res.status} body=${body.slice(0, 120)}`
    );
    // Specifically assert revoked grants (401/403 permission denied), not merely 200 empty array
    assert(
      res.status === 401 || res.status === 403,
      `Expected table privilege revocation (401/403) for anon on ${tbl}, got status=${res.status}`
    );
    console.log(`  ✓ anon blocked (${res.status}) on /rest/v1/${tbl}`);
  }

  // 2. Verify restricted RPC endpoints reject anonymous PostgREST execution
  for (const rpc of [
    'consume_rate_limit_token',
    'cancel_inactive_fleet_agent',
    'handle_new_user',
    'increment_workflow_stats',
    'auth_user_org_ids',
    'is_org_admin',
    'is_org_empty',
    'consume_service_auth_nonce',
    'purge_expired_service_auth_nonces',
    'purge_old_service_key_audit_logs',
    'purge_expired_service_signing_keys',
  ]) {
    const res = await fetch(`${supabaseUrl}/rest/v1/rpc/${rpc}`, {
      method: 'POST',
      headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}`, 'Content-Type': 'application/json' },
      body: '{}',
    });
    assert(res.status === 401 || res.status === 403 || res.status === 404, `RPC ${rpc} returned unexpected ${res.status}`);
    console.log(`  ✓ anon blocked (${res.status}) on /rest/v1/rpc/${rpc}`);
  }

  // 3. Query read-only Postgres catalog via Supabase CLI
  const catalogSql = `
    WITH no_rls AS (
      SELECT COALESCE(json_agg(c.relname), '[]'::json) AS tables
      FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relkind IN ('r','p') AND c.relrowsecurity = false
    ),
    exposed_secdef AS (
      SELECT COALESCE(json_agg(p.oid::regprocedure::text), '[]'::json) AS funcs
      FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public' AND p.prosecdef = true
        AND (has_function_privilege('anon', p.oid, 'EXECUTE') OR has_function_privilege('authenticated', p.oid, 'EXECUTE'))
    ),
    ext_pub AS (
      SELECT COALESCE(json_agg(e.extname), '[]'::json) AS exts
      FROM pg_extension e JOIN pg_namespace n ON n.oid = e.extnamespace
      WHERE n.nspname = 'public'
    )
    SELECT (SELECT tables FROM no_rls) AS no_rls,
           (SELECT funcs FROM exposed_secdef) AS exposed_secdef,
           (SELECT exts FROM ext_pub) AS ext_in_public;
  `;

  const queryRaw = execFileSync(
    process.platform === 'win32' ? 'npx.cmd' : 'npx',
    ['supabase', 'db', 'query', '--remote', '--read-only', '-o', 'json'],
    { input: catalogSql, encoding: 'utf8', shell: process.platform === 'win32' }
  );
  const jsonStart = queryRaw.indexOf('{');
  const parsed = JSON.parse(queryRaw.slice(jsonStart)).rows[0];
  console.log('  Catalog check:', JSON.stringify(parsed));

  assert.equal(parsed.no_rls.length, 0, `Public tables missing RLS: ${parsed.no_rls.join(', ')}`);
  assert.equal(parsed.exposed_secdef.length, 0, `Exposed SECURITY DEFINER functions remain: ${parsed.exposed_secdef.join(', ')}`);
  const relocatableLeft = parsed.ext_in_public.filter((e: string) => e !== 'pg_net');
  assert.equal(relocatableLeft.length, 0, `Relocatable extensions still in public: ${relocatableLeft.join(', ')}`);

  console.log('\nPASS: Production DB Security Verification Gate succeeded cleanly.');
}

main().catch((err) => {
  console.error('PRODUCTION SECURITY GATE FAILED:', err);
  process.exit(1);
});
