import { performance } from 'node:perf_hooks';
import { setTimeout as delay } from 'node:timers/promises';
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import { buildBudgetedContext } from '../src/lib/sxie/context/contextAssembler2';
import type { HybridRetrievalResult } from '../src/lib/sxie/retrieval/hybridRetrievalEngine';
import { openStandalonePg } from './fixtures/sxie-standalone-pg.mjs';

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return Math.round(sorted[idx] * 1000) / 1000;
}

function summarizeTimings(samples: number[]) {
  const sorted = [...samples].sort((a, b) => a - b);
  const sum = sorted.reduce((acc, v) => acc + v, 0);
  const throughputQps = sum > 0 ? Math.round((sorted.length / (sum / 1000)) * 10) / 10 : 0;
  return {
    samples: sorted.length,
    p50: percentile(sorted, 50),
    p90: percentile(sorted, 90),
    p95: percentile(sorted, 95),
    p99: percentile(sorted, 99),
    max: Math.round((sorted[sorted.length - 1] ?? 0) * 1000) / 1000,
    throughputQps,
  };
}

async function main() {
  const tcp = process.argv.includes('--tcp');
  const profile = process.argv.includes('--profile');
  const soakArg = process.argv.find(argument => argument.startsWith('--soak-seconds='));
  const soakSeconds = soakArg ? Number(soakArg.slice('--soak-seconds='.length)) : 0;
  assert.ok(Number.isInteger(soakSeconds) && soakSeconds >= 0 && soakSeconds <= 1800);
  assert.ok(!soakSeconds || tcp, 'The sustained retrieval fixture requires authenticated TCP.');
  const sampleOption = process.argv.find(argument => argument.startsWith('--samples='));
  const sampleCount = sampleOption ? Number(sampleOption.slice('--samples='.length)) : 100;
  assert.ok(Number.isInteger(sampleCount) && sampleCount >= 100 && sampleCount <= 5000);
  const planTrial = process.argv.includes('--plan-trial');
  const rankProjectionTrial = process.argv.includes('--rank-projection-trial');
  const indexPlanTrial = process.argv.includes('--index-plan-trial');
  const joinPlanTrial = process.argv.includes('--join-plan-trial');
  assert.ok([planTrial, rankProjectionTrial, indexPlanTrial, joinPlanTrial].filter(Boolean).length <= 1,
    'Choose one isolated retrieval experiment.');
  const chunkOption = process.argv.find(argument => argument.startsWith('--chunks='));
  const chunkCount = chunkOption ? Number(chunkOption.slice('--chunks='.length)) : 9600;
  assert.ok(Number.isInteger(chunkCount) && chunkCount >= 100 && chunkCount <= 100000);
  const chunksPerDocument = chunkCount === 9600 ? 80 : 10;
  const pricedDocument = Math.min(42, Math.ceil(chunkCount / chunksPerDocument));
  const db = (tcp ? await openStandalonePg() : new PGlite()) as PGlite;
  const orgId = '11111111-1111-4111-8111-111111111111';
  const userId = 'aaaa1111-1111-4111-8111-111111111111';

  try {
    await db.exec(`
      CREATE SCHEMA IF NOT EXISTS auth;
      CREATE SCHEMA IF NOT EXISTS private;
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated; END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon; END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role; END IF;
      END $$;
      CREATE TABLE auth.users (id UUID PRIMARY KEY DEFAULT gen_random_uuid());
      CREATE FUNCTION auth.uid() RETURNS UUID LANGUAGE sql STABLE AS $$
        SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid
      $$;
      CREATE FUNCTION auth.role() RETURNS TEXT LANGUAGE sql STABLE AS $$
        SELECT COALESCE(NULLIF(current_setting('request.jwt.claim.role', true), ''), 'service_role')
      $$;
      CREATE TABLE public.organizations (id UUID PRIMARY KEY DEFAULT gen_random_uuid());
      CREATE TABLE public.organization_members (
        organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
        user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
        role TEXT NOT NULL DEFAULT 'owner',
        PRIMARY KEY (organization_id, user_id)
      );
      CREATE TABLE public.agents (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE);
      CREATE TABLE public.knowledge_documents (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
        user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        document_type TEXT NOT NULL DEFAULT 'text',
        source_url TEXT,
        content TEXT NOT NULL DEFAULT '',
        metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
        chunks_count INTEGER NOT NULL DEFAULT 1,
        status TEXT NOT NULL DEFAULT 'indexed',
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      CREATE TABLE public.knowledge_chunks (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        document_id UUID NOT NULL REFERENCES public.knowledge_documents(id) ON DELETE CASCADE,
        user_id UUID NOT NULL,
        organization_id UUID,
        chunk_index INTEGER NOT NULL DEFAULT 0,
        chunk_content TEXT NOT NULL DEFAULT '',
        token_count INTEGER NOT NULL DEFAULT 1,
        embedding JSONB
      );
      CREATE FUNCTION private.auth_user_org_ids() RETURNS SETOF UUID
      LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
        SELECT organization_id FROM public.organization_members WHERE user_id = auth.uid()
      $$;
    `);

    for (const file of [
      '20261211010000_sxie_v2_core_foundation.sql',
      '20261211020000_sxie_v2_grounded_workspace_search.sql',
      '20261211030000_sxie_v2_outbox_leases.sql',
      '20261216163020_sxie_workspace_knowledge_publication.sql',
      '20261216163152_sxie_knowledge_outbox_projection.sql',
      '20261217010000_sxie_v2_complete_intelligence.sql',
      '20261217020000_sxie_v2_search_tail_latency_opt.sql',
      '20261217030000_sxie_v3_search_accuracy_fix.sql',
    ]) {
      await db.exec(await fs.readFile(path.join(process.cwd(), 'supabase/migrations', file), 'utf8'));
    }
    if (rankProjectionTrial) {
      const migrations = path.join(process.cwd(), 'supabase/migrations');
      const baseline = await fs.readFile(path.join(migrations, '20261217030000_sxie_v3_search_accuracy_fix.sql'), 'utf8');
      await db.exec('CREATE SCHEMA sxie_baseline;');
      await db.exec(baseline.replaceAll('CREATE OR REPLACE FUNCTION public.', 'CREATE OR REPLACE FUNCTION sxie_baseline.'));
      await db.exec(await fs.readFile(path.join(process.cwd(), 'tests/fixtures/sxie-v32-rank-before-projection.sql'), 'utf8'));
    } else {
      await db.exec(await fs.readFile(path.join(process.cwd(), 'supabase/migrations/20261219070000_grounded_rank_before_projection.sql'), 'utf8'));
    }

    await db.query(`INSERT INTO auth.users VALUES ($1)`, [userId]);
    await db.query(`INSERT INTO public.organizations VALUES ($1)`, [orgId]);
    await db.query(`INSERT INTO public.organization_members VALUES ($1, $2, 'owner')`, [orgId, userId]);

    // The default preserves all 9,600 baseline fixture rows and their distributions.
    await db.exec(`
      BEGIN;
      SET LOCAL statement_timeout = '120s';
      WITH docs AS (
        INSERT INTO public.knowledge_documents (organization_id, user_id, title, content, chunks_count, status, source_status, publication_audience)
        SELECT '${orgId}'::uuid, '${userId}'::uuid, 'Service Guide #' || g, 'Verified catalog guide ' || g, ${chunksPerDocument}, 'indexed', 'active', 'customer'
        FROM generate_series(1, ${Math.ceil(chunkCount / chunksPerDocument)}) AS g
        RETURNING id, title
      )
      INSERT INTO public.knowledge_chunks (document_id, user_id, organization_id, chunk_index, chunk_content, token_count)
      SELECT d.id, '${userId}'::uuid, '${orgId}'::uuid, c,
        CASE WHEN d.title = 'Service Guide #${pricedDocument}' AND c = 7
          THEN 'Teeth Whitening laser package costs $180 with 24 hours cancellation policy.'
          ELSE 'Operational reference block ' || d.title || ' item ' || c || ' consultation details.'
        END, 18
      FROM docs d, generate_series(0, ${chunksPerDocument - 1}) AS c
      WHERE ((split_part(d.title, '#', 2)::int - 1) * ${chunksPerDocument} + c) < ${chunkCount};
      ANALYZE public.knowledge_documents;
      ANALYZE public.knowledge_chunks;
      COMMIT;
    `);

    const queries = ['teeth whitening price', 'whitening laser 180', 'cancellation policy hours', 'consultation reference', 'package cost'];

    // Measure the first per-session RPC on seeded data before optional profiling.
    const coldT0 = performance.now();
    const coldStaff = await db.query<{ content: string }>(`SELECT content FROM public.sxie_search_workspace_knowledge($1, $2, 'teeth whitening price', 5)`, [orgId, userId]);
    const coldStaffMs = Math.round((performance.now() - coldT0) * 1000) / 1000;
    assert.ok(coldStaff.rows[0]?.content.includes('$180'), 'Selective target row must still match cleanly');

    const coldCT0 = performance.now();
    const coldCust = await db.query<{ content: string }>(`SELECT content FROM public.sxie_customer_grounded_knowledge($1, 'teeth whitening price', 5)`, [orgId]);
    const coldCustomerMs = Math.round((performance.now() - coldCT0) * 1000) / 1000;
    assert.ok(coldCust.rows[0]?.content.includes('$180'), 'Customer grounded target row must still match cleanly');

    if (profile) {
      assert.ok(tcp, 'Execution-plan diagnostics require standalone PostgreSQL.');
      const pingTimes: number[] = [];
      for (let i = 0; i < 30; i++) {
        const started = performance.now();
        await db.query('SELECT 1');
        pingTimes.push(performance.now() - started);
      }
      const analysis = 'EXPLAIN (ANALYZE, BUFFERS, SETTINGS, FORMAT JSON) ';
      const plans: Record<string, unknown> = {};
      for (const query of ['teeth whitening price', 'consultation reference']) {
        const { rows } = await db.query(analysis +
          'SELECT * FROM public.sxie_search_workspace_knowledge($1, $2, $3, 5)', [orgId, userId, query]);
        plans[query] = rows[0];
      }
      const { rows: joins } = await db.query(analysis + `
        SELECT c.id, ts_rank(c.tsv, plainto_tsquery('simple', $2)) AS score
        FROM public.knowledge_chunks c JOIN public.knowledge_documents d
          ON d.id = c.document_id AND d.organization_id = c.organization_id
        WHERE c.organization_id = $1 AND c.tsv @@ plainto_tsquery('simple', $2)
          AND d.status = 'indexed' AND d.source_status = 'active'
          AND d.superseded_by IS NULL AND d.publication_audience = 'customer'
        ORDER BY score DESC, d.version DESC NULLS LAST, c.document_id, c.chunk_index
        LIMIT 5
      `, [orgId, 'consultation reference']);
      const { rows: settings } = await db.query('SHOW jit');
      const queryText = `
        SELECT c.id, ts_rank(c.tsv, plainto_tsquery('simple', $2)) AS score
        FROM public.knowledge_chunks c JOIN public.knowledge_documents d
          ON d.id = c.document_id AND d.organization_id = c.organization_id
        WHERE c.organization_id = $1 AND c.tsv @@ plainto_tsquery('simple', $2)
          AND d.status = 'indexed' AND d.source_status = 'active'
          AND d.superseded_by IS NULL AND d.publication_audience = 'customer'
        ORDER BY score DESC, d.version DESC NULLS LAST, c.document_id, c.chunk_index
        LIMIT 5`;
      const fullPayload = queryText.replace('SELECT c.id,', 'SELECT c.id, c.chunk_content, d.title,');
      const latePayload = `
        WITH ranked AS MATERIALIZED (${queryText})
        SELECT r.id, c.chunk_content, d.title, r.score FROM ranked r
        JOIN public.knowledge_chunks c ON c.id = r.id AND c.organization_id = $1
        JOIN public.knowledge_documents d ON d.id = c.document_id AND d.organization_id = $1
        ORDER BY r.score DESC, d.version DESC NULLS LAST, c.document_id, c.chunk_index`;
      const correspondingPayload = async (sql: string, samples: number[], query: string) => {
        const start = performance.now();
        const rows = (await db.query(sql, [orgId, query])).rows;
        samples.push(performance.now() - start);
        return rows;
      };
      const eager: number[] = [];
      const late: number[] = [];
      for (let i = 0; i < 40; i++) {
        const query = i % 2 ? 'consultation reference' : 'whitening laser 180';
        const first = i % 4 < 2;
        const left = first ? await correspondingPayload(fullPayload, eager, query)
          : await correspondingPayload(latePayload, late, query);
        const right = first ? await correspondingPayload(latePayload, late, query)
          : await correspondingPayload(fullPayload, eager, query);
        assert.deepEqual(left, right, 'Late payload hydration must preserve the ordered documents and ranks.');
      }
      console.log(JSON.stringify({ chunkCount, tcpSelectOne: summarizeTimings(pingTimes),
        jit: settings[0], plans, broadCustomerJoin: joins[0],
        fullPayloadProjection: summarizeTimings(eager), latePayloadProjection: summarizeTimings(late) }));
    }

    if (planTrial || rankProjectionTrial || indexPlanTrial || joinPlanTrial) {
      assert.ok(tcp, 'Plan experiments require standalone PostgreSQL.');
      const scoped = db as unknown as Awaited<ReturnType<typeof openStandalonePg>>;
      const control = await scoped.connect();
      const candidate = await scoped.connect();
      const paths = [
        { name: 'staff', sql: 'SELECT * FROM sxie_search_workspace_knowledge($1,$2,$3,5)', args: (q: string) => [orgId, userId, q] },
        { name: 'customer', sql: 'SELECT * FROM sxie_customer_grounded_knowledge($1,$2,5)', args: (q: string) => [orgId, q] },
        { name: 'legacy', sql: 'SELECT * FROM search_knowledge_chunks_fts($1,$2,$3,5)', args: (q: string) => [userId, orgId, q] },
      ];
      try {
        if (planTrial) await candidate.query("SET plan_cache_mode = 'force_custom_plan'");
        if (indexPlanTrial) await candidate.query('SET enable_seqscan = off');
        if (joinPlanTrial) await candidate.query('SET enable_hashjoin = off');
        for (const entry of paths) {
          const buckets = { automatic: [] as number[], custom: [] as number[] };
          const byQuery = queries.map(query => ({ query, automatic: [] as number[], custom: [] as number[] }));
          const run = async (variant: 'automatic' | 'custom', shape: number, measured: boolean) => {
            const client = variant === 'automatic' ? control : candidate;
            const start = performance.now();
            const sql = rankProjectionTrial && variant === 'automatic'
              ? entry.sql.replace('FROM ', 'FROM sxie_baseline.') : entry.sql;
            const { rows } = await client.query(sql, entry.args(byQuery[shape].query));
            if (measured) {
              const elapsed = performance.now() - start;
              buckets[variant].push(elapsed);
              byQuery[shape][variant].push(elapsed);
            }
            return rows;
          };
          for (let index = 0; index < sampleCount + 20; index += 1) {
            const shape = index % queries.length;
            const order = index % 2 ? ['custom', 'automatic'] as const : ['automatic', 'custom'] as const;
            const first = await run(order[0], shape, index >= 20);
            const second = await run(order[1], shape, index >= 20);
            assert.deepEqual(first, second, 'Planner choice must preserve the exact ordered response.');
          }
          console.log(JSON.stringify({ experiment: rankProjectionTrial ? 'rank-before-projection' :
              indexPlanTrial ? 'discourage-sequential-scan' : joinPlanTrial ? 'discourage-hash-join' : 'force_custom_plan',
            path: entry.name, chunkCount, baseline: summarizeTimings(buckets.automatic),
            candidate: summarizeTimings(buckets.custom),
            byQuery: byQuery.map(shape => ({ query: shape.query, baseline: summarizeTimings(shape.automatic),
              candidate: summarizeTimings(shape.custom) })) }));
        }
      } finally {
        control.release(true);
        candidate.release(true);
      }
    }

    const staffTimings: number[] = [];
    const customerTimings: number[] = [];
    const legacyTimings: number[] = [];
    let errors = 0;

    for (let i = 0; i < sampleCount + 10; i++) {
      const q = queries[i % queries.length];
      try {
        const t0 = performance.now();
        await db.query(`SELECT * FROM public.sxie_search_workspace_knowledge($1, $2, $3, 5)`, [orgId, userId, q]);
        const d1 = performance.now() - t0;

        const t1 = performance.now();
        await db.query(`SELECT * FROM public.sxie_customer_grounded_knowledge($1, $2, 5)`, [orgId, q]);
        const d2 = performance.now() - t1;

        const t2 = performance.now();
        await db.query(`SELECT * FROM public.search_knowledge_chunks_fts($1, $2, $3, 5)`, [userId, orgId, q]);
        const d3 = performance.now() - t2;

        if (i >= 10) {
          staffTimings.push(d1);
          customerTimings.push(d2);
          legacyTimings.push(d3);
        }
      } catch {
        errors += 1;
      }
    }

    if (soakSeconds) {
      const requests = queries.flatMap(query => [
        { path: 'staff' as const, sql: 'SELECT * FROM public.sxie_search_workspace_knowledge($1,$2,$3,5)',
          args: [orgId, userId, query] },
        { path: 'customer' as const, sql: 'SELECT * FROM public.sxie_customer_grounded_knowledge($1,$2,5)',
          args: [orgId, query] },
        { path: 'legacy' as const, sql: 'SELECT * FROM public.search_knowledge_chunks_fts($1,$2,$3,5)',
          args: [userId, orgId, query] },
      ]);
      const reference = await Promise.all(requests.map(async request =>
        (await db.query(request.sql, request.args)).rows));
      const timings = { staff: [] as number[], customer: [] as number[], legacy: [] as number[] };
      const clients = 4;
      const start = performance.now();
      let requestsSent = 0;
      let nextSampleMs = 30000;
      while (performance.now() - start < soakSeconds * 1000) {
        const batchStart = performance.now();
        await Promise.all(Array.from({ length: clients }, async (_, offset) => {
          const index = (requestsSent + offset) % requests.length;
          const request = requests[index];
          const queryStart = performance.now();
          const { rows } = await db.query(request.sql, request.args);
          timings[request.path].push(performance.now() - queryStart);
          assert.deepEqual(rows, reference[index], 'Sustained retrieval must preserve every returned field.');
        }));
        requestsSent += clients;
        const elapsedMs = performance.now() - start;
        if (elapsedMs >= nextSampleMs) {
          console.log(JSON.stringify({ retrievalSoakProgress: Math.floor(elapsedMs / 1000), requestsSent,
            rssBytes: process.memoryUsage().rss }));
          nextSampleMs += 30000;
        }
        await delay(Math.max(0, 200 - (performance.now() - batchStart)));
      }
      const elapsedSeconds = (performance.now() - start) / 1000;
      console.log(JSON.stringify({ retrievalSoak: { clients, chunkCount, elapsedSeconds, requestsSent, errors: 0,
        requestsPerSecond: requestsSent / elapsedSeconds, staff: summarizeTimings(timings.staff),
        customer: summarizeTimings(timings.customer), legacy: summarizeTimings(timings.legacy) } }));
    }

    const syntheticRetrieval: HybridRetrievalResult = {
      contextText: 'Teeth Whitening costs $180 with 24 hours cancellation.',
      matches: [
        {
          chunkId: 'c1',
          documentId: 'd1',
          documentTitle: 'Dental Pricing Guide 2026',
          content: 'Teeth Whitening costs $180 per session. Cancellation policy is 24 hours.',
          score: 0.94,
        },
      ],
      sourcesCited: [{ title: 'Dental Pricing Guide 2026', score: 0.94 }],
      hasSufficientContext: true,
      graphFacts: ['[service] Teeth Whitening (price=$180)', '[policy] Cancellation Policy (window=24 hours)'],
      openConflicts: [],
      excludedSensitiveCount: 0,
      excludedNonActiveCount: 0,
      shouldAbstain: false,
      evidenceConfidence: 0.94,
    };

    const ctxStart = performance.now();
    let avgTokens = 0;
    for (let i = 0; i < 25; i++) {
      const bundle = buildBudgetedContext({
        trustedRules: ['Answer strictly from verified workspace knowledge.'],
        verifiedBusinessFacts: 'Business: Apex Dental Clinic. Hours: 09:00-18:00 UTC.',
        hybridRetrieval: syntheticRetrieval,
        memories: [],
        recentMessages: [{ role: 'user', content: 'How much is Teeth Whitening?' }],
        availableToolNames: ['bookAppointment', 'checkCalendarAvailability'],
      });
      avgTokens += bundle.approxTokens;
    }
    const ctxAvgMs = Math.round(((performance.now() - ctxStart) / 25) * 1000) / 1000;
    avgTokens = Math.round(avgTokens / 25);

    console.log(
      JSON.stringify({
        benchmark: 'PASS',
        environment: tcp ? 'standalone-postgres-tcp' : 'pglite',
        syntheticChunks: chunkCount,
        errorCount: errors,
        coldStartMs: { staff: coldStaffMs, customer: coldCustomerMs },
        staffSearch: summarizeTimings(staffTimings),
        customerGroundedSearch: summarizeTimings(customerTimings),
        legacySearch: summarizeTimings(legacyTimings),
        contextCompression: {
          phase0BaselineTokens: 2610,
          sxieV2AvgTokens: avgTokens,
          contextAssemblyAvgMs: ctxAvgMs,
        },
      })
    );
    assert.equal(errors, 0, 'Retrieval benchmark had query errors.');
  } finally {
    await db.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
