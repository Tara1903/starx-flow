import { NextRequest } from 'next/server';

import {
  createIdempotencyKey,
  extractIdempotencyKey,
  runWithIdempotency,
} from '@/lib/idempotency';

let passed = 0;
let failed = 0;

function assert(condition: boolean, label: string) {
  if (condition) {
    console.log(`  [PASS] ${label}`);
    passed++;
  } else {
    console.error(`  [FAIL] ${label}`);
    failed++;
  }
}

async function runTests() {
  process.env.SUPABASE_URL = 'http://127.0.0.1:9';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'synthetic-integrity-fixture';
  const originalFetch = globalThis.fetch;
  const writes: Record<string, unknown>[] = [];
  globalThis.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input, 'http://127.0.0.1:9');
    if (url.origin !== 'http://127.0.0.1:9') throw new Error('Unexpected fixture origin');
    if (url.pathname === '/api/orders') return Response.json({ error: 'Sign in to view orders' }, { status: 401 });
    if (url.pathname === '/rest/v1/orders' && init?.method === 'POST') {
      const row = JSON.parse(String(init.body));
      writes.push(row);
      return Response.json({ ...row, id: 'fixture-order' });
    }
    throw new Error('Unexpected fixture request');
  };
  const { setTestStaffSession } = await import('@/lib/auth/serverAuth');
  const { POST: ordersPOST, PATCH: ordersPATCH } = await import('@/app/api/orders/route');
  const { useOrderStore } = await import('@/store/orderStore');
  console.log('================================================================');
  console.log(' REAL-DATA INTEGRITY, EMPTY STATE & IDEMPOTENCY TEST SUITE');
  console.log('================================================================\n');

  try {
    // 1. Idempotency key generation & extraction
    console.log('1. Idempotency Key Extraction & Coalescing');
    const keyA = createIdempotencyKey('ord');
    const keyB = createIdempotencyKey('ord');
    assert(keyA.startsWith('ord-') && keyA !== keyB, 'createIdempotencyKey generates unique scoped keys');

    const headerReq = new Request('http://localhost/api/orders', {
      method: 'POST',
      headers: { 'Idempotency-Key': 'retry-token-001' },
    });
    assert(
      extractIdempotencyKey(headerReq) === 'retry-token-001',
      'extractIdempotencyKey extracts Idempotency-Key header'
    );

    const bodyReq = new Request('http://localhost/api/orders', { method: 'POST' });
    assert(
      extractIdempotencyKey(bodyReq, { idempotencyKey: 'body-token-002' }) === 'body-token-002',
      'extractIdempotencyKey falls back to body.idempotencyKey'
    );

    // 2. Sequential & concurrent retry deduplication
    console.log('\n2. Sequential & Concurrent Retry Deduplication');
    let sequentialCount = 0;
    const seqKey = `test-seq-${Date.now()}`;
    const first = await runWithIdempotency(seqKey, async () => {
      sequentialCount++;
      return { id: `order-${sequentialCount}` };
    });
    const second = await runWithIdempotency(seqKey, async () => {
      sequentialCount++;
      return { id: `order-${sequentialCount}` };
    });
    assert(
      sequentialCount === 1 && !first.deduplicated && second.deduplicated && first.result.id === second.result.id,
      'Sequential retry with matching key executes mutation once and returns identical cached payload'
    );

    let concurrentCount = 0;
    const concKey = `test-conc-${Date.now()}`;
    const [c1, c2] = await Promise.all([
      runWithIdempotency(concKey, async () => {
        concurrentCount++;
        await new Promise((r) => setTimeout(r, 25));
        return { msgId: `msg-${concurrentCount}` };
      }),
      runWithIdempotency(concKey, async () => {
        concurrentCount++;
        return { msgId: `msg-${concurrentCount}` };
      }),
    ]);
    assert(
      concurrentCount === 1 && c1.result.msgId === c2.result.msgId && (c1.deduplicated || c2.deduplicated),
      'Concurrent double-submit shares in-flight promise and never duplicates mutation'
    );

    // Failed execution must NOT poison cache so user retry succeeds
    let recoveryCount = 0;
    const failKey = `test-fail-${Date.now()}`;
    let threw = false;
    try {
      await runWithIdempotency(failKey, async () => {
        recoveryCount++;
        throw new Error('Transient DB timeout');
      });
    } catch {
      threw = true;
    }
    const recovered = await runWithIdempotency(failKey, async () => {
      recoveryCount++;
      return { recovered: true };
    });
    assert(
      threw && recoveryCount === 2 && !recovered.deduplicated && recovered.result.recovered,
      'Failed mutation cleans in-flight lock so subsequent retry can recover'
    );

    // 3. Honest API validation & zero synthetic 200 fallbacks
    console.log('\n3. Honest API Validation & Store Empty-State Behavior');
    setTestStaffSession({
      user: { id: '11111111-1111-4111-8111-111111111111', email: 'owner@starx.test' },
      organizationId: '22222222-2222-4222-8222-222222222222',
      memberships: [{ organization_id: '22222222-2222-4222-8222-222222222222', role: 'owner' }],
      role: 'owner',
    });

    const badOrderRes = await ordersPOST(
      new NextRequest('http://localhost/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ customerName: 'Jane', items: [] }),
      })
    );
    assert(
      badOrderRes.status === 422 && writes.length === 0,
      'POST /api/orders rejects an empty items array before storage'
    );

    const create = (price: number) => ordersPOST(new NextRequest('http://localhost/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': keyA },
      body: JSON.stringify({ customerName: 'Fixture Customer', items: [{ name: 'Service', quantity: 3, price }] }),
    }));
    const created = await create(12.34);
    const replay = await create(12.34);
    const conflict = await create(12.35);
    assert(created.status === 201 && replay.status === 200 && conflict.status === 409 &&
      writes.length === 1 && writes[0].total_amount === 37.02 &&
      writes[0].user_id === '11111111-1111-4111-8111-111111111111' &&
      writes[0].organization_id === '22222222-2222-4222-8222-222222222222',
      'Order creation binds creator and workspace, calculates totals and rejects conflicting replays');
    const settlement = await ordersPATCH(new NextRequest('http://localhost/api/orders', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderId: '33333333-3333-4333-8333-333333333333', status: 'completed', paymentStatus: 'paid' }),
    }));
    assert(settlement.status === 422, 'Fulfillment updates reject unverified settlement changes');

    // Verify client orderStore starts empty & cleanly handles unauthenticated fetch without injecting fake rows
    await useOrderStore.getState().fetchOrders();
    const orderState = useOrderStore.getState();
    assert(
      Array.isArray(orderState.orders) &&
        orderState.orders.length === 0 &&
        orderState.hasFetched === true &&
        orderState.error === 'Sign in to view orders',
      'useOrderStore initializes empty without seeded fake orders when signed out'
    );
  } finally {
    setTestStaffSession(null);
    globalThis.fetch = originalFetch;
  }

  console.log(`\nReal-Data Integrity Summary: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

runTests().catch((err) => {
  console.error('Unhandled real-data integrity suite error:', err);
  process.exit(1);
});
