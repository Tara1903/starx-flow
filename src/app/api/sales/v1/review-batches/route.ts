import { NextRequest } from 'next/server';
import { extractIdempotencyKey } from '@/lib/idempotency';
import { handleSalesRouteError, requireSalesActor } from '@/lib/sales/routeHelpers';
import { createReviewBatch, listReviewBatches, runDurableSalesIdempotency } from '@/lib/sales/salesApiService';
import { MAX_PROPOSAL_JSON_BYTES, salesError, salesOk } from '@/lib/sales/schemas';

export async function GET(req: NextRequest) {
  const gate = await requireSalesActor(req, { requiredScope: 'crm.read', requiredCapability: 'crm_read' });
  if (!gate.ok) return gate.response;

  try {
    const batches = await listReviewBatches(gate.actor);
    return salesOk({ items: batches }, gate.actor.requestId);
  } catch (err) {
    return handleSalesRouteError(err, gate.actor.requestId);
  }
}

export async function POST(req: NextRequest) {
  const gate = await requireSalesActor(req, {
    requiredCapability: 'proposals',
    isMutation: true,
    checkQuota: true,
  });
  if (!gate.ok) return gate.response;

  try {
    const rawText = await req.text();
    const rawByteLength = Buffer.byteLength(rawText, 'utf8');
    if (rawByteLength > MAX_PROPOSAL_JSON_BYTES) {
      return salesError(413, 'PAYLOAD_TOO_LARGE', 'Proposal batch exceeds 1 MiB size ceiling.', gate.actor.requestId);
    }
    let body: unknown = null;
    try {
      body = rawText ? JSON.parse(rawText) : null;
    } catch {
      return salesError(400, 'BAD_JSON', 'Malformed proposal JSON body.', gate.actor.requestId);
    }

    const idempotencyKey = extractIdempotencyKey(req, body && typeof body === 'object' ? (body as Record<string, unknown>) : undefined);
    const { statusCode, body: payload } = await runDurableSalesIdempotency({
      organizationId: gate.actor.organizationId,
      actorUserId: gate.actor.userId,
      operation: 'sales.review_batch.create',
      idempotencyKey,
      payload: body,
      execute: async () => {
        const batch = await createReviewBatch(gate.actor, body, rawByteLength);
        return { statusCode: 201, body: { batch } };
      },
    });
    return salesOk(payload, gate.actor.requestId, statusCode);
  } catch (err) {
    return handleSalesRouteError(err, gate.actor.requestId);
  }
}
