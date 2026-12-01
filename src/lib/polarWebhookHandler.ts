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
  metadata: z.object({ user_id: z.string().nullish(), tenant_id: z.string().nullish() }).optional(),
});
async function recordPaidSubscriptionOrder(event: webhooks.WebhookOrderPaidPayload, eventId: string) {
  const parsed = PaidOrder.safeParse(event.data);
  if (!parsed.success) {
    return NextResponse.json({ received: false, error: 'Paid order needs reconciliation' }, { status: 422 });
  }
  const order = parsed.data;
  const userId = order.customer.external_id;
  const workspaceId = order.metadata?.tenant_id;
  if (!Object.values(POLAR_PLANS).some(plan => plan.productId === order.product_id)) {
    return NextResponse.json({ received: true, note: 'Order is outside the configured subscription catalog' }, { status: 202 });
  }
  const paidAt = new Date(event.timestamp);
  if (!isValidUuid(userId) || !isValidUuid(workspaceId) || !order.subscription_id || (order.metadata?.user_id != null && order.metadata.user_id !== userId) ||
    order.currency.toUpperCase() !== 'USD' ||
    !Number.isFinite(paidAt.getTime()) || !eventId || eventId.length > 255) {
    return NextResponse.json({ received: false, error: 'Paid order needs reconciliation' }, { status: 422 });
  }
  const { data, error } = await supabaseAdmin.rpc('record_verified_polar_workspace_order', {
    p_event_id: eventId, p_order_id: order.id, p_user_id: userId, p_organization_id: workspaceId,
    p_subscription_id: order.subscription_id,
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
    if (event.type.startsWith('subscription.')) {
      const subscription = event.data as typeof event.data & {
        id?: string; customer?: { external_id?: string | null }; customer_id?: string;
        product_id?: string; metadata?: Record<string, unknown>; status?: string;
        amount?: number; currency?: string; current_period_start?: string;
        current_period_end?: string; cancel_at_period_end?: boolean;
      };
      const metadataOwner = subscription.metadata?.user_id;
      const metadataWorkspace = subscription.metadata?.tenant_id;
      const ownerId = subscription.customer?.external_id ?? (typeof metadataOwner === 'string' ? metadataOwner : null);
      const workspaceId = typeof metadataWorkspace === 'string' ? metadataWorkspace : null;
      const planId = subscription.product_id && Object.hasOwn(POLAR_PRODUCT_TO_PLAN, subscription.product_id)
        ? POLAR_PRODUCT_TO_PLAN[subscription.product_id] : null;
      const eventAt = new Date(event.timestamp);
      if (!isValidUuid(subscription.id) || !Number.isFinite(eventAt.getTime()) ||
        (ownerId != null && !isValidUuid(ownerId)) ||
        (workspaceId != null && !isValidUuid(workspaceId)) ||
        (subscription.metadata?.user_id != null && subscription.metadata.user_id !== ownerId) ||
        (subscription.currency != null && subscription.currency.toUpperCase() !== 'USD') ||
        (subscription.amount != null && (!Number.isSafeInteger(subscription.amount) || subscription.amount < 0))) {
        throw new Error('Subscription identity or billing details require reconciliation');
      }
      const status = event.type === 'subscription.revoked' ? 'revoked'
        : subscription.status === 'canceled' ? 'cancelled' : subscription.status;
      if (!status) throw new Error('Subscription status requires reconciliation');
      const { data: result, error: subscriptionError } = await supabaseAdmin.rpc('apply_verified_polar_subscription', {
        p_subscription_id: subscription.id, p_organization_id: workspaceId ?? null,
        p_user_id: ownerId ?? null, p_customer_id: subscription.customer_id ?? null,
        p_product_id: subscription.product_id ?? null, p_plan_id: planId,
        p_status: status, p_amount_minor: subscription.amount ?? null,
        p_period_start: subscription.current_period_start ?? null,
        p_period_end: subscription.current_period_end ?? null,
        p_cancel_at: subscription.cancel_at_period_end ? subscription.current_period_end ?? null : null,
        p_event_at: eventAt.toISOString(),
      });
      if (subscriptionError || !['applied', 'stale'].includes(result)) {
        throw new Error('Subscription ownership or event order requires reconciliation');
      }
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
