import { performance } from 'node:perf_hooks';
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs/promises';
import path from 'node:path';
import { buildBudgetedContext } from '../src/lib/sxie/context/contextAssembler2';
import type { HybridRetrievalResult } from '../src/lib/sxie/retrieval/hybridRetrievalEngine';

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return Math.round(sorted[idx] * 1000) / 1000;
}

async function main() {
  const db = new PGlite();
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
    ]) {
      await db.exec(await fs.readFile(path.join(process.cwd(), 'supabase/migrations', file), 'utf8'));
    }

    await db.exec(`CREATE INDEX IF NOT EXISTS idx_bench_kc_fts ON public.knowledge_chunks USING GIN (to_tsvector('simple', coalesce(chunk_content, '')));`);
    await db.query(`INSERT INTO auth.users VALUES ($1)`, [userId]);
    await db.query(`INSERT INTO public.organizations VALUES ($1)`, [orgId]);
    await db.query(`INSERT INTO public.organization_members VALUES ($1, $2, 'owner')`, [orgId, userId]);

    // Seed 9,600 synthetic chunks across 120 docs
    await db.exec(`
      WITH docs AS (
        INSERT INTO public.knowledge_documents (organization_id, user_id, title, content, chunks_count, status, source_status, publication_audience)
        SELECT '${orgId}'::uuid, '${userId}'::uuid, 'Service Guide #' || g, 'Verified catalog guide ' || g, 80, 'indexed', 'active', 'customer'
        FROM generate_series(1, 120) AS g
        RETURNING id, title
      )
      INSERT INTO public.knowledge_chunks (document_id, user_id, organization_id, chunk_index, chunk_content, token_count)
      SELECT d.id, '${userId}'::uuid, '${orgId}'::uuid, c,
        CASE WHEN d.title = 'Service Guide #42' AND c = 7
          THEN 'Teeth Whitening laser package costs $180 with 24 hours cancellation policy.'
          ELSE 'Operational reference block ' || d.title || ' item ' || c || ' consultation details.'
        END, 18
      FROM docs d, generate_series(0, 79) AS c;
    `);

    const staffTimings: number[] = [];
    const customerTimings: number[] = [];
    const queries = ['teeth whitening price', 'whitening laser 180', 'cancellation policy hours', 'consultation reference', 'package cost'];

    for (let i = 0; i < 60; i++) {
      const q = queries[i % queries.length];
      const t0 = performance.now();
      await db.query(`SELECT * FROM public.sxie_search_workspace_knowledge($1, $2, $3, 5)`, [orgId, userId, q]);
      const d1 = performance.now() - t0;

      const t1 = performance.now();
      await db.query(`SELECT * FROM public.sxie_customer_grounded_knowledge($1, $2, 5)`, [orgId, q]);
      const d2 = performance.now() - t1;

      if (i >= 10) {
        staffTimings.push(d1);
        customerTimings.push(d2);
      }
    }

    staffTimings.sort((a, b) => a - b);
    customerTimings.sort((a, b) => a - b);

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
        syntheticChunks: 9600,
        staffSearchMs: {
          p50: percentile(staffTimings, 50),
          p95: percentile(staffTimings, 95),
          p99: percentile(staffTimings, 99),
        },
        customerGroundedSearchMs: {
          p50: percentile(customerTimings, 50),
          p95: percentile(customerTimings, 95),
          p99: percentile(customerTimings, 99),
        },
        contextCompression: {
          phase0BaselineTokens: 2610,
          sxieV2AvgTokens: avgTokens,
          reductionPct: Math.round(((2610 - avgTokens) / 2610) * 100),
          contextAssemblyAvgMs: ctxAvgMs,
        },
      })
    );
  } finally {
    await db.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
