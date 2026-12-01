import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { renderPaymentReceiptEmail } from '@/lib/email/templates';
import { ResendEmailAdapter } from '@/lib/integrations/email/resendEmailAdapter';
import { CANONICAL_PLANS, getPlanByCreemProductId, normalizePlanId, normalizeBillingCycle, type BillingCycle, type PaidPlanTier } from '@/lib/plans';
import {
  resolvePlanFromCreemProduct,
  verifyCreemWebhookSignature,
  type CreemProduct,
  type CreemTransaction,
} from './creemClient';
import type { SubscriptionStatus } from './types';

interface CreemWebhookEnvelope {
  id?: string;
  eventType?: string;
  type?: string;
  created_at?: number | string;
  object?: Record<string, unknown>;
}

function asRecord(val: unknown): Record<string, unknown> | null {
  return typeof val === 'object' && val !== null && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : null;
}

function asString(val: unknown): string | null {
  return typeof val === 'string' && val.trim().length > 0 ? val.trim() : null;
}

function asNumber(val: unknown): number | null {
  return typeof val === 'number' && Number.isFinite(val) ? val : null;
}

function toIsoTimestamp(val: unknown, fallbackIso: string): string {
  if (typeof val === 'number' && Number.isFinite(val)) {
    const ms = val < 10_000_000_000 ? val * 1000 : val;
    const d = new Date(ms);
    if (!Number.isNaN(d.getTime())) return d.toISOString();
  }
  if (typeof val === 'string' && val.trim()) {
    const d = new Date(val);
    if (!Number.isNaN(d.getTime())) return d.toISOString();
  }
  return fallbackIso;
}

function extractCustomerInfo(obj: Record<string, unknown>): {
  customerId: string | null;
  customerEmail: string | null;
  customerName: string | null;
} {
  const raw = obj.customer;
  if (typeof raw === 'string') {
    return { customerId: asString(raw), customerEmail: null, customerName: null };
  }
  const rec = asRecord(raw);
  return {
    customerId: rec ? asString(rec.id) : null,
    customerEmail: rec ? asString(rec.email) : null,
    customerName: rec ? asString(rec.name) : null,
  };
}

function mapCreemStatus(eventType: string, rawStatus: string | null): {
  status: SubscriptionStatus;
  cancelAtPeriodEnd: boolean;
} {
  const normalized = (rawStatus || '').toLowerCase();

  if (eventType === 'subscription.scheduled_cancel' || normalized === 'scheduled_cancel') {
    return { status: 'active', cancelAtPeriodEnd: true };
  }
  if (eventType === 'subscription.canceled' || normalized === 'canceled' || normalized === 'cancelled') {
    return { status: 'cancelled', cancelAtPeriodEnd: false };
  }
  if (eventType === 'subscription.expired' || normalized === 'expired') {
    return { status: 'expired', cancelAtPeriodEnd: false };
  }
  if (eventType === 'subscription.paused' || normalized === 'paused') {
    return { status: 'paused', cancelAtPeriodEnd: false };
  }
  if (eventType === 'subscription.past_due' || normalized === 'past_due') {
    return { status: 'past_due', cancelAtPeriodEnd: false };
  }
  if (eventType === 'subscription.unpaid' || normalized === 'unpaid') {
    return { status: 'unpaid', cancelAtPeriodEnd: false };
  }
  if (eventType === 'subscription.trialing' || normalized === 'trialing') {
    return { status: 'trialing', cancelAtPeriodEnd: false };
  }
  return { status: 'active', cancelAtPeriodEnd: false };
}

async function resolveWorkspaceOwnershipFromExistingSubscription(
  providerSubscriptionId: string | null,
): Promise<{ organizationId: string | null; userId: string | null }> {
  if (!providerSubscriptionId) return { organizationId: null, userId: null };
  const { data } = await supabaseAdmin
    .from('subscriptions')
    .select('organization_id, user_id')
    .eq('provider_subscription_id', providerSubscriptionId)
    .maybeSingle();

  return {
    organizationId: asString(data?.organization_id),
    userId: asString(data?.user_id),
  };
}

async function resolvePlanDetails(
  productField: unknown,
  metadata: Record<string, unknown> | null,
): Promise<{
  productId: string | null;
  planId: PaidPlanTier | null;
  billingCycle: BillingCycle;
  productPriceMinor: number | null;
}> {
  const productRec = asRecord(productField);
  const productId = typeof productField === 'string' ? asString(productField) : asString(productRec?.id);
  const externalId = productRec ? asString(productRec.external_id) : null;
  const productPriceMinor = productRec ? asNumber(productRec.price) : null;

  const localMatch = getPlanByCreemProductId(productId, externalId);
  if (localMatch && localMatch.plan.id !== 'free') {
    return {
      productId,
      planId: localMatch.plan.id as PaidPlanTier,
      billingCycle: localMatch.billingCycle,
      productPriceMinor: productPriceMinor ?? (localMatch.billingCycle === 'annual' ? localMatch.plan.annualPriceInCents : localMatch.plan.priceInCents),
    };
  }

  const remoteMatch = await resolvePlanFromCreemProduct(
    productRec ? (productRec as unknown as Partial<CreemProduct>) : productId,
  );
  if (remoteMatch) {
    const plan = CANONICAL_PLANS[remoteMatch.planId];
    return {
      productId,
      planId: remoteMatch.planId,
      billingCycle: remoteMatch.billingCycle,
      productPriceMinor: productPriceMinor ?? (remoteMatch.billingCycle === 'annual' ? plan.annualPriceInCents : plan.priceInCents),
    };
  }

  const metaPlan = metadata ? normalizePlanId(asString(metadata.plan_id)) : 'free';
  const metaCycle = normalizeBillingCycle(metadata ? asString(metadata.billing_cycle) : null);
  if (metaPlan !== 'free') {
    const plan = CANONICAL_PLANS[metaPlan];
    return {
      productId,
      planId: metaPlan,
      billingCycle: metaCycle,
      productPriceMinor: productPriceMinor ?? (metaCycle === 'annual' ? plan.annualPriceInCents : plan.priceInCents),
    };
  }

  return { productId, planId: null, billingCycle: 'monthly', productPriceMinor };
}

export async function processCreemWebhook(request: Request): Promise<Response> {
  const webhookSecret = (process.env.CREEM_WEBHOOK_SECRET || '').trim();
  if (!webhookSecret) {
    console.error('[Creem Webhook] Critical: CREEM_WEBHOOK_SECRET is not configured');
    return NextResponse.json(
      { received: false, error: 'Webhook verification secret not configured' },
      { status: 503 },
    );
  }

  const rawBody = await request.text();
  const signatureHeader = request.headers.get('creem-signature') || request.headers.get('x-creem-signature');

  if (!verifyCreemWebhookSignature(rawBody, signatureHeader, webhookSecret)) {
    return NextResponse.json({ received: false, error: 'Invalid webhook signature' }, { status: 403 });
  }

  let envelope: CreemWebhookEnvelope;
  try {
    envelope = JSON.parse(rawBody) as CreemWebhookEnvelope;
  } catch {
    return NextResponse.json({ received: false, error: 'Malformed JSON webhook payload' }, { status: 400 });
  }

  const eventType = asString(envelope.eventType) || asString(envelope.type);
  const object = asRecord(envelope.object);
  const eventId = asString(envelope.id);

  if (!eventType || !object || !eventId) {
    return NextResponse.json({ received: false, error: 'Missing required webhook fields' }, { status: 400 });
  }

  const fallbackNow = new Date().toISOString();
  const eventAt = toIsoTimestamp(envelope.created_at, fallbackNow);

  const { data: claimRows, error: claimError } = await supabaseAdmin.rpc('claim_billing_webhook_event', {
    p_event_id: eventId,
    p_provider: 'creem',
    p_event_type: eventType,
  });

  if (claimError) {
    console.error('[Creem Webhook] Failed to claim event idempotency lock.');
    return NextResponse.json({ received: false, error: 'Could not claim billing webhook event' }, { status: 503 });
  }

  const claimResult = Array.isArray(claimRows) ? claimRows[0] : claimRows;
  if (!claimResult?.claimed) {
    return NextResponse.json({ received: true, duplicate: true }, { status: 200 });
  }

  const markEventProcessed = async () => {
    await supabaseAdmin
      .from('billing_webhook_events')
      .update({ status: 'processed', processed_at: new Date().toISOString(), error_message: null })
      .eq('event_id', eventId);
  };

  const markEventFailed = async (errMsg: string) => {
    await supabaseAdmin
      .from('billing_webhook_events')
      .update({ status: 'failed', error_message: errMsg.slice(0, 500) })
      .eq('event_id', eventId);
  };

  try {
    if (eventType === 'refund.created' || eventType === 'dispute.created') {
      const targetStatus = eventType === 'refund.created' ? 'refunded' : 'disputed';
      const txObj = asRecord(object.transaction);
      const orderId =
        asString(object.order_id) ||
        asString(asRecord(object.order)?.id) ||
        asString(object.transaction_id) ||
        asString(txObj?.order) ||
        asString(txObj?.id);

      if (orderId) {
        await supabaseAdmin
          .from('invoices')
          .update({ status: targetStatus })
          .eq('provider_order_id', orderId)
          .eq('billing_provider', 'creem');
      }

      await markEventProcessed();
      return NextResponse.json({ received: true, eventType, status: targetStatus }, { status: 200 });
    }

    const isCheckoutCompleted = eventType === 'checkout.completed';
    const isSubscriptionEvent = eventType.startsWith('subscription.');

    if (!isCheckoutCompleted && !isSubscriptionEvent) {
      await markEventProcessed();
      return NextResponse.json({ received: true, ignored: true, eventType }, { status: 202 });
    }

    const checkoutSubscription = isCheckoutCompleted ? asRecord(object.subscription) : null;
    const subscriptionObj = checkoutSubscription || (isSubscriptionEvent ? object : null);
    const metadata =
      asRecord(object.metadata) ||
      (subscriptionObj ? asRecord(subscriptionObj.metadata) : null);

    const providerSubscriptionId =
      asString(subscriptionObj?.id) ||
      (isCheckoutCompleted ? asString(object.subscription) : null) ||
      asString(object.subscription_id);

    const { customerId, customerEmail, customerName } = extractCustomerInfo(subscriptionObj || object);
    const planDetails = await resolvePlanDetails(
      subscriptionObj?.product ?? object.product,
      metadata,
    );

    if (!planDetails.planId) {
      await markEventProcessed();
      return NextResponse.json({ received: true, ignored: true, reason: 'Unmapped product' }, { status: 202 });
    }

    const metaOrgId =
      asString(metadata?.organization_id) ||
      asString(metadata?.referenceId) ||
      asString(metadata?.tenant_id);
    const metaUserId = asString(metadata?.user_id);

    const existingOwner =
      !metaOrgId || !metaUserId
        ? await resolveWorkspaceOwnershipFromExistingSubscription(providerSubscriptionId)
        : { organizationId: metaOrgId, userId: metaUserId };

    const organizationId = metaOrgId || existingOwner.organizationId;
    const userId = metaUserId || existingOwner.userId;

    if (!organizationId || !userId) {
      const reason = 'Webhook missing verified workspace organization_id or user_id metadata.';
      await markEventFailed(reason);
      return NextResponse.json({ received: false, error: reason }, { status: 422 });
    }

    const rawSubStatus = asString(subscriptionObj?.status) || (isCheckoutCompleted ? 'active' : null);
    const { status: mappedStatus, cancelAtPeriodEnd } = mapCreemStatus(eventType, rawSubStatus);

    const periodStart = toIsoTimestamp(
      subscriptionObj?.current_period_start_date,
      eventAt,
    );
    const periodEndFallback = new Date(
      new Date(periodStart).getTime() + (planDetails.billingCycle === 'annual' ? 365 : 30) * 86_400_000,
    ).toISOString();
    const periodEnd = toIsoTimestamp(
      subscriptionObj?.current_period_end_date ?? subscriptionObj?.next_transaction_date,
      periodEndFallback,
    );
    const cancelAtRaw = subscriptionObj?.canceled_at ?? (cancelAtPeriodEnd ? periodEnd : null);
    const cancelAt = cancelAtRaw ? toIsoTimestamp(cancelAtRaw, periodEnd) : null;

    const amountMinor = planDetails.productPriceMinor ?? 0;

    if (providerSubscriptionId) {
      const { data: applyResult, error: subError } = await supabaseAdmin.rpc(
        'apply_verified_billing_subscription',
        {
          p_provider: 'creem',
          p_provider_subscription_id: providerSubscriptionId,
          p_organization_id: organizationId,
          p_user_id: userId,
          p_provider_customer_id: customerId,
          p_provider_product_id: planDetails.productId,
          p_plan_id: planDetails.planId,
          p_billing_cycle: planDetails.billingCycle,
          p_status: mappedStatus,
          p_amount_minor: amountMinor,
          p_period_start: periodStart,
          p_period_end: periodEnd,
          p_cancel_at: cancelAt,
          p_cancel_at_period_end: cancelAtPeriodEnd,
          p_event_at: eventAt,
        },
      );

      if (subError) {
        await markEventFailed(subError.message || 'apply_verified_billing_subscription failed');
        return NextResponse.json({ received: false, error: 'Failed to apply subscription state' }, { status: 500 });
      }

      if (applyResult === 'ownership_mismatch' || applyResult === 'invalid') {
        await markEventFailed(`Subscription rejected: ${applyResult}`);
        return NextResponse.json(
          { received: false, error: `Subscription ownership or payload rejected (${applyResult})` },
          { status: applyResult === 'ownership_mismatch' ? 422 : 400 },
        );
      }
    }

    // Record paid order / receipt for initial checkout or subscription renewal
    const orderRec = asRecord(object.order);
    const txRec = (asRecord(object.last_transaction) || asRecord(subscriptionObj?.last_transaction)) as CreemTransaction | null;
    const shouldRecordOrder =
      eventType === 'subscription.paid' ||
      (isCheckoutCompleted && (Boolean(orderRec) || Boolean(txRec)));

    if (shouldRecordOrder) {
      const orderId =
        asString(orderRec?.id) ||
        asString(txRec?.order) ||
        asString(txRec?.id) ||
        asString(subscriptionObj?.last_transaction_id) ||
        (isCheckoutCompleted ? asString(object.id) : null) ||
        eventId;

      const txCurrency = (
        asString(orderRec?.currency) ||
        asString(txRec?.currency) ||
        'USD'
      ).toUpperCase();

      const paidMinorRaw =
        asNumber(orderRec?.amount_paid) ??
        asNumber(orderRec?.total_amount) ??
        asNumber(orderRec?.amount) ??
        asNumber(txRec?.amount_paid) ??
        asNumber(txRec?.amount) ??
        amountMinor;

      const receiptUrl =
        asString(orderRec?.receipt_url) ||
        asString(object.receipt_url) ||
        null;

      if (txCurrency !== 'USD' || paidMinorRaw === null || paidMinorRaw < 0) {
        await markEventFailed('Invalid invoice currency or amount on Creem paid event.');
        return NextResponse.json({ received: false, error: 'Invalid paid order currency or amount' }, { status: 422 });
      }

      const paidAt = toIsoTimestamp(orderRec?.created_at ?? txRec?.created_at, eventAt);
      const { error: orderErr } = await supabaseAdmin.rpc('record_verified_billing_order', {
        p_provider: 'creem',
        p_order_id: orderId,
        p_invoice_id: asString(txRec?.id) || orderId,
        p_user_id: userId,
        p_organization_id: organizationId,
        p_provider_subscription_id: providerSubscriptionId,
        p_total_minor: Math.round(paidMinorRaw),
        p_currency: txCurrency,
        p_paid_at: paidAt,
        p_receipt_url: receiptUrl,
      });

      if (orderErr) {
        await markEventFailed(orderErr.message || 'record_verified_billing_order failed');
        return NextResponse.json({ received: false, error: 'Failed to record billing order' }, { status: 500 });
      }

      if (customerEmail && process.env.RESEND_API_KEY) {
        const plan = CANONICAL_PLANS[planDetails.planId];
        const rendered = renderPaymentReceiptEmail({
          customerName: customerName || customerEmail.split('@')[0] || 'Customer',
          planName: `StarX Flow ${plan.name}`,
          amount: `$${(Math.round(paidMinorRaw) / 100).toFixed(2)}`,
          currency: txCurrency,
          billingPeriod: planDetails.billingCycle,
          transactionId: orderId,
          invoiceUrl: receiptUrl || undefined,
          nextBillingDate: new Date(periodEnd).toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'long',
            day: 'numeric',
          }),
        });
        const resend = new ResendEmailAdapter();
        resend
          .sendEmail({
            organizationId,
            to: customerEmail,
            subject: rendered.subject,
            html: rendered.html,
            text: rendered.text,
            idempotencyKey: `creem-receipt:${orderId}`,
          })
          .catch((err) => {
            console.warn('[Creem Webhook] Receipt email skipped:', err?.message || err);
          });
      }
    }

    await markEventProcessed();
    return NextResponse.json({ received: true, duplicate: false, eventType }, { status: 200 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unexpected Creem webhook processing failure';
    console.error('[Creem Webhook] Error:', message);
    await markEventFailed(message).catch(() => {});
    return NextResponse.json({ received: false, error: 'Webhook processing error' }, { status: 500 });
  }
}
