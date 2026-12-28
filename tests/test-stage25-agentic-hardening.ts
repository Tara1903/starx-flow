import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { ModelGateway } from '../src/lib/sxie/gateway/modelGateway';
import { MultiTenantRAG } from '../src/lib/rag/multiTenantRAG';
import { setTestStaffSession } from '../src/lib/auth/serverAuth';
import { POST as mobileSyncPost } from '../src/app/api/mobile/v1/sync/route';
import { POST as approvalsPost } from '../src/app/api/autopilot/approvals/route';

const ORG_A = '11111111-1111-4111-8111-111111111111';
const ORG_B = '22222222-2222-4222-8222-222222222222';
const USER_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

async function main() {
  // 1. ModelGateway.stream() circuit-open pre-check skips provider & fails cleanly
  ModelGateway.clearHealthStateForTests();
  const prevNvidia = process.env.NVIDIA_API_KEY;
  const prevGemini = process.env.GEMINI_API_KEY;
  process.env.NVIDIA_API_KEY = 'sk-test-nvidia-dummy-key';
  delete process.env.GEMINI_API_KEY;

  let fetchCalls = 0;
  const origFetch = globalThis.fetch;
  globalThis.fetch = (async () => {
    fetchCalls += 1;
    return new Response('rate limit', { status: 429 });
  }) as typeof fetch;

  try {
    const firstDeltas: string[] = [];
    for await (const chunk of ModelGateway.stream({
      organizationId: ORG_A,
      correlationId: 's25-stream-1',
      capability: 'streaming',
      systemPrompt: 'sys',
      userPrompt: 'hello',
      preferredProvider: 'nvidia',
    })) {
      if (chunk.error) firstDeltas.push(chunk.error);
    }
    assert.equal(fetchCalls, 1, 'First stream call should hit provider once');
    assert.ok(firstDeltas.some((e) => e.includes('429')), 'Should report 429 error');
    assert.equal(ModelGateway.getProviderHealth('nvidia').healthy, false, '429 must open NVIDIA circuit');

    const secondDeltas: string[] = [];
    for await (const chunk of ModelGateway.stream({
      organizationId: ORG_A,
      correlationId: 's25-stream-2',
      capability: 'streaming',
      systemPrompt: 'sys',
      userPrompt: 'hello again',
      preferredProvider: 'nvidia',
    })) {
      if (chunk.error) secondDeltas.push(chunk.error);
    }
    assert.equal(fetchCalls, 1, 'Second stream call MUST skip circuit-open provider without fetching');
    assert.ok(secondDeltas.some((e) => e.includes('circuit open')), 'Must surface circuit open reason');
  } finally {
    globalThis.fetch = origFetch;
    if (prevNvidia === undefined) delete process.env.NVIDIA_API_KEY;
    else process.env.NVIDIA_API_KEY = prevNvidia;
    if (prevGemini === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prevGemini;
    ModelGateway.clearHealthStateForTests();
  }

  // 2. MultiTenantRAG.deleteDocument enforces organization_id tenant isolation in-memory
  const docA = await MultiTenantRAG.ingestDocument({
    userId: USER_A,
    organizationId: ORG_A,
    title: 'Clinic Policy A',
    content: 'Standard crown deposit is EUR 350 effective Jan 1.',
    documentType: 'policy',
    metadata: { verified: true },
  });
  // Org B attempting to delete Org A's doc (even with same userId!) MUST fail closed
  const crossDelete = await MultiTenantRAG.deleteDocument(USER_A, docA.documentId, ORG_B);
  assert.equal(crossDelete, false, 'Cross-tenant deleteDocument MUST return false');
  const stillThere = await MultiTenantRAG.retrieveContext({
    userId: USER_A,
    organizationId: ORG_A,
    query: 'crown deposit',
  });
  assert.ok(stillThere.hasSufficientContext, 'Org A doc must survive cross-tenant delete attempt');
  const orgBRead = await MultiTenantRAG.retrieveContext({
    userId: USER_A,
    organizationId: ORG_B,
    query: 'crown deposit',
  });
  assert.equal(orgBRead.hasSufficientContext, false, 'Org B must NEVER retrieve Org A document');
  const legitDelete = await MultiTenantRAG.deleteDocument(USER_A, docA.documentId, ORG_A);
  assert.equal(legitDelete, true, 'Same-org deleteDocument must succeed');

  // 3. POST /api/mobile/v1/sync rejects unimplemented entity types (no fake accepted: N stub!)
  setTestStaffSession({
    user: { id: USER_A, email: 'owner@apex-clinic.example' },
    organizationId: ORG_A,
    memberships: [{ organization_id: ORG_A, role: 'owner' }],
    role: 'owner',
  });
  const unsupportedRes = await mobileSyncPost(
    new NextRequest('http://localhost:3000/api/mobile/v1/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-organization-id': ORG_A },
      body: JSON.stringify({
        clientMutationId: 'mut-unsupported-001',
        mutations: [{ entityType: 'lead', entityId: 'l1', operation: 'upsert', payload: { name: 'X' } }],
      }),
    })
  );
  assert.equal(unsupportedRes.status, 422, 'Unsupported sync entity must fail closed 422');
  const unsupportedBody = await unsupportedRes.json();
  assert.equal(unsupportedBody.error?.code, 'UNSUPPORTED_SYNC_ENTITY');

  // Task sync when Supabase admin is unconfigured in local unit test must return 503 (never fake success!)
  const taskNoDbRes = await mobileSyncPost(
    new NextRequest('http://localhost:3000/api/mobile/v1/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-organization-id': ORG_A },
      body: JSON.stringify({
        clientMutationId: 'mut-task-nodb-001',
        mutations: [{ entityType: 'task', entityId: 'new-1', operation: 'upsert', payload: { title: 'Follow up' } }],
      }),
    })
  );
  assert.equal(taskNoDbRes.status, 503, 'Task sync without DB store must fail closed 503');

  // 4. Cross-org header spoofing on approvals POST denied 403
  const spoofApproval = await approvalsPost(
    new NextRequest('http://localhost:3000/api/autopilot/approvals', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-organization-id': ORG_B },
      body: JSON.stringify({ approvalId: '33333333-3333-4333-8333-333333333333', decision: 'approve' }),
    })
  );
  assert.equal(spoofApproval.status, 403, 'Cross-org approval POST must be denied 403');
  setTestStaffSession(null);

  console.log('PASS: Stage 2.5 backend hardening verified (ModelGateway.stream circuit-open, RAG tenant delete isolation, mobile sync fail-closed, approvals cross-org deny).');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
