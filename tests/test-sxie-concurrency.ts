import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { EventOutboxService } from '../src/lib/sxie/events/eventOutbox';
import { ActionRegistry } from '../src/lib/sxie/runtime/actionRegistry';

async function bootstrapLocalPostgres(db: PGlite) {
  await db.exec(`
    CREATE SCHEMA IF NOT EXISTS auth;
    CREATE SCHEMA IF NOT EXISTS private;
    CREATE SCHEMA IF NOT EXISTS extensions;
    DO $$ BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated; END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon; END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role; END IF;
    END $$;
    CREATE TABLE auth.users (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), email TEXT);
    CREATE FUNCTION auth.uid() RETURNS UUID LANGUAGE sql STABLE AS $$
      SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    CREATE FUNCTION auth.role() RETURNS TEXT LANGUAGE sql STABLE AS $$
      SELECT COALESCE(NULLIF(current_setting('request.jwt.claim.role', true), ''), 'service_role')
    $$;
    CREATE TABLE public.organizations (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), name TEXT);
    CREATE TABLE public.organization_members (
      organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
      user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
      role TEXT NOT NULL DEFAULT 'owner',
      PRIMARY KEY (organization_id, user_id)
    );
    CREATE TABLE public.agents (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE
    );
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

  const files = [
    '20261211010000_sxie_v2_core_foundation.sql',
    '20261211020000_sxie_v2_grounded_workspace_search.sql',
    '20261211030000_sxie_v2_outbox_leases.sql',
    '20261216163020_sxie_workspace_knowledge_publication.sql',
    '20261216163152_sxie_knowledge_outbox_projection.sql',
    '20261217010000_sxie_v2_complete_intelligence.sql',
    '20261217020000_sxie_v2_search_tail_latency_opt.sql',
    '20261217030000_sxie_v3_search_accuracy_fix.sql',
  ];
  for (const file of files) {
    const sql = await fs.readFile(path.join(process.cwd(), 'supabase/migrations', file), 'utf8');
    await db.exec(sql);
  }
}

async function main() {
  const db = new PGlite();
  const orgA = '11111111-1111-4111-8111-111111111111';
  const orgB = '22222222-2222-4222-8222-222222222222';
  const adminA = 'aaaaaaaa-1111-4111-8111-111111111111';
  const adminA2 = 'aaaaaaaa-2222-4111-8111-111111111111';

  try {
    await bootstrapLocalPostgres(db);
    await db.query(`INSERT INTO auth.users (id, email) VALUES ($1, 'a@test.local'), ($2, 'a2@test.local')`, [adminA, adminA2]);
    await db.query(`INSERT INTO public.organizations (id, name) VALUES ($1, 'Org A'), ($2, 'Org B')`, [orgA, orgB]);
    await db.query(
      `INSERT INTO public.organization_members (organization_id, user_id, role) VALUES ($1, $2, 'owner'), ($1, $3, 'admin')`,
      [orgA, adminA, adminA2]
    );

    // 1. Enqueue 6 distinct events for Org A + 2 for Org B + verify idempotent dedupe vs conflicting reuse
    const eventIdsA: string[] = [];
    for (let i = 0; i < 6; i++) {
      const r = await db.query<{ sxie_enqueue_event: string }>(
        `SELECT public.sxie_enqueue_event($1, 'workflow.step', $2, $3, $4::jsonb, 1)`,
        [orgA, `key-${i}`, `corr-${i}`, JSON.stringify({ step: i })]
      );
      eventIdsA.push(r.rows[0].sxie_enqueue_event);
    }
    const idempRepeat = await db.query<{ sxie_enqueue_event: string }>(
      `SELECT public.sxie_enqueue_event($1, 'workflow.step', 'key-0', 'corr-0', '{"step":0}'::jsonb, 1)`,
      [orgA]
    );
    assert.equal(idempRepeat.rows[0].sxie_enqueue_event, eventIdsA[0], 'Idempotent enqueue must return same ID');

    let mismatchRejected = false;
    try {
      await db.query(
        `SELECT public.sxie_enqueue_event($1, 'workflow.step', 'key-0', 'corr-0', '{"step":999}'::jsonb, 1)`,
        [orgA]
      );
    } catch {
      mismatchRejected = true;
    }
    assert.equal(mismatchRejected, true, 'Reusing idempotency key with mutated payload must fail 23505');

    await db.query(
      `SELECT public.sxie_enqueue_event($1, 'workflow.step', 'key-b0', 'corr-b0', '{"step":0}'::jsonb, 1)`,
      [orgB]
    );

    // 2. Concurrent worker claiming across 3 parallel workers: mutually exclusive lease ownership
    const [claim1, claim2, claim3] = await Promise.all([
      db.query<{ id: string; lease_token: string }>(
        `SELECT id, lease_token FROM public.sxie_claim_events($1, ARRAY['workflow.step'], 2, 30)`,
        [orgA]
      ),
      db.query<{ id: string; lease_token: string }>(
        `SELECT id, lease_token FROM public.sxie_claim_events($1, ARRAY['workflow.step'], 2, 30)`,
        [orgA]
      ),
      db.query<{ id: string; lease_token: string }>(
        `SELECT id, lease_token FROM public.sxie_claim_events($1, ARRAY['workflow.step'], 2, 30)`,
        [orgA]
      ),
    ]);
    const claimedAll = [...claim1.rows, ...claim2.rows, ...claim3.rows];
    const uniqueIds = new Set(claimedAll.map((r) => r.id));
    assert.equal(claimedAll.length, 6);
    assert.equal(uniqueIds.size, 6, 'Three concurrent workers must receive 6 disjoint leased events');
    // Tenant isolation: Org B's event was NOT claimed under Org A
    assert.equal(claimedAll.every((r) => eventIdsA.includes(r.id)), true);

    // 3. Simulated crashed worker before settlement + lease expiry recovery + stale lease fencing
    const victim = claimedAll[0];
    await db.query(
      `UPDATE public.workspace_event_outbox SET lease_expires_at = now() - interval '10 seconds' WHERE id = $1`,
      [victim.id]
    );
    // Stale crashed worker waking late with old lease_token must fail to settle
    const staleSettle = await db.query<{ sxie_settle_event: string | null }>(
      `SELECT public.sxie_settle_event($1, $2, $3, true)`,
      [orgA, victim.id, victim.lease_token]
    );
    assert.equal(staleSettle.rows[0].sxie_settle_event, null, 'Expired lease token must not settle event');

    // Healthy recovery worker re-claims expired event with fresh lease token & succeeds
    const recovered = await db.query<{ id: string; lease_token: string; attempts: number }>(
      `SELECT id, lease_token, attempts FROM public.sxie_claim_events($1, ARRAY['workflow.step'], 5, 30)`,
      [orgA]
    );
    assert.equal(recovered.rows.length, 1);
    assert.equal(recovered.rows[0].id, victim.id);
    assert.equal(recovered.rows[0].attempts, 2);
    const settledOk = await db.query<{ sxie_settle_event: string | null }>(
      `SELECT public.sxie_settle_event($1, $2, $3, true)`,
      [orgA, recovered.rows[0].id, recovered.rows[0].lease_token]
    );
    assert.equal(settledOk.rows[0].sxie_settle_event, 'completed');

    // 4. Retry backoff -> max attempts dead-letter -> safe cancellation vs active-lease block
    const failingEvent = claimedAll[1];
    const failOnce = await db.query<{ sxie_settle_event: string | null }>(
      `SELECT public.sxie_settle_event($1, $2, $3, false)`,
      [orgA, failingEvent.id, failingEvent.lease_token]
    );
    assert.equal(failOnce.rows[0].sxie_settle_event, 'pending');
    const retryRow = await db.query<{ next_attempt_at: string; created_at: string }>(
      `SELECT next_attempt_at, created_at FROM public.workspace_event_outbox WHERE id = $1`,
      [failingEvent.id]
    );
    assert.ok(Date.parse(retryRow.rows[0].next_attempt_at) > Date.parse(retryRow.rows[0].created_at), 'Failure must apply retry backoff');

    // Force attempts to max_attempts & settle false -> dead_letter
    await db.query(`UPDATE public.workspace_event_outbox SET attempts = max_attempts, status = 'processing', lease_token = $2, lease_expires_at = now() + interval '30 seconds' WHERE id = $1`, [
      failingEvent.id,
      '12345678-1234-4123-8123-1234567890ab',
    ]);
    const deadLettered = await db.query<{ sxie_settle_event: string | null }>(
      `SELECT public.sxie_settle_event($1, $2, '12345678-1234-4123-8123-1234567890ab', false)`,
      [orgA, failingEvent.id]
    );
    assert.equal(deadLettered.rows[0].sxie_settle_event, 'dead_letter');

    // Cannot cancel currently processing event; CAN cancel pending/dead_letter event
    const activeEvent = claimedAll[2];
    let activeCancelBlocked = false;
    try {
      await db.query(`SELECT public.sxie_cancel_outbox_event($1, $2, $3, 'test')`, [orgA, adminA, activeEvent.id]);
    } catch {
      activeCancelBlocked = true;
    }
    assert.equal(activeCancelBlocked, true, 'Actively processing event must not be cancelled mid-lease');

    const cancelledRes = await db.query<{ sxie_cancel_outbox_event: { status: string } }>(
      `SELECT public.sxie_cancel_outbox_event($1, $2, $3, 'obsolete_step')`,
      [orgA, adminA, failingEvent.id]
    );
    assert.equal(cancelledRes.rows[0].sxie_cancel_outbox_event.status, 'cancelled');

    // 5. Concurrent knowledge replay race & duplicate consequential action prevention
    const docId = 'dddd1111-1111-4111-8111-111111111111';
    const pubStore = await db.query<{ sxie_store_workspace_knowledge: { eventId: string } }>(
      `SELECT public.sxie_store_workspace_knowledge($1, $2, $3, 'Clinic Prices', 'text', NULL, 'Consultation: $60', '{"sxieAudience":"customer"}'::jsonb, '[{"chunk_content":"Consultation: $60","token_count":4,"embedding":null}]'::jsonb, true, 'corr-pub')`,
      [orgA, adminA, docId]
    );
    const pubEventId = pubStore.rows[0].sxie_store_workspace_knowledge.eventId;
    await db.query(`UPDATE public.workspace_event_outbox SET status = 'dead_letter', dead_letter_reason = 'simulated_crash' WHERE id = $1`, [pubEventId]);

    const replayReq1 = 'eeee1111-1111-4111-8111-111111111111';
    const replayReq2 = 'eeee2222-2222-4222-8222-222222222222';
    const [r1, r2] = await Promise.allSettled([
      db.query(`SELECT public.sxie_replay_knowledge_publication($1, $2, $3, $4, 'corr-r1')`, [orgA, adminA, pubEventId, replayReq1]),
      db.query(`SELECT public.sxie_replay_knowledge_publication($1, $2, $3, $4, 'corr-r2')`, [orgA, adminA2, pubEventId, replayReq2]),
    ]);
    const fulfilled = [r1, r2].filter((x) => x.status === 'fulfilled');
    const rejected = [r1, r2].filter((x) => x.status === 'rejected');
    assert.equal(fulfilled.length, 1, 'Exactly one concurrent admin replay succeeds cleanly');
    assert.equal(rejected.length, 1, 'Second concurrent replay is blocked once status is no longer dead_letter');

    // 6. ActionRegistry: crash BEFORE vs AFTER external side effect & duplicate consequential action guard
    ActionRegistry.clearMemoryForTests(orgA);
    let sideEffectsCount = 0;
    const first = await ActionRegistry.execute({
      organizationId: orgA,
      actorUserId: adminA,
      sessionType: 'staff',
      correlationId: 'corr-action-1',
      idempotencyKey: 'booking:lead-1:2026-12-20T10:00Z',
      actionName: 'bookAppointment',
      params: { date: '2026-12-20', time: '10:00', leadId: 'lead-1' },
      customExecutor: async () => {
        sideEffectsCount += 1;
        return { success: true, data: { bookingId: 'apt-1' } };
      },
    });
    assert.equal(first.allowed, true);
    assert.equal(sideEffectsCount, 1);

    const retrySame = await ActionRegistry.execute({
      organizationId: orgA,
      actorUserId: adminA,
      sessionType: 'staff',
      correlationId: 'corr-action-1',
      idempotencyKey: 'booking:lead-1:2026-12-20T10:00Z',
      actionName: 'bookAppointment',
      params: { date: '2026-12-20', time: '10:00', leadId: 'lead-1' },
      customExecutor: async () => {
        sideEffectsCount += 1;
        return { success: true, data: { bookingId: 'apt-2' } };
      },
    });
    assert.equal(retrySame.deduplicated, true);
    assert.equal(sideEffectsCount, 1, 'Idempotent retry after side effect must NOT duplicate booking');

    // Uncertain external timeout explicitly flagged rather than silently claiming exactly-once
    const uncertainOut = await ActionRegistry.execute({
      organizationId: orgA,
      actorUserId: adminA,
      sessionType: 'staff',
      correlationId: 'corr-action-uncertain',
      idempotencyKey: 'send:ext-timeout-1',
      actionName: 'sendReply',
      params: { conversationId: 'conv-1', text: 'Your slot is confirmed.' },
      customExecutor: async () => ({
        success: false,
        uncertain: true,
        error: 'Provider gateway timed out after request dispatch; delivery outcome uncertain.',
      }),
    });
    assert.equal(uncertainOut.record.status, 'uncertain');

    // In-memory outbox concurrent lease/recovery test
    process.env.NODE_ENV = 'test';
    EventOutboxService.clearMemoryForTests(orgA);
    const baseNow = Date.now() + 10_000;
    const memEnq = await EventOutboxService.enqueue({
      organizationId: orgA,
      eventType: 'crm.followup',
      idempotencyKey: 'mem-1',
      correlationId: 'corr-m1',
      payload: { leadId: 'l1' },
      maxAttempts: 2,
    });
    const memClaim = await EventOutboxService.claimDueEvents({
      organizationId: orgA,
      eventTypes: ['crm.followup'],
      nowMs: baseNow,
      leaseSeconds: 10,
    });
    assert.equal(memClaim.length, 1);
    const secondWorkerWhileLeased = await EventOutboxService.claimDueEvents({
      organizationId: orgA,
      eventTypes: ['crm.followup'],
      nowMs: baseNow + 5_000,
    });
    assert.equal(secondWorkerWhileLeased.length, 0);
    // Reclaim after lease expiry & verify DLQ after second failure
    const reclaimedMem = await EventOutboxService.claimDueEvents({
      organizationId: orgA,
      eventTypes: ['crm.followup'],
      nowMs: baseNow + 15_000,
    });
    assert.equal(reclaimedMem.length, 1);
    const settledDlq = await EventOutboxService.settleEvent({
      organizationId: orgA,
      eventId: memEnq.eventId,
      leaseToken: reclaimedMem[0].leaseToken,
      succeeded: false,
      nowMs: baseNow + 16_000,
    });
    assert.equal(settledDlq, 'dead_letter');

    console.log('PASS: Independent Worker Concurrency, Lease Recovery, Cancel, Replay & Side-Effect Idempotency verified.');
  } finally {
    await db.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
