import { NextResponse } from 'next/server';
import { webhooks } from '@polar-sh/sdk/2026-10';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { POLAR_PLANS, POLAR_PRODUCT_TO_PLAN } from '@/lib/polar';
import { isValidUuid } from '@/lib/crm/organizationHelper';
import { z } from 'zod';

const PaidOrder = z.object({
  id: z.uuid(),
  paid: z.literal(true),
  status: z.literal('paid'),
  product_id: z.string().nullable(),
  subscription_id: z.uuid().nullable(),
  total_amount: z.number().int().min(0),
  currency: z.string().length(3),
  customer: z.object({ external_id: z.string().nullish() }),
  metadata: z.object({ user_id: z.string().nullish() }).optional(),
});
async function recordPaidSubscriptionOrder(event: webhooks.WebhookOrderPaidPayload, eventId: string) {
  const parsed = PaidOrder.safeParse(event.data);
  if (!parsed.success) {
    return NextResponse.json({ received: false, error: 'Paid order needs reconciliation' }, { status: 422 });
  }
  const order = parsed.data;
  const userId = order.customer.external_id;
  if (!Object.values(POLAR_PLANS).some(plan => plan.productId === order.product_id)) {
    return NextResponse.json({ received: true, note: 'Order is outside the configured subscription catalog' }, { status: 202 });
  }
  const paidAt = new Date(event.timestamp);
  if (!isValidUuid(userId) || !order.subscription_id || (order.metadata?.user_id != null && order.metadata.user_id !== userId) ||
    order.currency.toUpperCase() !== 'USD' ||
    !Number.isFinite(paidAt.getTime()) || !eventId || eventId.length > 255) {
    return NextResponse.json({ received: false, error: 'Paid order needs reconciliation' }, { status: 422 });
  }
  const { data, error } = await supabaseAdmin.rpc('record_verified_polar_paid_order', {
    p_event_id: eventId, p_order_id: order.id, p_user_id: userId, p_subscription_id: order.subscription_id,
    p_total_minor: order.total_amount, p_currency: 'USD', p_paid_at: paidAt.toISOString(),
  });
  if (error || !['recorded', 'duplicate'].includes(data?.status)) {
    return NextResponse.json({ received: false, error: 'Paid order could not be recorded' }, { status: 500 });
  }
  return NextResponse.json({ received: true, duplicate: data.status === 'duplicate' });
}

export async function processPolarWebhook(request: Request): Promise<Response> {
  const webhookSecret = process.env.POLAR_WEBHOOK_SECRET;

  if (!webhookSecret) {
    console.error('[Polar Webhook] Critical: POLAR_WEBHOOK_SECRET is not configured');
    return new NextResponse('Webhook secret not configured', { status: 500 });
  }

  const rawBody = await request.text();
  const headers = {
    'webhook-id': request.headers.get('webhook-id') ?? '',
    'webhook-timestamp': request.headers.get('webhook-timestamp') ?? '',
    'webhook-signature': request.headers.get('webhook-signature') ?? '',
  };

  let event: Awaited<ReturnType<typeof webhooks.validateEvent>>;
  try {
    event = await webhooks.validateEvent(rawBody, headers, webhookSecret);
  } catch (error: any) {
    const isVerificationError =
      error instanceof webhooks.PolarWebhookVerificationError ||
      error?.name === 'PolarWebhookVerificationError' ||
      error?.constructor?.name === 'PolarWebhookVerificationError' ||
      error?.message?.includes('timestamp') ||
      error?.message?.includes('signature');

    if (isVerificationError) {
      console.warn('[Polar Webhook] Verification Failed:', error.message);
      return NextResponse.json({ received: false, error: 'Invalid signature' }, { status: 403 });
    }

    const isUnknownTypeError =
      error instanceof webhooks.PolarWebhookUnknownTypeError ||
      error?.name === 'PolarWebhookUnknownTypeError';

    if (isUnknownTypeError) {
      // Signed, but an event type this SDK version doesn't recognize. Acknowledge so Polar doesn't retry.
      return NextResponse.json({ received: true, note: 'Unknown event type acknowledged' }, { status: 202 });
    }

    const isPolarError =
      error instanceof webhooks.PolarWebhookError ||
      error?.name === 'PolarWebhookError';

    if (isPolarError) {
      return NextResponse.json({ received: false, error: error.message }, { status: 400 });
    }

    return NextResponse.json({ received: false, error: error.message || 'Webhook verification error' }, { status: 403 });
  }

  const eventId = headers['webhook-id'];
  const eventType = event.type;
  if (event.type === 'order.paid') {
    return recordPaidSubscriptionOrder(event, eventId);
  }

  if (!eventId || eventId.length > 255) return NextResponse.json({ received: false }, { status: 400 });
  const { data: claimRows, error: claimError } = await supabaseAdmin.rpc('claim_polar_webhook_event', {
    p_event_id: eventId,
    p_event_type: eventType,
    p_lease_seconds: 300,
  });
  if (claimError || !Array.isArray(claimRows) || typeof claimRows[0]?.claimed !== 'boolean') {
    return NextResponse.json({ received: false, error: 'Could not claim Polar event' }, { status: 503 });
  }
  if (!claimRows[0].claimed) {
    const recorded = claimRows[0].claim_status === 'processed';
    return NextResponse.json({ received: recorded, duplicate: recorded }, { status: recorded ? 200 : 503 });
  }

  try {
    switch (event.type) {
      case 'subscription.created':
      case 'subscription.active':
      case 'subscription.updated':
      case 'subscription.cycled':
      case 'subscription.past_due':
      case 'subscription.paused':
      case 'subscription.resumed':
      case 'subscription.uncanceled': {
        const dataObj = event.data;
        const userId = dataObj.customer?.external_id;
        const planId = Object.hasOwn(POLAR_PRODUCT_TO_PLAN, dataObj.product_id) && POLAR_PRODUCT_TO_PLAN[dataObj.product_id];
        if (!planId) break;
        if (!isValidUuid(userId) || (dataObj.metadata?.user_id != null && dataObj.metadata.user_id !== userId) ||
          !Number.isSafeInteger(dataObj.amount) || dataObj.amount < 0 || dataObj.currency.toUpperCase() !== 'USD' ||
          !Number.isFinite(Date.parse(dataObj.current_period_start)) || !Number.isFinite(Date.parse(dataObj.current_period_end))) {
          throw new Error('Subscription identity or billing details require reconciliation');
        }
        const status = dataObj.status === 'canceled' ? 'cancelled' : dataObj.status;
        const { error: subscriptionError } = await supabaseAdmin.from('subscriptions').upsert(
            {
            user_id: userId,
            billing_provider: 'polar',
            polar_customer_id: dataObj.customer_id,
            polar_subscription_id: dataObj.id,
            polar_product_id: dataObj.product_id,
            plan_id: planId,
            status,
            amount: dataObj.amount / 100,
            currency: 'USD',
            current_period_start: dataObj.current_period_start,
            current_period_end: dataObj.current_period_end,
            cancel_at: dataObj.cancel_at_period_end ? dataObj.current_period_end : null,
            updated_at: new Date().toISOString(),
            },
            { onConflict: 'user_id' }
        );
        if (subscriptionError) throw subscriptionError;

        if (status === 'active') {
          const { error: profileError } = await supabaseAdmin.from('profiles').update({ plan: planId }).eq('id', userId);
          if (profileError) throw profileError;
        }
        break;
      }

      case 'subscription.canceled': {
        const dataObj = event.data;
        const subscriptionId = dataObj.id;
        const cancelAtPeriodEnd = Boolean(dataObj.cancel_at_period_end);

        if (cancelAtPeriodEnd) {
          const { error: cancellationError } = await supabaseAdmin
            .from('subscriptions')
            .update({
              cancel_at: dataObj.current_period_end || new Date().toISOString(),
              updated_at: new Date().toISOString(),
            })
            .eq('polar_subscription_id', subscriptionId);
          if (cancellationError) throw cancellationError;
        } else {
          const { error: cancellationError } = await supabaseAdmin
            .from('subscriptions')
            .update({
              status: 'cancelled',
              cancelled_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            })
            .eq('polar_subscription_id', subscriptionId);
          if (cancellationError) throw cancellationError;
        }
        break;
      }

      case 'subscription.revoked': {
        const dataObj = event.data;
        const subscriptionId = dataObj.id;
        const { data: sub, error: lookupError } = await supabaseAdmin
          .from('subscriptions')
          .select('user_id')
          .eq('polar_subscription_id', subscriptionId)
          .maybeSingle();
        if (lookupError) throw lookupError;

        const { error: revocationError } = await supabaseAdmin
          .from('subscriptions')
          .update({
            status: 'cancelled',
            cancelled_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          })
          .eq('polar_subscription_id', subscriptionId);
        if (revocationError) throw revocationError;

        if (sub?.user_id) {
          const { error: profileError } = await supabaseAdmin.from('profiles').update({ plan: 'free' }).eq('id', sub.user_id);
          if (profileError) throw profileError;
        }
        break;
      }

      default:
        // Acknowledge unhandled events
        break;
    }

    // Mark event as processed
    const { error: completionError } = await supabaseAdmin
      .from('polar_webhook_events')
      .update({
        status: 'processed',
        processed_at: new Date().toISOString(),
      })
      .eq('event_id', eventId);
    if (completionError) throw completionError;

    return NextResponse.json({ received: true });
  } catch (err: unknown) {
    console.error('[Polar Webhook] Subscription event processing failed.');

    try {
      await supabaseAdmin
        .from('polar_webhook_events')
        .update({
          status: 'failed',
          error_message: err instanceof Error ? err.message : 'Subscription write failed',
        })
        .eq('event_id', eventId);
    } catch {
      // Ignore
    }

    return NextResponse.json({ error: 'Webhook processing failed' }, { status: 500 });
  }
}
