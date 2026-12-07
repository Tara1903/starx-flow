import { NextRequest } from 'next/server';
import { extractIdempotencyKey } from '@/lib/idempotency';
import { createFounderOfferApproval } from '@/lib/sales/founding100Engine';
import { handleSalesRouteError, requireSalesActor } from '@/lib/sales/routeHelpers';
import { runDurableSalesIdempotency } from '@/lib/sales/salesApiService';
import { CreateOfferApprovalSchema, salesError, salesOk } from '@/lib/sales/schemas';

export async function POST(req: NextRequest) {
  const gate = await requireSalesActor(req, {
    requiredScope: 'offers.approve',
    requiredCapability: 'offer_approval',
    isMutation: true,
    checkQuota: true,
  });
  if (!gate.ok) return gate.response;

  try {
    const body = await req.json().catch(() => null);
    const parsed = CreateOfferApprovalSchema.safeParse(body);
    if (!parsed.success) {
      return salesError(422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message || 'Invalid approval payload', gate.actor.requestId);
    }

    const idempotencyKey = extractIdempotencyKey(req, body && typeof body === 'object' ? (body as Record<string, unknown>) : undefined);
    const { statusCode, body: payload } = await runDurableSalesIdempotency({
      organizationId: gate.actor.organizationId,
      actorUserId: gate.actor.userId,
      operation: 'founding100.approval.create',
      idempotencyKey,
      payload: parsed.data,
      execute: async () => {
        const approval = await createFounderOfferApproval({
          actor: gate.actor,
          businessId: parsed.data.business_id,
          leadId: parsed.data.lead_id,
          tier: parsed.data.tier,
          interval: parsed.data.interval,
          selectedPlatform: parsed.data.selected_platform,
          monthlyDiscountBps: parsed.data.monthly_discount_bps,
          expiresInHours: parsed.data.expires_in_hours,
        });
        return {
          statusCode: 201,
          body: {
            approval_id: approval.id,
            terms_hash: approval.termsHash,
            discount_bps: approval.discountBps,
            expires_at: approval.expiresAt,
            policy_version: approval.policyVersion,
          },
        };
      },
    });
    return salesOk(payload, gate.actor.requestId, statusCode);
  } catch (err) {
    return handleSalesRouteError(err, gate.actor.requestId);
  }
}
