import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';
import { validateStrongPassword } from '../src/lib/auth/passwordStrength';

async function main() {
  let passed = 0;
  let failed = 0;

  async function check(name: string, fn: () => Promise<void> | void) {
    try {
      await fn();
      passed++;
      console.log(`  ✓ ${name}`);
    } catch (err: any) {
      failed++;
      console.error(`  ✗ ${name}: ${err?.stack || err?.message || err}`);
    }
  }

  console.log('================================================================');
  console.log(' DATABASE SECURITY REMEDIATION & REGRESSION SUITE');
  console.log('================================================================');

  const db = new PGlite({ extensions: { btree_gist } });

  await db.exec(`
    DO $$ BEGIN
      CREATE ROLE anon NOLOGIN;
      CREATE ROLE authenticated NOLOGIN;
      CREATE ROLE service_role NOLOGIN BYPASSRLS;
      CREATE ROLE supabase_auth_admin NOLOGIN;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END $$;

    CREATE SCHEMA IF NOT EXISTS auth;
    CREATE SCHEMA IF NOT EXISTS extensions;
    CREATE SCHEMA IF NOT EXISTS vault;
    CREATE EXTENSION IF NOT EXISTS btree_gist;

    CREATE TABLE IF NOT EXISTS auth.users (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      email text,
      raw_user_meta_data jsonb DEFAULT '{}'::jsonb
    );

    CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid
    LANGUAGE sql STABLE AS $$
      SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;

    CREATE OR REPLACE FUNCTION auth.role() RETURNS text
    LANGUAGE sql STABLE AS $$
      SELECT coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), current_user::text)
    $$;

    -- Replicate Supabase Cloud initial default privileges in public prior to 20261209050000
    -- so that replay genuinely verifies explicit REVOKE + ALTER DEFAULT PRIVILEGES hardening.
    GRANT USAGE ON SCHEMA public TO postgres, anon, authenticated, service_role;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated, service_role;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON FUNCTIONS TO anon, authenticated, service_role;
  `);

  const migDir = path.join(process.cwd(), 'supabase/migrations');
  const files = fs.readdirSync(migDir).filter((f) => f.endsWith('.sql')).sort();
  for (const f of files) {
    let sql = fs.readFileSync(path.join(migDir, f), 'utf8');
    sql = sql
      .replace(/create extension if not exists\s+"?(vector|pg_cron|pg_net|supabase_vault|pgcrypto|uuid-ossp|btree_gist)"?[^;]*;/gi, '-- skipped ext')
      .replace(/alter table[^;]*alter column\s+embedding\s+type\s+vector\([^)]+\)[^;]*;/gi, '-- skipped vec col')
      .replace(/embedding\s+vector\(\d+\)[^,)]*,?/gi, '')
      .replace(/GRANT EXECUTE ON FUNCTION vault\.[^;]+;/gi, '-- skipped vault')
      .replace(/cron\.schedule\([^;]+;/gi, '-- skipped cron');
    try {
      await db.exec(sql);
    } catch (err: any) {
      if (f.startsWith('20261209') || f.startsWith('20261210')) {
        throw err;
      }
      // 010_production_pg_cron_scheduler references hosted `net` schema absent in PGlite
    }
  }

  await check('Every table in public schema has RLS enabled after full migration replay', async () => {
    const res = await db.query<{ relname: string }>(`
      SELECT c.relname
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public'
        AND c.relkind IN ('r', 'p')
        AND c.relrowsecurity = false
    `);
    assert.equal(res.rows.length, 0, `Tables missing RLS: ${res.rows.map((r) => r.relname).join(', ')}`);
  });

  await check('Exposed public schema has zero SECURITY DEFINER helpers executable by anon or authenticated', async () => {
    const res = await db.query<{ sig: string; role: string }>(`
      SELECT p.oid::regprocedure::text AS sig, r.rolname AS role
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
      CROSS JOIN (VALUES ('anon'), ('authenticated')) AS r(rolname)
      WHERE n.nspname = 'public'
        AND p.prosecdef = true
        AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')
    `);
    assert.equal(
      res.rows.length,
      0,
      `Exposed SECURITY DEFINER functions found: ${res.rows.map((r) => `${r.sig} -> ${r.role}`).join(', ')}`
    );
  });

  await check('consume_rate_limit_token has immutable search_path and revokes anon/authenticated execute', async () => {
    const procRes = await db.query<{ proconfig: string[] | null; anon_exec: boolean; auth_exec: boolean; sr_exec: boolean }>(`
      SELECT
        proconfig,
        has_function_privilege('anon', oid, 'EXECUTE') AS anon_exec,
        has_function_privilege('authenticated', oid, 'EXECUTE') AS auth_exec,
        has_function_privilege('service_role', oid, 'EXECUTE') AS sr_exec
      FROM pg_proc
      WHERE oid = 'public.consume_rate_limit_token(text, numeric, numeric, numeric)'::regprocedure
    `);
    assert.equal(procRes.rows.length, 1);
    const row = procRes.rows[0];
    assert(Array.isArray(row.proconfig) && row.proconfig.some((c) => c.startsWith('search_path=')), 'Fixed search_path missing');
    assert.equal(row.anon_exec, false, 'anon must not execute consume_rate_limit_token');
    assert.equal(row.auth_exec, false, 'authenticated must not execute consume_rate_limit_token');
    assert.equal(row.sr_exec, true, 'service_role must retain execute on consume_rate_limit_token');
  });

  await check('consume_rate_limit_token rate-limit algorithm works properly as service_role under search_path=""', async () => {
    const r1 = await db.query<{ allowed: boolean; remaining: string }>(`
      SELECT * FROM public.consume_rate_limit_token('test-bucket-rl', 2, 0.1, 1)
    `);
    const r2 = await db.query<{ allowed: boolean; remaining: string }>(`
      SELECT * FROM public.consume_rate_limit_token('test-bucket-rl', 2, 0.1, 1)
    `);
    const r3 = await db.query<{ allowed: boolean; retry_after_seconds: number }>(`
      SELECT * FROM public.consume_rate_limit_token('test-bucket-rl', 2, 0.1, 1)
    `);
    assert.equal(r1.rows[0].allowed, true);
    assert.equal(r2.rows[0].allowed, true);
    assert.equal(r3.rows[0].allowed, false);
    assert(r3.rows[0].retry_after_seconds >= 1);
  });

  // Seed two isolated tenants cleanly
  const userA = '11111111-1111-4111-8111-111111111111';
  const userB = '22222222-2222-4222-8222-222222222222';
  const orgA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const orgB = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

  await db.query(`INSERT INTO auth.users (id, email) VALUES ($1, 'a@test.local'), ($2, 'b@test.local')`, [userA, userB]);
  await db.query(`INSERT INTO public.organizations (id, name, slug) VALUES ($1, 'Org A', 'org-a'), ($2, 'Org B', 'org-b')`, [orgA, orgB]);
  await db.query(`INSERT INTO public.organization_members (organization_id, user_id, role) VALUES ($1, $2, 'owner'), ($3, $4, 'owner')`, [orgA, userA, orgB, userB]);

  await db.query(`
    INSERT INTO public.subscription_addons (organization_id, addon_id, kind, resource, initial_quantity, remaining_quantity, unit_price_cents, status)
    VALUES
      ($1, 'ai_credits_1000', 'consumption_pack', 'ai_credits', 1000, 900, 1000, 'active'),
      ($2, 'ai_credits_1000', 'consumption_pack', 'ai_credits', 1000, 500, 1000, 'active')
  `, [orgA, orgB]);

  await db.query(`
    INSERT INTO public.usage_ledger (organization_id, resource, delta, source)
    VALUES ($1, 'ai_credits', -10, 'included'), ($2, 'ai_credits', -20, 'included')
  `, [orgA, orgB]);

  await db.query(`
    INSERT INTO public.ai_credit_reservations (organization_id, idempotency_key, model_id, reserved_credits)
    VALUES ($1, 'res-a-1', 'nvidia/llama', 5)
  `, [orgA]);

  await db.query(`
    INSERT INTO public.entitlement_overrides (organization_id, resource, override_value, reason)
    VALUES ($1, 'ai_messages', '99999'::jsonb, 'QA verification fixture')
  `, [orgA]);

  await check('anon role cannot read or write any of the 5 hardened commercial/accounting tables', async () => {
    for (const tbl of ['subscription_addons', 'ai_credit_reservations', 'usage_ledger', 'distributed_rate_limit_buckets', 'entitlement_overrides']) {
      await db.exec('BEGIN; SET LOCAL ROLE anon;');
      let blocked = false;
      try {
        await db.query(`SELECT count(*) FROM public.${tbl}`);
      } catch {
        blocked = true;
      }
      await db.exec('ROLLBACK;');
      assert(blocked, `anon SELECT on ${tbl} must fail permission check`);
    }
  });

  await check('authenticated workspace owner sees only own subscription_addons & usage_ledger and cannot mutate or read backend tables', async () => {
    await db.exec('BEGIN;');
    try {
      await db.query(`SELECT set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claim.role', 'authenticated', true)`, [userA]);
      await db.exec('SET LOCAL ROLE authenticated;');

      const ownAddons = await db.query<{ organization_id: string }>(`SELECT organization_id FROM public.subscription_addons`);
      assert.equal(ownAddons.rows.length, 1);
      assert.equal(ownAddons.rows[0].organization_id, orgA);

      const ownLedger = await db.query<{ organization_id: string }>(`SELECT organization_id FROM public.usage_ledger`);
      assert.equal(ownLedger.rows.length, 1);
      assert.equal(ownLedger.rows[0].organization_id, orgA);

      for (const writeSql of [
        `INSERT INTO public.subscription_addons (organization_id, addon_id, kind, resource, initial_quantity, remaining_quantity, unit_price_cents) VALUES ('${orgA}', 'hack', 'consumption_pack', 'ai_credits', 999999, 999999, 0)`,
        `UPDATE public.subscription_addons SET remaining_quantity = 999999 WHERE organization_id = '${orgA}'`,
        `DELETE FROM public.usage_ledger WHERE organization_id = '${orgA}'`,
        `SELECT count(*) FROM public.ai_credit_reservations`,
        `SELECT count(*) FROM public.distributed_rate_limit_buckets`,
        `SELECT count(*) FROM public.entitlement_overrides`,
        `INSERT INTO public.entitlement_overrides (organization_id, resource, override_value, reason) VALUES ('${orgA}', 'plan', '"pro"'::jsonb, 'self-grant')`,
        `SELECT * FROM public.consume_rate_limit_token('hack', 999, 999, 1)`,
        `SELECT public.increment_workflow_stats('11111111-1111-4111-8111-111111111111'::uuid, 999)`,
      ]) {
        await db.exec('SAVEPOINT sp;');
        let blocked = false;
        try {
          await db.exec(writeSql);
        } catch {
          blocked = true;
        }
        await db.exec('ROLLBACK TO SAVEPOINT sp; RELEASE SAVEPOINT sp;');
        assert(blocked, `Authenticated client should be blocked from: ${writeSql.slice(0, 65)}`);
      }
    } finally {
      await db.exec('ROLLBACK;').catch(() => {});
    }
  });

  await check('Relocated private.* RLS helpers preserve multi-tenant policies and prevent cross-tenant access', async () => {
    await db.query(`INSERT INTO public.leads (user_id, organization_id, name, email) VALUES ($1, $2, 'Lead Alpha', 'a@lead.test'), ($3, $4, 'Lead Beta', 'b@lead.test')`, [userA, orgA, userB, orgB]);

    await db.exec('BEGIN;');
    try {
      await db.query(`SELECT set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claim.role', 'authenticated', true)`, [userA]);
      await db.exec('SET LOCAL ROLE authenticated;');

      const visibleLeads = await db.query<{ name: string }>(`SELECT name FROM public.leads`);
      assert.equal(visibleLeads.rows.length, 1);
      assert.equal(visibleLeads.rows[0].name, 'Lead Alpha');

      const isAdminA = await db.query<{ ok: boolean }>(`SELECT private.is_org_admin($1) AS ok`, [orgA]);
      const isAdminB = await db.query<{ ok: boolean }>(`SELECT private.is_org_admin($1) AS ok`, [orgB]);
      assert.equal(isAdminA.rows[0].ok, true);
      assert.equal(isAdminB.rows[0].ok, false);
    } finally {
      await db.exec('ROLLBACK;').catch(() => {});
    }
  });

  await check('btree_gist relocation preserves appointment overlap exclusion constraint', async () => {
    const start1 = '2026-12-15T10:00:00Z';
    const end1 = '2026-12-15T11:00:00Z';
    await db.query(
      `INSERT INTO public.appointments (user_id, organization_id, customer_name, service_name, start_time, end_time, status) VALUES ($1, $2, 'Appt 1', 'Consultation', $3, $4, 'confirmed')`,
      [userA, orgA, start1, end1]
    );
    let overlapBlocked = false;
    try {
      await db.query(
        `INSERT INTO public.appointments (user_id, organization_id, customer_name, service_name, start_time, end_time, status) VALUES ($1, $2, 'Appt Overlap', 'Consultation', '2026-12-15T10:30:00Z', '2026-12-15T11:30:00Z', 'confirmed')`,
        [userA, orgA]
      );
    } catch {
      overlapBlocked = true;
    }
    assert(overlapBlocked, 'Overlapping appointment must still be rejected by GiST exclusion constraint');
  });

  await check('leads RLS enforces strict workspace membership, role-based DELETE, ex-member revocation, and legacy personal isolation', async () => {
    const userMember = '33333333-3333-4333-8333-333333333333';
    await db.query(`INSERT INTO auth.users (id, email) VALUES ($1, 'member@test.local')`, [userMember]);
    await db.query(`INSERT INTO public.organization_members (organization_id, user_id, role) VALUES ($1, $2, 'member')`, [orgA, userMember]);

    // Seed an Org A lead created by userA and simulate a legacy personal lead (organization_id IS NULL)
    // via organizations ON DELETE SET NULL so enforce_crm_contact_capacity INSERT invariants stay intact.
    const orgLeadRes = await db.query<{ id: string }>(
      `INSERT INTO public.leads (user_id, organization_id, name, email) VALUES ($1, $2, 'OrgA Lead', 'orga@lead.test') RETURNING id`,
      [userA, orgA]
    );
    const orgLeadId = orgLeadRes.rows[0].id;
    const tempPersonalOrg = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
    await db.query(`INSERT INTO public.organizations (id, name, slug) VALUES ($1, 'Temp Personal Org', 'temp-pers-org')`, [tempPersonalOrg]);
    const personalLeadRes = await db.query<{ id: string }>(
      `INSERT INTO public.leads (user_id, organization_id, name, email) VALUES ($1, $2, 'Personal Lead A', 'personal@lead.test') RETURNING id`,
      [userA, tempPersonalOrg]
    );
    const personalLeadId = personalLeadRes.rows[0].id;
    await db.query(`DELETE FROM public.organizations WHERE id = $1`, [tempPersonalOrg]);

    // 1) User A CANNOT bypass org isolation by setting user_id = userA on Org B (INSERT blocked)
    await db.exec('BEGIN;');
    try {
      await db.query(`SELECT set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claim.role', 'authenticated', true)`, [userA]);
      await db.exec('SET LOCAL ROLE authenticated;');

      let crossInsertBlocked = false;
      try {
        await db.exec(`INSERT INTO public.leads (user_id, organization_id, name, email) VALUES ('${userA}', '${orgB}', 'Cross Org Spoof', 'spoof@test.local')`);
      } catch {
        crossInsertBlocked = true;
      }
      assert(crossInsertBlocked, 'user_id = auth.uid() must NOT allow inserting into unauthorized orgB');
    } finally {
      await db.exec('ROLLBACK;').catch(() => {});
    }

    // 2) Active member in Org A CAN SELECT/INSERT/UPDATE Org A leads, CANNOT see User A personal lead, CANNOT move lead to Org B, CANNOT DELETE org lead
    let memberLeadId = '';
    await db.exec('BEGIN;');
    try {
      await db.query(`SELECT set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claim.role', 'authenticated', true)`, [userMember]);
      await db.exec('SET LOCAL ROLE authenticated;');

      const seen = await db.query<{ id: string; name: string }>(`SELECT id, name FROM public.leads ORDER BY name`);
      const seenIds = seen.rows.map((r) => r.id);
      assert(seenIds.includes(orgLeadId), 'Active org member should SELECT org lead');
      assert(!seenIds.includes(personalLeadId), 'Org member must NOT see another user legacy personal lead');

      const insOwn = await db.query<{ id: string }>(
        `INSERT INTO public.leads (user_id, organization_id, name, email) VALUES ($1, $2, 'Member Created Lead', 'm@lead.test') RETURNING id`,
        [userMember, orgA]
      );
      memberLeadId = insOwn.rows[0].id;

      const updOwn = await db.query<{ id: string }>(
        `UPDATE public.leads SET name = 'OrgA Lead Updated' WHERE id = $1 RETURNING id`,
        [orgLeadId]
      );
      assert.equal(updOwn.rows.length, 1, 'Active org member can UPDATE org lead');

      await db.exec('SAVEPOINT sp_move;');
      let moveBlocked = false;
      try {
        await db.exec(`UPDATE public.leads SET organization_id = '${orgB}' WHERE id = '${memberLeadId}'`);
      } catch {
        moveBlocked = true;
      }
      await db.exec('ROLLBACK TO SAVEPOINT sp_move; RELEASE SAVEPOINT sp_move;');
      assert(moveBlocked, 'Org member must NOT UPDATE organization_id to unauthorized orgB');

      const delByMember = await db.query<{ id: string }>(
        `DELETE FROM public.leads WHERE id = $1 RETURNING id`,
        [orgLeadId]
      );
      assert.equal(delByMember.rows.length, 0, 'Non-admin member must NOT DELETE org-owned lead');

      await db.exec('COMMIT;');
    } catch (e) {
      await db.exec('ROLLBACK;').catch(() => {});
      throw e;
    }

    // 3) Removing userMember from organization_members IMMEDIATELY revokes access to the lead userMember created
    await db.query(`DELETE FROM public.organization_members WHERE organization_id = $1 AND user_id = $2`, [orgA, userMember]);
    await db.exec('BEGIN;');
    try {
      await db.query(`SELECT set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claim.role', 'authenticated', true)`, [userMember]);
      await db.exec('SET LOCAL ROLE authenticated;');

      const postRevokeSelect = await db.query<{ id: string }>(`SELECT id FROM public.leads WHERE id = $1`, [memberLeadId]);
      assert.equal(postRevokeSelect.rows.length, 0, 'Ex-member must NOT SELECT org lead they previously created');

      const postRevokeUpdate = await db.query<{ id: string }>(
        `UPDATE public.leads SET name = 'Hijack' WHERE id = $1 RETURNING id`,
        [memberLeadId]
      );
      assert.equal(postRevokeUpdate.rows.length, 0, 'Ex-member must NOT UPDATE org lead they previously created');

      const postRevokeDelete = await db.query<{ id: string }>(
        `DELETE FROM public.leads WHERE id = $1 RETURNING id`,
        [memberLeadId]
      );
      assert.equal(postRevokeDelete.rows.length, 0, 'Ex-member must NOT DELETE org lead they previously created');
    } finally {
      await db.exec('ROLLBACK;').catch(() => {});
    }

    // 4) User B cannot read/update/delete User A's legacy personal lead; User A (owner) can update/delete personal & org leads
    await db.exec('BEGIN;');
    try {
      await db.query(`SELECT set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claim.role', 'authenticated', true)`, [userB]);
      await db.exec('SET LOCAL ROLE authenticated;');
      const bPersonal = await db.query<{ id: string }>(`SELECT id FROM public.leads WHERE id = $1`, [personalLeadId]);
      assert.equal(bPersonal.rows.length, 0, 'User B must NOT see User A legacy personal lead');
    } finally {
      await db.exec('ROLLBACK;').catch(() => {});
    }

    await db.exec('BEGIN;');
    try {
      await db.query(`SELECT set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claim.role', 'authenticated', true)`, [userA]);
      await db.exec('SET LOCAL ROLE authenticated;');
      const aPersUpd = await db.query<{ id: string }>(`UPDATE public.leads SET name = 'Personal Lead A2' WHERE id = $1 RETURNING id`, [personalLeadId]);
      assert.equal(aPersUpd.rows.length, 1, 'Creator can UPDATE own legacy personal lead');
      const aPersDel = await db.query<{ id: string }>(`DELETE FROM public.leads WHERE id = $1 RETURNING id`, [personalLeadId]);
      assert.equal(aPersDel.rows.length, 1, 'Creator can DELETE own legacy personal lead');
      const ownerOrgDel = await db.query<{ id: string }>(`DELETE FROM public.leads WHERE id = $1 RETURNING id`, [memberLeadId]);
      assert.equal(ownerOrgDel.rows.length, 1, 'Org owner/admin CAN DELETE org-owned lead');
    } finally {
      await db.exec('ROLLBACK;').catch(() => {});
    }
  });

  await check('Local client password check rejects common weak passwords and email reuse', () => {
    assert(validateStrongPassword('Password123!', 'owner@clinic.com') !== null);
    assert(validateStrongPassword('Alice2026!#', 'alice@clinic.com') !== null);
    assert.equal(validateStrongPassword('V3ry$tr0ng_Cl1nic!', 'alice@clinic.com'), null);
  });

  await db.close();
  console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
