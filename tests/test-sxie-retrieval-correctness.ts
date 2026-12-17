import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';
import { openStandalonePg } from './fixtures/sxie-standalone-pg.mjs';

async function main() {
  const tcp = process.argv.includes('--tcp');
  const db = (tcp ? await openStandalonePg() : new PGlite({ extensions: { btree_gist } })) as PGlite;
  const migDir = join(process.cwd(), 'supabase', 'migrations');
  const files = (await readdir(migDir)).filter((f) => f.endsWith('.sql')).sort();

  try {
    await db.exec(`
      create extension btree_gist;
      create schema auth; create schema cron; create schema net; create schema vault; create schema extensions;
      create role authenticated; create role anon; create role service_role; create role supabase_auth_admin;
      create table auth.users (id uuid primary key default gen_random_uuid(), email text unique, created_at timestamptz default now(), raw_user_meta_data jsonb, raw_app_meta_data jsonb);
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      create function auth.role() returns text language sql stable as $$ select coalesce(current_setting('request.jwt.claim.role', true), 'anon') $$;
      create function uuid_generate_v4() returns uuid language sql as $$ select gen_random_uuid() $$;
      create table cron.job(jobid bigint generated always as identity, jobname text, schedule text, command text);
      create function cron.unschedule(id bigint) returns boolean language sql as $$ select true $$;
      create function cron.schedule(n text, s text, c text) returns bigint language sql as $$ insert into cron.job(jobname, schedule, command) values(n, s, c) returning jobid $$;
    `);

    for (const file of files) {
      const raw = await readFile(join(migDir, file), 'utf8');
      const compatible = raw
        .replace(/create\s+extension\s+if\s+not\s+exists\s+(?:"?(?:btree_gist|uuid-ossp|pgcrypto|pg_cron|pg_net|supabase_vault|vector)"?)\b"?[^;]*;/gi, '')
        .replace(/\bvector\(\d+\)/gi, 'text');
      await db.exec(compatible);
    }

    const orgA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const orgB = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
    const staffA = '11111111-1111-4111-8111-111111111111';
    const staffB = '22222222-2222-4222-8222-222222222222';

    await db.query(`INSERT INTO auth.users(id, email) VALUES ($1, 'a@example.com'), ($2, 'b@example.com')`, [staffA, staffB]);
    await db.query(`INSERT INTO public.organizations(id, name, slug, plan) VALUES ($1, 'Alpha Clinic', 'alpha-clinic', 'starter'), ($2, 'Beta Salon', 'beta-salon', 'starter')`, [orgA, orgB]);
    await db.query(`INSERT INTO public.organization_members(organization_id, user_id, role) VALUES ($1, $3, 'owner'), ($2, $4, 'owner')`, [orgA, orgB, staffA, staffB]);

    const insertDoc = async (opts: {
      id: string;
      orgId: string | null;
      userId: string;
      title: string;
      content: string;
      status?: string;
      sourceStatus?: string;
      audience?: string;
      supersededBy?: string | null;
      version?: number;
    }) => {
      const chunkId = opts.id.replace(/^0/, '1');
      await db.query(
        `INSERT INTO public.knowledge_documents(id, user_id, organization_id, title, document_type, content, status, source_status, publication_audience, superseded_by, version)
         VALUES ($1, $2, $3, $4, 'faq', $5, $6, $7, $8, $9, $10)`,
        [
          opts.id,
          opts.userId,
          opts.orgId,
          opts.title,
          opts.content,
          opts.status ?? 'indexed',
          opts.sourceStatus ?? 'active',
          opts.audience ?? 'customer',
          opts.supersededBy ?? null,
          opts.version ?? 1,
        ]
      );
      await db.query(
        `INSERT INTO public.knowledge_chunks(id, document_id, user_id, organization_id, chunk_index, chunk_content, token_count)
         VALUES ($1, $2, $3, $4, 0, $5, 20)`,
        [chunkId, opts.id, opts.userId, opts.orgId, opts.content]
      );
    };

    // 1. Seed 240 low-density filler docs (>160 cutoff) all containing "policy" once
    for (let i = 0; i < 240; i++) {
      await insertDoc({
        id: `00000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`,
        orgId: orgA,
        userId: staffA,
        title: `General Note #${i}`,
        content: `General overview handbook with single policy reference item ${i}.`,
      });
    }

    // 2. Insert high-relevance tail doc #241 (well past physical row 160) & rare-fact doc #242
    const tailAuthoritativeId = '00000000-0000-4000-8000-000000009001';
    await insertDoc({
      id: tailAuthoritativeId,
      orgId: orgA,
      userId: staffA,
      title: 'Authoritative Cancellation & Refund Policy',
      content: 'Cancellation policy and refund policy: policy requires 24 hours notice; full deposit refund policy applies cleanly.',
      version: 2,
    });

    const rareFactId = '00000000-0000-4000-8000-000000009002';
    await insertDoc({
      id: rareFactId,
      orgId: orgA,
      userId: staffA,
      title: 'Rare Zirconia Crown Warranty',
      content: 'Zirconia crown coverage carries a 7-year rare warranty policy XQ91.',
    });

    // 3. Conflicting pricing docs
    const priceAId = '00000000-0000-4000-8000-000000009003';
    const priceBId = '00000000-0000-4000-8000-000000009004';
    await insertDoc({
      id: priceAId,
      orgId: orgA,
      userId: staffA,
      title: 'Price Guide 2026',
      content: 'Laser whitening treatment price is $180 standard rate.',
    });
    await insertDoc({
      id: priceBId,
      orgId: orgA,
      userId: staffA,
      title: 'Seasonal Promo Sheet',
      content: 'Laser whitening promotional price is $140 discount rate.',
    });
    await db.query(
      `INSERT INTO public.workspace_knowledge_conflicts(organization_id, fact_key, doc_a_id, doc_b_id, summary, severity, status)
       VALUES ($1, 'pricing.laser-whitening', $2, $3, 'Conflicting laser whitening prices: $180 vs $140', 'high', 'open')`,
      [orgA, priceAId, priceBId]
    );

    // 4. Staff-only, Archived, Draft, Superseded docs
    const staffOnlyId = '00000000-0000-4000-8000-000000009005';
    await insertDoc({
      id: staffOnlyId,
      orgId: orgA,
      userId: staffA,
      title: 'Internal Escalation Playbook',
      content: '[STAFF ONLY] Internal margin override code OMEGA-99 policy.',
      audience: 'staff',
    });

    const draftId = '00000000-0000-4000-8000-000000009006';
    await insertDoc({
      id: draftId,
      orgId: orgA,
      userId: staffA,
      title: 'Draft Secret Pricing',
      content: 'Unpublished draft SECRET-DRAFT-987 price $999 policy.',
      sourceStatus: 'draft',
    });

    const archivedId = '00000000-0000-4000-8000-000000009007';
    await insertDoc({
      id: archivedId,
      orgId: orgA,
      userId: staffA,
      title: 'Archived Old Handbook',
      content: 'Legacy archived discount code ZZZ-OLD policy.',
      sourceStatus: 'archived',
    });

    const supersededOldId = '00000000-0000-4000-8000-000000009008';
    await insertDoc({
      id: supersededOldId,
      orgId: orgA,
      userId: staffA,
      title: 'Superseded Edition v1',
      content: 'Old superseded zirconia rate $50 before update.',
      supersededBy: rareFactId,
    });

    // 5. Multilingual documents (German, Hindi Devanagari with nukta सफ़ाई, Japanese)
    const multiId = '00000000-0000-4000-8000-000000009009';
    await insertDoc({
      id: multiId,
      orgId: orgA,
      userId: staffA,
      title: 'Multilingual Care Guide',
      content: 'Öffnungszeiten Café Straße 09:00-18:00. दांत सफ़ाई कीमत ₹1500. ホワイトニング 料金 ¥18000.',
    });

    // 6. Overlapping content in Organization B (must remain strictly isolated)
    const orgBOverlapId = '00000000-0000-4000-8000-000000009010';
    await insertDoc({
      id: orgBOverlapId,
      orgId: orgB,
      userId: staffB,
      title: 'Beta Exclusive Policy',
      content: 'Beta Salon exclusive policy BETA-SECRET cancellation policy zirconia XQ91.',
    });

    // --- VERIFICATIONS ---
    // A. Tail document outside initial 160 rows MUST rank #1 on broad "policy" query
    const tailCustomer = await db.query(
      `SELECT document_id, title FROM public.sxie_customer_grounded_knowledge($1, 'policy', 5)`,
      [orgA]
    );
    assert.equal(tailCustomer.rows[0]?.document_id, tailAuthoritativeId, 'Tail doc #241 must not be truncated by candidate cutoff');

    const tailStaff = await db.query(
      `SELECT document_id, title FROM public.sxie_search_workspace_knowledge($1, $2, 'policy', 5)`,
      [orgA, staffA]
    );
    assert.equal(tailStaff.rows[0]?.document_id, tailAuthoritativeId, 'Staff search must return tail doc #241 first');

    // B. Rare fact past 160 rows
    const rareRes = await db.query(
      `SELECT document_id FROM public.sxie_customer_grounded_knowledge($1, 'XQ91 zirconia', 5)`,
      [orgA]
    );
    assert.deepEqual(rareRes.rows.map((r: any) => r.document_id), [rareFactId]);

    // C. Conflicting pricing flagged accurately (open conflict = true)
    const conflictRes = await db.query(
      `SELECT document_id, has_open_conflict FROM public.sxie_customer_grounded_knowledge($1, 'laser whitening', 6)`,
      [orgA]
    );
    assert.equal(conflictRes.rows.length, 2);
    assert.ok(conflictRes.rows.every((r: any) => r.has_open_conflict === true), 'Conflicting pricing docs must flag has_open_conflict=true');

    // D. Staff-only excluded for customers, visible for workspace staff
    const staffOnlyCust = await db.query(
      `SELECT document_id FROM public.sxie_customer_grounded_knowledge($1, 'OMEGA-99', 5)`,
      [orgA]
    );
    assert.equal(staffOnlyCust.rows.length, 0, 'Staff-only doc must be invisible to customer search');
    const staffOnlyLegacy = await db.query(
      `SELECT document_id FROM public.search_knowledge_chunks_fts($1, $2, 'OMEGA-99', 5)`,
      [staffA, orgA]
    );
    assert.equal(staffOnlyLegacy.rows.length, 0, 'Staff-only doc must be invisible to legacy customer FTS');
    const staffOnlyInternal = await db.query(
      `SELECT document_id FROM public.sxie_search_workspace_knowledge($1, $2, 'OMEGA-99', 5)`,
      [orgA, staffA]
    );
    assert.equal(staffOnlyInternal.rows[0]?.document_id, staffOnlyId, 'Staff search must surface internal playbook');

    // E. Draft / Archived / Superseded excluded everywhere
    for (const term of ['ZZZ-OLD', 'SECRET-DRAFT-987']) {
      const custHidden = await db.query(`SELECT document_id FROM public.sxie_customer_grounded_knowledge($1, $2, 5)`, [orgA, term]);
      const staffHidden = await db.query(`SELECT document_id FROM public.sxie_search_workspace_knowledge($1, $2, $3, 5)`, [orgA, staffA, term]);
      assert.equal(custHidden.rows.length, 0, `Archived/draft query "${term}" leaked to customer search`);
      assert.equal(staffHidden.rows.length, 0, `Archived/draft query "${term}" leaked to staff search`);
    }
    const supersededCheck = await db.query(`SELECT document_id FROM public.sxie_customer_grounded_knowledge($1, 'superseded', 5)`, [orgA]);
    assert.equal(supersededCheck.rows.length, 0, 'Superseded document version must be excluded');
    const neverNonActive = await db.query(`SELECT document_id FROM public.sxie_customer_grounded_knowledge($1, 'price $999 $50', 15)`, [orgA]);
    assert.ok(!neverNonActive.rows.some((r: any) => [draftId, archivedId, supersededOldId].includes(r.document_id)));

    // F. Multilingual Indic combining-mark (Devanagari सफ़ाई), German ß, Japanese CJK
    for (const mlQuery of ['सफ़ाई कीमत', 'Straße Öffnungszeiten', 'ホワイトニング 料金']) {
      const mlRes = await db.query(`SELECT document_id FROM public.sxie_customer_grounded_knowledge($1, $2, 5)`, [orgA, mlQuery]);
      assert.equal(mlRes.rows[0]?.document_id, multiId, `Multilingual query "${mlQuery}" failed`);
    }

    // G. Multi-org overlapping content isolation & unauthorized membership rejection
    const crossOrg = await db.query(`SELECT document_id FROM public.sxie_customer_grounded_knowledge($1, 'BETA-SECRET', 5)`, [orgA]);
    assert.equal(crossOrg.rows.length, 0, 'Org B overlapping/secret content leaked to Org A');
    await assert.rejects(
      () => db.query(`SELECT * FROM public.sxie_search_workspace_knowledge($1, $2, 'policy', 5)`, [orgA, staffB]),
      /Workspace membership required/
    );

    if (process.argv.includes('--rank-projection-trial')) {
      const personalA = '00000000-0000-4000-8000-000000009011';
      const personalB = '00000000-0000-4000-8000-000000009012';
      const personalQuery = 'unassigned rate';
      await insertDoc({ id: personalA, orgId: null, userId: staffA, title: 'Personal A', content: personalQuery });
      await insertDoc({ id: personalB, orgId: null, userId: staffB, title: 'Personal B', content: personalQuery });

      const grantsQuery = `
        SELECT function_name, role_name,
          has_function_privilege(role_name, function_name, 'EXECUTE') AS can_execute
        FROM unnest(ARRAY[
          'public.sxie_search_workspace_knowledge(uuid,uuid,text,integer)',
          'public.sxie_customer_grounded_knowledge(uuid,text,integer)',
          'public.search_knowledge_chunks_fts(uuid,uuid,text,integer)'
        ]) AS fn(function_name)
        CROSS JOIN unnest(ARRAY['anon','authenticated','service_role']) AS role(role_name)
        ORDER BY function_name, role_name`;
      const priorGrants = await db.query(grantsQuery);
      assert.equal(priorGrants.rows.length, 9);

      const baseline = await readFile(join(migDir, '20261217030000_sxie_v3_search_accuracy_fix.sql'), 'utf8');
      await db.exec('CREATE SCHEMA sxie_baseline;');
      await db.exec(baseline.replaceAll('CREATE OR REPLACE FUNCTION public.', 'CREATE OR REPLACE FUNCTION sxie_baseline.'));
      await db.exec(await readFile(join(process.cwd(), 'tests/fixtures/sxie-v32-rank-before-projection.sql'), 'utf8'));
      const queries = ['policy', 'policy missingword', 'laser whitening', 'सफ़ाई कीमत', 'Straße Öffnungszeiten',
        'ホワイトニング 料金', 'OMEGA-99', 'BETA-SECRET', 'ZZZ-OLD', '', '!!', 'ZZZ nonexistent'];
      let comparisons = 0;
      for (const [org, user] of [[orgA, staffA], [orgB, staffB]]) {
        for (const query of queries) {
          for (const limit of [1, 5, 15]) {
            const scenarios = [
              ['sxie_search_workspace_knowledge($1,$2,$3,$4)', [org, user, query, limit]],
              ['sxie_customer_grounded_knowledge($1,$2,$3)', [org, query, limit]],
              ['search_knowledge_chunks_fts($1,$2,$3,$4)', [user, org, query, limit]],
            ] as const;
            for (const [call, args] of scenarios) {
              const before = await db.query('SELECT * FROM sxie_baseline.' + call, [...args]);
              const after = await db.query('SELECT * FROM public.' + call, [...args]);
              assert.deepEqual(after.rows, before.rows, 'Exact ordered retrieval changed for ' + call);
              comparisons++;
            }
          }
        }
      }
      await assert.rejects(
        () => db.query('SELECT * FROM public.sxie_search_workspace_knowledge($1,$2,$3,5)', [orgA, staffB, 'policy']),
        /Workspace membership required/,
      );
      for (const [actor, document] of [[staffA, personalA], [staffB, personalB]]) {
        const args = [actor, null, personalQuery, 5];
        const call = 'search_knowledge_chunks_fts($1,$2,$3,$4)';
        const before = await db.query('SELECT * FROM sxie_baseline.' + call, args);
        const after = await db.query('SELECT * FROM public.' + call, args);
        assert.deepEqual(after.rows, before.rows);
        assert.deepEqual(after.rows.map((row: any) => row.document_id), [document]);
        comparisons++;
      }
      assert.deepEqual((await db.query(grantsQuery)).rows, priorGrants.rows, 'The trial must preserve production grants.');

      console.log('PASS: ' + comparisons + ' experimental comparisons preserved all ordered fields, with sibling membership denied.');
    }

    console.log('PASS: SXIE 3.0 Full-Accuracy & Unicode Retrieval Correctness Verified (9/9 scenarios).');
  } finally {
    await db.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
