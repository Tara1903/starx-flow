import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { GET as getSxieOverview } from '../src/app/api/sxie/overview/route';
import { GET as getSxieConflicts } from '../src/app/api/sxie/conflicts/route';
import { POST as postConflictAction } from '../src/app/api/sxie/conflicts/[id]/route';
import { GET as getLearning } from '../src/app/api/sxie/learning/route';
import { POST as postLearningDecision } from '../src/app/api/sxie/learning/[id]/decision/route';
import { GET as getPlans } from '../src/app/api/sxie/plans/route';
import { POST as postPlanAction } from '../src/app/api/sxie/plans/[id]/route';
import { POST as postReplayEvent } from '../src/app/api/sxie/events/replay/route';
import { GET as getMobileSync, POST as postMobileSync } from '../src/app/api/mobile/v1/sync/route';
import { buildPageInfo, parsePaginationParams, resolveCorrelationId } from '../src/lib/sxie/http/apiContract';

async function expect401(resPromise: Promise<Response>, label: string) {
  const res = await resPromise;
  assert.equal(res.status, 401, `${label} must return 401 for unauthenticated caller`);
  assert.ok(res.headers.get('X-Correlation-ID'), `${label} must return X-Correlation-ID`);
  const json = await res.json();
  assert.ok(json.error?.code, `${label} must return canonical error envelope`);
}

async function main() {
  const sampleUuid = '11111111-1111-4111-8111-111111111111';

  // 1. All new SXIE & Mobile Sync routes fail closed (401 + Correlation ID)
  await expect401(
    getSxieOverview(new NextRequest('http://localhost/api/sxie/overview')),
    'GET /api/sxie/overview'
  );
  await expect401(
    getSxieConflicts(new NextRequest('http://localhost/api/sxie/conflicts')),
    'GET /api/sxie/conflicts'
  );
  await expect401(
    postConflictAction(
      new NextRequest(`http://localhost/api/sxie/conflicts/${sampleUuid}`, {
        method: 'POST',
        body: JSON.stringify({ action: 'resolved' }),
      }),
      { params: Promise.resolve({ id: sampleUuid }) }
    ),
    'POST /api/sxie/conflicts/[id]'
  );
  await expect401(
    getLearning(new NextRequest('http://localhost/api/sxie/learning')),
    'GET /api/sxie/learning'
  );
  await expect401(
    postLearningDecision(
      new NextRequest(`http://localhost/api/sxie/learning/${sampleUuid}/decision`, {
        method: 'POST',
        body: JSON.stringify({ decision: 'approved' }),
      }),
      { params: Promise.resolve({ id: sampleUuid }) }
    ),
    'POST /api/sxie/learning/[id]/decision'
  );
  await expect401(
    getPlans(new NextRequest('http://localhost/api/sxie/plans')),
    'GET /api/sxie/plans'
  );
  await expect401(
    postPlanAction(
      new NextRequest(`http://localhost/api/sxie/plans/${sampleUuid}`, {
        method: 'POST',
        body: JSON.stringify({ operation: 'cancel' }),
      }),
      { params: Promise.resolve({ id: sampleUuid }) }
    ),
    'POST /api/sxie/plans/[id]'
  );
  await expect401(
    postReplayEvent(
      new NextRequest('http://localhost/api/sxie/events/replay', {
        method: 'POST',
        body: JSON.stringify({ action: 'replay', eventId: sampleUuid, requestId: sampleUuid }),
      })
    ),
    'POST /api/sxie/events/replay'
  );
  await expect401(
    getMobileSync(new NextRequest('http://localhost/api/mobile/v1/sync?cursor=0')),
    'GET /api/mobile/v1/sync'
  );
  await expect401(
    postMobileSync(
      new NextRequest('http://localhost/api/mobile/v1/sync', {
        method: 'POST',
        body: JSON.stringify({
          clientMutationId: 'mut-client-001',
          mutations: [{ entityType: 'task', entityId: 't1', operation: 'acknowledge', payload: {} }],
        }),
      })
    ),
    'POST /api/mobile/v1/sync'
  );

  // 2. Contract helpers: correlation ID preservation, pagination clamp, cursor calculation
  const req = new NextRequest('http://localhost/api/mobile/v1/sync?limit=500&sort=asc&cursor=12', {
    headers: { 'x-correlation-id': 'mobile-req-123456' },
  });
  assert.equal(resolveCorrelationId(req), 'mobile-req-123456');
  const pag = parsePaginationParams(req.nextUrl.searchParams, { limit: 25, maxLimit: 100 });
  assert.equal(pag.limit, 100);
  assert.equal(pag.sort, 'asc');
  assert.equal(pag.cursor, '12');

  const page = buildPageInfo([{ seq: 1 }, { seq: 2 }, { seq: 3 }], 2);
  assert.equal(page.hasMore, true);
  assert.equal(page.nextCursor, '2');

  console.log('PASS: SXIE 2.0 HTTP & Mobile Sync API contracts verified (10/10 auth gates + pagination).');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
