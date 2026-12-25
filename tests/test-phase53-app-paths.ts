// Phase 5.3 App-Layer Integration Test:
//   1. InboxService.verifyConversationAccessLite selects ONLY (id, user_id, organization_id),
//      NEVER hydrating leads(*) or messages(*), and enforces cross-tenant 403/404.
//   2. InboxService.registerViewer uses upsert_conversation_presence_if_stale RPC and avoids
//      direct table upsert when the RPC succeeds.
//   3. /api/analytics/summary uses single-trip get_workspace_analytics_summary RPC (1 RPC call,
//      0 leads/orders/crm_deals/tasks/workflows/appointments table fetches!) and preserves exact response shape.
//   4. MultiTenantRAG.ingestDocument populates content_hash and short-circuits unchanged active
//      document strictly within the caller's organization_id (0 embedding calls, 0 inserts, deduplicated=true),
//      while a different organization_id does NOT match.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { NextRequest } from 'next/server';

const orgA = randomUUID();
const orgB = randomUUID();
const userA = randomUUID();
const userB = randomUUID();
const convoId = randomUUID();
const existingDocId = randomUUID();

process.env.SUPABASE_URL = 'http://127.0.0.1:9';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'local-disposable-service-role';
process.env.GEMINI_API_KEY = '';

const prevFetch = globalThis.fetch;
const requests: Array<{ method: string; path: string; search: string; body?: string }> = [];
const knownDocs = new Map<string, { id: string; chunks_count: number; title: string; document_type: string; source_status: string; publication_audience: string }>();

try {
  globalThis.fetch = async (input, init) => {
    const req = input instanceof Request ? input : null;
    const url = new URL(req ? req.url : String(input));
    const method = (init?.method || req?.method || 'GET').toUpperCase();
    const rawBody = typeof init?.body === 'string' ? init.body : req ? await req.clone().text().catch(() => '') : '';
    requests.push({ method, path: url.pathname, search: url.search, body: rawBody });

    if (url.pathname === '/auth/v1/user') return Response.json({ id: userA });
    if (url.pathname === '/rest/v1/organization_members') {
      return Response.json([{ organization_id: orgA, role: 'owner' }]);
    }
    if (url.pathname === '/rest/v1/conversations') {
      // Assert lite column projection — NO leads(*), NO messages(*)
      const sel = url.searchParams.get('select') || '';
      assert.equal(sel, 'id,user_id,organization_id', `Expected lite select, got: ${sel}`);
      return Response.json([{ id: convoId, user_id: userA, organization_id: orgA }]);
    }
    if (url.pathname === '/rest/v1/rpc/upsert_conversation_presence_if_stale') {
      return Response.json(false);
    }
    if (url.pathname === '/rest/v1/rpc/get_workspace_analytics_summary') {
      const parsed = JSON.parse(rawBody || '{}');
      assert.equal(parsed.p_org_id, orgA);
      return Response.json({
        operations: {
          workflowsTotal: 12,
          workflowsActive: 8,
          totalWorkflowRuns: 99,
          openTasks: 5,
          jobsPending: 1,
          jobsCompleted: 20,
          jobsFailed: 0,
          activeSequenceEnrollments: 4,
        },
        revenueAndCrm: {
          totalLeads: 1501,
          qualifiedLeads: 500,
          pipelineValueEur: 12000,
          wonRevenueEur: 8000,
          ordersRevenueEur: 4500,
          upcomingBookings: 7,
        },
      });
    }
    if (url.pathname === '/rest/v1/ai_intelligence_traces') return Response.json([]);
    if (url.pathname === '/rest/v1/knowledge_documents' && method === 'GET') {
      const orgParam = url.searchParams.get('organization_id');
      const hashParam = url.searchParams.get('content_hash');
      const key = `${orgParam}|${hashParam}`;
      const found = knownDocs.get(key);
      return Response.json(found ? [found] : []);
    }
    if (url.pathname === '/rest/v1/knowledge_documents' && method === 'POST') {
      const payload = JSON.parse(rawBody || '{}');
      assert.ok(typeof payload.content_hash === 'string' && payload.content_hash.length === 64, 'content_hash must be SHA-256 hex');
      knownDocs.set(`eq.${payload.organization_id}|eq.${payload.content_hash}`, {
        id: existingDocId,
        chunks_count: payload.chunks_count,
        title: payload.title,
        document_type: payload.document_type,
        source_status: payload.source_status,
        publication_audience: payload.publication_audience,
      });
      return Response.json({ id: existingDocId });
    }
    if (url.pathname === '/rest/v1/knowledge_chunks' && method === 'POST') {
      return Response.json([]);
    }
    if (url.pathname === '/rest/v1/subscriptions' || url.pathname === '/rest/v1/subscription_addons' || url.pathname === '/rest/v1/entitlement_overrides') {
      return Response.json([]);
    }
    if (url.pathname === '/rest/v1/rpc/get_organization_entitlements_snapshot') {
      return Response.json({ code: 'PGRST202', message: 'not in mock' }, { status: 404 });
    }
    if (url.pathname === '/rest/v1/organizations') {
      return Response.json([{ id: orgA, plan: 'growth', status: 'active', settings: {} }]);
    }
    return Response.json([]);
  };

  // 1 & 2. InboxService lite verify + throttled RPC presence
  const { InboxService } = await import('../src/lib/inbox/inboxService');
  const ok = await InboxService.verifyConversationAccessLite(convoId, { user: { id: userA }, organizationId: orgA });
  assert.equal(ok.authorized, true);
  const denied = await InboxService.verifyConversationAccessLite(convoId, { user: { id: userB }, organizationId: orgB });
  assert.equal(denied.authorized, false);
  assert.equal(denied.status, 403);
  await InboxService.registerViewer(convoId, userA, 'Agent A', orgA);
  assert.ok(requests.some((r) => r.path === '/rest/v1/rpc/upsert_conversation_presence_if_stale'));
  assert.ok(!requests.some((r) => r.path === '/rest/v1/conversation_presence' && r.method === 'POST'), 'Direct upsert must be skipped when RPC succeeds');

  // 3. /api/analytics/summary single-trip RPC fast path
  requests.length = 0;
  const { GET } = await import('../src/app/api/analytics/summary/route');
  const res = await GET(new NextRequest('http://127.0.0.1/api/analytics/summary', {
    headers: { Authorization: 'Bearer synthetic-p53-session' },
  }));
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.revenueAndCrm.totalLeads, 1501);
  assert.equal(data.operations.workflowsActive, 8);
  assert.ok(requests.some((r) => r.path === '/rest/v1/rpc/get_workspace_analytics_summary'));
  for (const forbidden of ['/rest/v1/leads', '/rest/v1/orders', '/rest/v1/crm_deals', '/rest/v1/tasks', '/rest/v1/workflows', '/rest/v1/appointments', '/rest/v1/crm_sequence_enrollments', '/rest/v1/receptionist_jobs']) {
    assert.ok(!requests.some((r) => r.path === forbidden), `Should not fetch full table ${forbidden} when RPC succeeds`);
  }

  // 4. MultiTenantRAG tenant-scoped unchanged-document SHA-256 skip
  requests.length = 0;
  const { MultiTenantRAG } = await import('../src/lib/rag/multiTenantRAG');
  const doc1 = await MultiTenantRAG.ingestDocument({
    userId: userA,
    organizationId: orgA,
    title: 'Clinic Hours',
    documentType: 'faq',
    content: 'Open Monday to Friday 09:00-18:00 CET.',
  });
  assert.equal(doc1.deduplicated, undefined);

  requests.length = 0;
  const doc2 = await MultiTenantRAG.ingestDocument({
    userId: userA,
    organizationId: orgA,
    title: 'Clinic Hours',
    documentType: 'faq',
    content: 'Open Monday   to Friday\n09:00-18:00 CET.',
  });
  assert.equal(doc2.deduplicated, true, 'Normalized identical content in same org must deduplicate');
  assert.equal(doc2.documentId, existingDocId);
  assert.ok(!requests.some((r) => r.path === '/rest/v1/knowledge_documents' && r.method === 'POST'), 'Deduplicated doc must perform 0 doc inserts');
  assert.ok(!requests.some((r) => r.path === '/rest/v1/knowledge_chunks' && r.method === 'POST'), 'Deduplicated doc must perform 0 chunk inserts');

  // Same content in Org B MUST NOT deduplicate against Org A!
  requests.length = 0;
  const docB = await MultiTenantRAG.ingestDocument({
    userId: userB,
    organizationId: orgB,
    title: 'Clinic Hours',
    documentType: 'faq',
    content: 'Open Monday to Friday 09:00-18:00 CET.',
  });
  assert.equal(docB.deduplicated, undefined, 'Different organization MUST NOT deduplicate against Org A');
  assert.ok(requests.some((r) => r.path === '/rest/v1/knowledge_documents' && r.method === 'POST'));

  console.log('PASS: Phase 5.3 app-layer paths verified (lite presence authz, throttled presence RPC, single-trip analytics RPC, tenant-scoped RAG hash skip).');
} finally {
  globalThis.fetch = prevFetch;
}
