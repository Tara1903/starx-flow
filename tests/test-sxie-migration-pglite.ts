import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { NextRequest } from 'next/server';

const db = new PGlite();
const orgA = '11111111-1111-4111-8111-111111111111';
const orgB = '22222222-2222-4222-8222-222222222222';
const userA = 'aaaa1111-1111-4111-8111-111111111111';
const userB = 'bbbb2222-2222-4222-8222-222222222222';
const docA = 'dddd1111-1111-4111-8111-111111111111';
const docB = 'dddd2222-2222-4222-8222-222222222222';
const draft = 'dddd3333-3333-4333-8333-333333333333';
const previousFetch = globalThis.fetch;

try {
  await db.exec([
    'CREATE SCHEMA auth; CREATE ROLE authenticated; CREATE ROLE anon; CREATE ROLE service_role;',
    'CREATE TABLE auth.users (id UUID PRIMARY KEY);',
    'CREATE TABLE organizations (id UUID PRIMARY KEY);',
    "CREATE TABLE organization_members (organization_id UUID, user_id UUID, role TEXT DEFAULT 'owner', PRIMARY KEY (organization_id, user_id));",
    "CREATE TABLE knowledge_documents (id UUID PRIMARY KEY, organization_id UUID, user_id UUID, title TEXT, source_url TEXT, status TEXT DEFAULT 'indexed', content TEXT, document_type TEXT, metadata JSONB, chunks_count INTEGER, updated_at TIMESTAMPTZ DEFAULT now());",
    'CREATE TABLE knowledge_chunks (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), document_id UUID REFERENCES knowledge_documents(id) ON DELETE CASCADE, organization_id UUID, user_id UUID, chunk_index INTEGER DEFAULT 0, chunk_content TEXT, token_count INTEGER, embedding JSONB);',
    'CREATE TABLE agents (id UUID PRIMARY KEY, organization_id UUID);',
    "CREATE FUNCTION auth.uid() RETURNS UUID LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;",
    'GRANT USAGE ON SCHEMA auth TO authenticated;',
    'ALTER TABLE knowledge_documents ENABLE ROW LEVEL SECURITY; ALTER TABLE knowledge_chunks ENABLE ROW LEVEL SECURITY;',
    'CREATE POLICY fixture_documents_user ON knowledge_documents TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());',
    'CREATE POLICY fixture_chunks_user ON knowledge_chunks TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());',
    'CREATE POLICY fixture_documents_service ON knowledge_documents TO service_role USING (true) WITH CHECK (true);',
    'CREATE POLICY fixture_chunks_service ON knowledge_chunks TO service_role USING (true) WITH CHECK (true);',
    'GRANT SELECT, UPDATE ON organization_members TO service_role;',
    'GRANT SELECT, INSERT, UPDATE, DELETE ON knowledge_documents, knowledge_chunks TO service_role, authenticated;',
  ].join('\n'));
  await db.query('INSERT INTO auth.users VALUES ($1), ($2)', [userA, userB]);
  await db.query('INSERT INTO organizations VALUES ($1), ($2)', [orgA, orgB]);
  await db.query('INSERT INTO organization_members VALUES ($1, $3), ($2, $4)', [orgA, orgB, userA, userB]);
  await db.query("INSERT INTO knowledge_documents (id, organization_id, title, user_id) VALUES ($1, $3, 'Workspace A guide', $5), ($2, $4, 'Workspace B guide', $6)", [docA, docB, orgA, orgB, userA, userB]);
  await db.query("INSERT INTO knowledge_chunks (document_id, organization_id, chunk_content) VALUES ($1, $3, 'Studio reservations close at 5.'), ($2, $4, 'Studio reservations close at 8.')", [docA, docB, orgA, orgB]);

  const migrations = await Promise.all([
    '20261211010000_sxie_v2_core_foundation.sql',
    '20261211020000_sxie_v2_grounded_workspace_search.sql',
    '20261211030000_sxie_v2_outbox_leases.sql',
    '20261216163020_sxie_workspace_knowledge_publication.sql',
    '20261216163152_sxie_knowledge_outbox_projection.sql',
  ].map((name) => readFile(new URL('../supabase/migrations/' + name, import.meta.url), 'utf8')));
  for (let pass = 0; pass < 2; pass += 1) {
    for (const migration of migrations) await db.exec(migration);
  }

  const tables = [
    'workspace_knowledge_conflicts', 'kg_entities', 'kg_edges', 'sxie_memories',
    'sxie_execution_plans', 'sxie_action_executions', 'workspace_event_outbox',
    'workspace_insights', 'learning_proposals', 'sync_change_log',
  ];
  const rls = await db.query<{ relname: string; relrowsecurity: boolean }>(
    "SELECT relname, relrowsecurity FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relname = ANY($1)",
    [tables],
  );
  assert.equal(rls.rows.length, tables.length);
  assert.ok(rls.rows.every((row) => row.relrowsecurity));

  await db.query("INSERT INTO knowledge_documents (id, organization_id, title, source_status) VALUES ($1, $2, 'Draft', 'draft')", [draft, orgA]);
  await db.query("INSERT INTO knowledge_chunks (document_id, organization_id, chunk_content) VALUES ($1, $2, 'Studio reservations draft'), ($3, $2, 'Studio reservations mismatched legacy metadata')", [draft, orgA, docB]);

  for (const role of ['authenticated', 'anon']) {
    await db.exec('SET ROLE ' + role);
    for (const table of tables) {
      await assert.rejects(db.query('SELECT 1 FROM public.' + table + ' LIMIT 1'), { code: '42501' });
    }
    await assert.rejects(db.query("SELECT * FROM sxie_search_workspace_knowledge($1, $2, 'studio')", [orgA, userA]), { code: '42501' });
    await assert.rejects(db.query("SELECT * FROM sxie_claim_events($1, ARRAY['fixture'])", [orgA]), { code: '42501' });
  }

  await db.exec('SET ROLE service_role');
  const search = (organization: string, actor: string, query: string, limit = 5) =>
    db.query<{ document_id: string }>('SELECT * FROM sxie_search_workspace_knowledge($1, $2, $3, $4)', [organization, actor, query, limit]);
  await assert.rejects(search(orgB, userA, 'studio'), { code: '42501' });
  assert.deepEqual((await search(orgA, userA, 'studio')).rows.map((row) => row.document_id), [docA]);
  assert.deepEqual((await search(orgB, userB, 'studio')).rows.map((row) => row.document_id), [docB]);
  assert.equal((await search(orgA, userA, 'xyzzy')).rows.length, 0);
  await assert.rejects(db.query(
    "INSERT INTO workspace_knowledge_conflicts (organization_id, fact_key, doc_a_id, doc_b_id, summary) VALUES ($1, 'hours', $2, $3, 'Source mismatch')",
    [orgA, docA, docB],
  ), { code: '23503' });

  const enqueue = async (organization: string, payload = '{"schema":1}') =>
    (await db.query<{ id: string }>("SELECT sxie_enqueue_event($1, 'fixture', 'scope-key', 'fixture-request', $2::jsonb) AS id", [organization, payload])).rows[0].id;
  const eventA = await enqueue(orgA);
  assert.equal(await enqueue(orgA), eventA);
  const eventB = await enqueue(orgB);
  assert.notEqual(eventA, eventB);
  await assert.rejects(enqueue(orgA, '{"schema":2}'), { code: '23505' });
  await db.exec('BEGIN');
  const rolledBack = await db.query<{ id: string }>(
    "SELECT sxie_enqueue_event($1, 'fixture', 'rollback-key', 'fixture-request', '{}') AS id", [orgA],
  );
  await db.exec('ROLLBACK');
  assert.equal((await db.query('SELECT id FROM workspace_event_outbox WHERE id = $1', [rolledBack.rows[0].id])).rows.length, 0);
  const claim = (org: string) => db.query<{ id: string; lease_token: string; attempts: number }>(
    "SELECT id, lease_token, attempts FROM sxie_claim_events($1, ARRAY['fixture'], 1, 30)", [org],
  );
  const settle = async (org: string, token: string, succeeded: boolean) => (await db.query<{ status: string | null }>(
    'SELECT sxie_settle_event($1, $2, $3, $4) AS status', [org, eventA, token, succeeded],
  )).rows[0].status;
  const [first] = (await claim(orgA)).rows;
  assert.equal(first.id, eventA);
  assert.equal((await claim(orgA)).rows.length, 0);
  assert.equal(await settle(orgB, first.lease_token, true), null);
  await db.query("UPDATE workspace_event_outbox SET lease_expires_at = now() - interval '1 second' WHERE id = $1", [eventA]);
  const [retry] = (await claim(orgA)).rows;
  assert.equal(retry.attempts, 2);
  assert.equal(await settle(orgA, first.lease_token, true), null);
  assert.equal(await settle(orgA, retry.lease_token, false), 'pending');
  assert.equal((await claim(orgA)).rows.length, 0);
  await db.query('UPDATE workspace_event_outbox SET max_attempts = 3, next_attempt_at = now() WHERE id = $1', [eventA]);
  const [finalClaim] = (await claim(orgA)).rows;
  assert.equal(await settle(orgA, finalClaim.lease_token, false), 'dead_letter');
  assert.equal((await claim(orgB)).rows[0].id, eventB);
  await db.query("UPDATE workspace_event_outbox SET max_attempts = 1, lease_expires_at = now() - interval '1 second' WHERE id = $1", [eventB]);
  assert.equal((await claim(orgB)).rows.length, 0);
  const expired = await db.query<{ status: string }>('SELECT status FROM workspace_event_outbox WHERE id = $1', [eventB]);
  assert.equal(expired.rows[0].status, 'dead_letter');

  const predecessor = 'dddd8888-8888-4888-8888-888888888888';
  await db.query("INSERT INTO knowledge_documents (id, organization_id, title, user_id) VALUES ($1, $2, 'Prior policy', $3)", [predecessor, orgA, userA]);
  await db.query("INSERT INTO knowledge_chunks (document_id, organization_id, user_id, chunk_content) VALUES ($1, $2, $3, 'Prior policy described refunds.')", [predecessor, orgA, userA]);
  const revision = 'dddd4444-4444-4444-8444-444444444444';
  const competing = 'dddd5555-5555-4555-8555-555555555555';
  const rollbackDraft = 'dddd6666-6666-4666-8666-666666666666';
  const failedUpload = 'dddd7777-7777-4777-8777-777777777777';
  type Receipt = { documentId: string; sourceStatus: string; eventId: string | null; version: number };
  const save = async (id: string, publish: boolean, actor = userA, content = 'The new cancellation terms allow refunds.') => (await db.query<{ receipt: Receipt }>(
    "SELECT sxie_store_workspace_knowledge($1, $2, $3, 'Cancellation terms', 'faq', NULL, $4, '{}', jsonb_build_array(jsonb_build_object('chunk_content', $4::text, 'token_count', 10)), $5, 'fixture-request') AS receipt",
    [orgA, actor, id, content, publish],
  )).rows[0].receipt;
  const publish = async (id: string, previous: string, correlation = 'fixture-request') => (await db.query<{ receipt: Receipt }>(
    'SELECT sxie_publish_workspace_knowledge($1, $2, $3, $4, $5) AS receipt',
    [orgA, userA, id, previous, correlation],
  )).rows[0].receipt;
  const graphDrain = async () => (await db.query<{ status: { attempted: number; completed: number; failed: number } }>(
    'SELECT sxie_drain_knowledge_publications(10) AS status',
  )).rows[0].status;

  await assert.rejects(save(revision, false, userB), { code: '42501' });
  await db.query("UPDATE organization_members SET role = 'member' WHERE user_id = $1", [userA]);
  await assert.rejects(save(revision, false), { code: '42501' });
  await db.query("UPDATE organization_members SET role = 'owner' WHERE user_id = $1", [userA]);
  const savedDraft = await save(revision, false);
  assert.equal(savedDraft.sourceStatus, 'draft');
  assert.deepEqual(await save(revision, false), savedDraft);
  await assert.rejects(save(revision, false, userA, 'Different content.'), { code: '23505' });
  assert.equal((await search(orgA, userA, 'cancellation')).rows.length, 0);
  const legacySearch = (query: string) => db.query<{ document_id: string }>(
    'SELECT document_id FROM search_knowledge_chunks_fts($1, $2, $3, 10)', [userA, orgA, query],
  );
  assert.equal((await legacySearch('cancellation')).rows.length, 0);
  await assert.rejects(publish(revision, docB), { code: 'P0002' });
  await assert.rejects(publish(revision, predecessor, ''), { code: '22023' });
  assert.equal((await search(orgA, userA, 'prior')).rows[0].document_id, predecessor);
  assert.equal((await search(orgA, userA, 'cancellation')).rows.length, 0);
  await db.exec('RESET ROLE');
  await db.exec("ALTER TABLE knowledge_chunks ADD CONSTRAINT fixture_failed_upload CHECK (chunk_content <> 'Reject chunk insertion.'); SET ROLE service_role;");
  await assert.rejects(save(failedUpload, true, userA, 'Reject chunk insertion.'), { code: '23514' });
  assert.equal((await db.query('SELECT id FROM knowledge_documents WHERE id = $1', [failedUpload])).rows.length, 0);
  await db.exec('BEGIN');
  const rolledBackPublication = await save(rollbackDraft, true);
  assert.ok(rolledBackPublication.eventId);
  await db.exec('ROLLBACK');
  assert.equal((await db.query('SELECT id FROM knowledge_documents WHERE id = $1', [rollbackDraft])).rows.length, 0);
  assert.equal((await db.query('SELECT id FROM workspace_event_outbox WHERE id = $1', [rolledBackPublication.eventId])).rows.length, 0);
  const published = await publish(revision, predecessor);
  assert.equal(published.version, 2);
  assert.equal(published.sourceStatus, 'active');
  assert.deepEqual(await publish(revision, predecessor), published);
  await save(competing, false);
  await assert.rejects(publish(competing, predecessor), { code: '55000' });
  assert.equal((await legacySearch('prior')).rows.length, 0);
  assert.deepEqual((await legacySearch('cancellation')).rows.map((row) => row.document_id), [revision]);
  assert.deepEqual((await search(orgA, userA, 'cancellation')).rows.map((row) => row.document_id), [revision]);
  assert.deepEqual(await graphDrain(), { attempted: 1, completed: 1, failed: 0 });
  assert.deepEqual(await graphDrain(), { attempted: 0, completed: 0, failed: 0 });
  const replayId = 'aaaa9999-9999-4999-8999-999999999999';
  const replay = (actor: string) => db.query<{ receipt: { eventId: string; status: string } }>(
    "SELECT sxie_replay_knowledge_publication($1,$2,$3,$4,'fixture-request') AS receipt",
    [orgA, actor, published.eventId, replayId],
  );
  await assert.rejects(replay(userB), { code: '42501' });
  await assert.rejects(replay(userA), { code: '55000' });
  await db.query("UPDATE workspace_event_outbox SET status = 'dead_letter', dead_letter_reason = 'retry_exhausted' WHERE id = $1", [published.eventId]);
  assert.equal((await replay(userA)).rows[0].receipt.status, 'pending');
  assert.equal((await replay(userA)).rows[0].receipt.status, 'pending');
  assert.equal((await db.query("SELECT id FROM sxie_action_executions WHERE action_name = 'knowledge.publication_replay'")).rows.length, 1);
  assert.deepEqual(await graphDrain(), { attempted: 1, completed: 1, failed: 0 });
  assert.equal((await replay(userA)).rows[0].receipt.status, 'completed');
  const lineage = await db.query<{ newest: string; previous: string }>([
    'SELECT newer.canonical_id AS newest, prior.canonical_id AS previous',
    'FROM kg_edges e JOIN kg_entities newer ON newer.id = e.from_entity_id',
    "JOIN kg_entities prior ON prior.id = e.to_entity_id WHERE e.relation_type = 'supersedes'",
  ].join(' '));
  assert.deepEqual(lineage.rows, [{ newest: revision, previous: predecessor }]);
  await db.exec('SET ROLE authenticated');
  await db.query("SELECT set_config('request.jwt.claim.sub', $1, false)", [userA]);
  assert.equal((await db.query("UPDATE knowledge_documents SET source_status = 'active' WHERE id = $1 RETURNING id", [competing])).rows.length, 0);
  await assert.rejects(db.query("INSERT INTO knowledge_chunks (document_id, user_id, organization_id, chunk_content) VALUES ($1, $2, $3, 'Invalid workspace edit')", [revision, userA, orgA]), { code: '42501' });
  await assert.rejects(db.query('SELECT sxie_drain_knowledge_publications(10)'), { code: '42501' });
  await db.exec('SET ROLE service_role');
  await db.query('DELETE FROM knowledge_documents WHERE id = $1', [revision]);
  assert.equal((await db.query('SELECT id FROM kg_entities WHERE knowledge_document_id = $1', [revision])).rows.length, 0);
  assert.equal((await legacySearch('prior')).rows.length, 0);
  console.log('PASS: Atomic publication, scoped permissions, previous-version retirement and idempotent graph projection.');

  process.env.SUPABASE_URL = 'http://127.0.0.1:9';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'synthetic-sxie-fixture';
  let databaseRequests = 0;
  let databaseAvailable = true;
  let staffRole = 'member';
  globalThis.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input);
    assert.equal(url.origin, 'http://127.0.0.1:9');
    if (url.pathname === '/auth/v1/user') return Response.json({ id: userA });
    if (url.pathname === '/rest/v1/organization_members') {
      assert.equal(url.searchParams.get('user_id'), 'eq.' + userA);
      return Response.json([{ organization_id: orgA, role: staffRole }]);
    }
    if (['/rest/v1/subscriptions', '/rest/v1/subscription_addons', '/rest/v1/entitlement_overrides'].includes(url.pathname)) {
      return Response.json([]);
    }
    if (url.pathname === '/rest/v1/rpc/sxie_store_workspace_knowledge') {
      const args = JSON.parse(String(init?.body));
      const rows = await db.query<{ receipt: Receipt }>(
        'SELECT sxie_store_workspace_knowledge($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9::jsonb,$10,$11) AS receipt',
        [args.p_organization_id, args.p_actor_id, args.p_document_id, args.p_title, args.p_document_type,
          args.p_source_url, args.p_content, JSON.stringify(args.p_metadata), JSON.stringify(args.p_chunks),
          args.p_publish, args.p_correlation_id],
      );
      return Response.json(rows.rows[0].receipt);
    }
    if (url.pathname === '/rest/v1/rpc/sxie_publish_workspace_knowledge') {
      const args = JSON.parse(String(init?.body));
      const rows = await db.query<{ receipt: Receipt }>(
        'SELECT sxie_publish_workspace_knowledge($1,$2,$3,$4,$5) AS receipt',
        [args.p_organization_id, args.p_actor_id, args.p_document_id, args.p_previous_document_id, args.p_correlation_id],
      );
      return Response.json(rows.rows[0].receipt);
    }
    if (url.pathname === '/rest/v1/rpc/sxie_drain_knowledge_publications') {
      return Response.json(await graphDrain());
    }
    if (url.pathname === '/rest/v1/rpc/sxie_workspace_knowledge_evidence') {
      const args = JSON.parse(String(init?.body));
      const result = await db.query('SELECT * FROM sxie_workspace_knowledge_evidence($1, $2, $3)', [
        args.p_organization_id, args.p_actor_id, args.p_document_ids,
      ]);
      return Response.json(result.rows);
    }
    assert.equal(url.pathname, '/rest/v1/rpc/sxie_search_workspace_knowledge');
    databaseRequests += 1;
    if (!databaseAvailable) return Response.json({ message: 'internal fixture detail' }, { status: 503 });
    const args = JSON.parse(String(init?.body));
    return Response.json((await search(args.p_organization_id, args.p_actor_id, args.p_query, args.p_limit)).rows);
  };
  const { POST } = await import('../src/app/api/intelligence/knowledge/retrieve/route');
  const request = (organization: string, payload: object, token = 'Bearer synthetic-session') => POST(new NextRequest(
    'http://127.0.0.1/api/intelligence/knowledge/retrieve', {
      method: 'POST',
      headers: { Authorization: token, 'X-Organization-ID': organization, 'Content-Type': 'application/json', 'X-Correlation-ID': 'fixture-request' },
      body: JSON.stringify(payload),
    },
  ));
  assert.equal((await request(orgA, { query: 'studio' }, '')).status, 401);
  assert.equal((await request(orgB, { query: 'studio' })).status, 403);
  assert.equal((await request(orgA, { query: 'studio', organizationId: orgB })).status, 422);
  assert.equal(databaseRequests, 0);
  const response = await request(orgA, { query: 'studio' });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('x-correlation-id'), 'fixture-request');
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  const result = await response.json();
  assert.deepEqual(result.matches.map((match: { documentId: string }) => match.documentId), [docA]);
  assert.equal(result.shouldAbstain, false);
  assert.equal((await (await request(orgA, { query: 'unmatched' })).json()).shouldAbstain, true);
  databaseAvailable = false;
  const unavailable = await request(orgA, { query: 'studio' });
  assert.equal(unavailable.status, 503);
  assert.doesNotMatch(await unavailable.text(), /internal fixture detail/);
  console.log('PASS: SXIE migration replay, workspace-scoped search, route isolation, and outbox lease recovery.');

  const { POST: ingest } = await import('../src/app/api/knowledge/ingest/route');
  const { POST: publishRoute } = await import('../src/app/api/intelligence/knowledge/publication/route');
  const { drainKnowledgePublications } = await import('../src/lib/sxie/knowledge/publicationWorker');
  const workspaceRequest = (url: string, payload: object) => new NextRequest('http://127.0.0.1' + url, {
    method: 'POST',
    headers: { Authorization: 'Bearer synthetic-session', 'X-Organization-ID': orgA, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const uploadId = 'dddd9999-9999-4999-8999-999999999999';
  const upload = () => ingest(workspaceRequest('/api/knowledge/ingest', {
    requestId: uploadId, documentType: 'faq', title: 'New FAQ', content: 'Pickup is free.\nHours: 9am-5pm', publication: 'draft',
  }));
  assert.equal((await upload()).status, 403);
  staffRole = 'admin';
  const routeDraft = await upload();
  assert.equal(routeDraft.status, 200);
  assert.equal((await routeDraft.json()).sourceStatus, 'draft');
  assert.equal((await search(orgA, userA, 'pickup')).rows.length, 0);
  const routePublished = await publishRoute(workspaceRequest('/api/intelligence/knowledge/publication', { documentId: uploadId }));
  assert.equal(routePublished.status, 200);
  assert.equal((await routePublished.json()).sourceStatus, 'active');
  assert.deepEqual(await drainKnowledgePublications(10), { attempted: 1, completed: 1, failed: 0, available: true });
  assert.deepEqual((await search(orgA, userA, 'pickup')).rows.map((row) => row.document_id), [uploadId]);
  databaseAvailable = true;
  const supported = await request(orgA, { query: 'pickup', includeEvidence: true });
  assert.equal(supported.status, 200);
  const { supportingFacts } = await supported.json();
  assert.deepEqual(supportingFacts, [{ documentId: uploadId, version: 1, factKey: 'business.hours', evidence: 'Hours: 9am-5pm', normalizedValue: '9am-5pm', hasConflict: false }]);
  await assert.rejects(db.query('SELECT * FROM sxie_workspace_knowledge_evidence($1, $2, $3)', [orgA, userB, [uploadId]]), { code: '42501' });
  const privateId = 'dddd1010-1010-4101-8010-101010101010';
  const internal = await ingest(workspaceRequest('/api/knowledge/ingest', {
    requestId: privateId, documentType: 'faq', title: 'Staff guide', content: '[internal only]\nWorkshop price is $24.',
  }));
  assert.equal(internal.status, 200);
  assert.equal((await legacySearch('workshop')).rows.length, 0);
  assert.deepEqual((await search(orgA, userA, 'workshop')).rows.map((row) => row.document_id), [privateId]);
  assert.deepEqual(await graphDrain(), { attempted: 1, completed: 1, failed: 0 });
  assert.equal((await db.query('SELECT id FROM kg_entities WHERE knowledge_document_id = $1 AND entity_type = $2', [privateId, 'operational_fact'])).rows.length, 0);
  const contraryId = 'dddd2020-2020-4202-8020-202020202020';
  const differentHours = await ingest(workspaceRequest('/api/knowledge/ingest', {
    requestId: contraryId, documentType: 'faq', title: 'Updated hours FAQ', content: 'Hours: 8am-4pm.',
  }));
  assert.equal(differentHours.status, 200);
  assert.deepEqual(await graphDrain(), { attempted: 1, completed: 1, failed: 0 });
  const disputed = await request(orgA, { query: 'pickup', includeEvidence: true });
  assert.equal((await disputed.json()).supportingFacts[0].hasConflict, true);
  await db.query('DELETE FROM knowledge_documents WHERE id = $1', [contraryId]);
  const resolved = await request(orgA, { query: 'pickup', includeEvidence: true });
  assert.equal((await resolved.json()).supportingFacts[0].hasConflict, false);
  console.log('PASS: Admin upload, publication and scheduled worker contracts backed by local PostgreSQL.');

  if (process.argv.includes('--benchmark')) {
    await db.exec('RESET ROLE');
    const baselineMigration = await readFile(new URL(
      '../supabase/migrations/20261208180000_product_intelligence_experience_upgrade.sql',
      import.meta.url,
    ), 'utf8');
    const baselineStart = baselineMigration.indexOf('CREATE OR REPLACE FUNCTION public.search_knowledge_chunks_fts(');
    assert.ok(baselineStart >= 0);
    await db.exec(baselineMigration.slice(baselineStart, baselineMigration.indexOf('$$;', baselineStart) + 3));
    await db.exec("CREATE INDEX ON knowledge_chunks USING GIN (to_tsvector('simple', coalesce(chunk_content, '')))");
    await db.query([
      'WITH docs AS (',
      'INSERT INTO knowledge_documents (id, organization_id, title)',
      "SELECT gen_random_uuid(), CASE WHEN n % 2 = 0 THEN $1::uuid ELSE $2::uuid END, 'Synthetic policy ' || n",
      'FROM generate_series(1, 2400) AS series(n) RETURNING id, organization_id, title)',
      'INSERT INTO knowledge_chunks (document_id, organization_id, chunk_index, chunk_content)',
      'SELECT id, organization_id, n, CASE WHEN n = 1 THEN',
      "'Travel reservations deposits cancellations' ELSE 'Studio hours and route availability' END || ' for ' || title",
      'FROM docs CROSS JOIN generate_series(1, 4) AS series(n)',
    ].join('\n'), [orgA, orgB]);
    await db.exec('ANALYZE knowledge_documents; ANALYZE knowledge_chunks; SET ROLE service_role');
    const queries = ['reservations deposits', 'studio hours', 'cancellations', 'route availability', 'unknown'];
    const samples: Record<'legacy' | 'workspace', number[]> = { legacy: [], workspace: [] };
    for (let iteration = 0; iteration < 60; iteration += 1) {
      const query = queries[iteration % queries.length];
      const order = iteration % 2 === 0 ? ['legacy', 'workspace'] as const : ['workspace', 'legacy'] as const;
      for (const mode of order) {
        const start = performance.now();
        const result = mode === 'legacy'
          ? await db.query('SELECT * FROM search_knowledge_chunks_fts($1, $2, $3, 5)', [userA, orgA, query])
          : await search(orgA, userA, query);
        if (iteration >= 10) samples[mode].push(performance.now() - start);
        assert.equal(result.rows.length, query === 'unknown' ? 0 : 5);
      }
    }
    for (const [mode, timings] of Object.entries(samples)) {
      timings.sort((a, b) => a - b);
      const percentile = (p: number) => Number(timings[Math.ceil(timings.length * p) - 1].toFixed(3));
      console.log(JSON.stringify({ mode, samples: timings.length, syntheticChunks: 9600, p50Ms: percentile(0.5), p95Ms: percentile(0.95) }));
    }
    if (process.argv.includes('--explain')) {
      const searchSql = migrations[1].split('RETURN QUERY\n')[1].split('\nEND;')[0]
        .replaceAll('p_organization_id', '$1').replaceAll('search_query', '$2::tsquery').replaceAll('p_limit', '$3');
      const plan = await db.query('EXPLAIN (ANALYZE, BUFFERS) ' + searchSql, [orgA, 'studio | hours', 5]);
      console.log(plan.rows.map((row) => Object.values(row)[0]).join('\n'));
    }
  }
} finally {
  globalThis.fetch = previousFetch;
  await db.close();
}
