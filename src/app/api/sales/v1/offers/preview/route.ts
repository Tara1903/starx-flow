import { NextRequest } from 'next/server';
import { previewFounding100Offer } from '@/lib/sales/founding100Engine';
import { handleSalesRouteError, requireSalesActor } from '@/lib/sales/routeHelpers';
import { PreviewOfferInputSchema, salesError, salesOk } from '@/lib/sales/schemas';

export async function POST(req: NextRequest) {
  const gate = await requireSalesActor(req, {
    requiredScope: 'offers.preview',
    requiredCapability: 'offer_preview',
    isMutation: true,
  });
  if (!gate.ok) return gate.response;

  try {
    const body = await req.json().catch(() => null);
    const parsed = PreviewOfferInputSchema.safeParse(body);
    if (!parsed.success) {
      return salesError(422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message || 'Invalid offer preview payload', gate.actor.requestId);
    }

    const preview = await previewFounding100Offer({
      actor: gate.actor,
      businessId: parsed.data.business_id,
      leadId: parsed.data.lead_id,
      tier: parsed.data.tier,
      interval: parsed.data.interval,
      selectedPlatform: parsed.data.selected_platform,
      monthlyDiscountBps: parsed.data.monthly_discount_bps,
      addonIds: parsed.data.addon_ids,
      couponCode: parsed.data.coupon_code,
    });

    return salesOk(preview, gate.actor.requestId);
  } catch (err) {
    return handleSalesRouteError(err, gate.actor.requestId);
  }
}
