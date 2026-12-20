import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { renderPaymentReceiptEmail } from '@/lib/email/templates';
import { ResendEmailAdapter } from '@/lib/integrations/email/resendEmailAdapter';
import {
  ADDON_PRODUCTS_BY_ID,
  CANONICAL_PLANS,
  getPlanByCreemProductId,
  normalizeBillingCycle,
  PLATFORM_CHANNELS,
  type BillingCycle,
  type PaidPlanTier,
  type PlatformChannel,
} from '@/lib/plans';
import {
  getCreemTransaction,
  resolveCreemConfig,
  resolvePlanFromCreemProduct,
  verifyCreemWebhookSignature,
  type CreemProduct,
  type CreemTransaction,
} from './creemClient';
import type { SubscriptionStatus } from './types';

const SUBSCRIPTION_EVENTS = new Set([
  'subscription.active', 'subscription.paid', 'subscription.update', 'subscription.trialing',
  'subscription.scheduled_cancel', 'subscription.canceled', 'subscription.expired',
  'subscription.paused', 'subscription.past_due', 'subscription.unpaid',
]);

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

function idOf(value: unknown): string | null {
  return asString(value) || asString(asRecord(value)?.id);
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
  status: SubscriptionStatus | null;
  cancelAtPeriodEnd: boolean;
} {
  const normalized = (rawStatus || '').toLowerCase();

  if (eventType === 'subscription.scheduled_cancel' || normalized === 'scheduled_cancel') {
    return { status: 'active', cancelAtPeriodEnd: true };
  }
  if (eventType === 'subscription.canceled' || normalized === 'canceled' || normalized === 'cancelled') {
    return { status: 'cancelled', cancelAtPeriodEnd: false };
  }
  if (eventType === 'subscription.expired' && normalized === 'active') {
    return { status: 'past_due', cancelAtPeriodEnd: false };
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
  if (normalized === 'incomplete') return { status: 'incomplete', cancelAtPeriodEnd: false };
  if (normalized === 'active' || eventType === 'subscription.paid' || eventType === 'subscription.active') {
    return { status: 'active', cancelAtPeriodEnd: false };
  }
  return { status: null, cancelAtPeriodEnd: false };
}

async function resolveWorkspaceOwnershipFromExistingSubscription(
  providerSubscriptionId: string | null,
): Promise<{ organizationId: string | null; userId: string | null }> {
  if (!providerSubscriptionId) return { organizationId: null, userId: null };
  const { data, error } = await supabaseAdmin
    .from('subscriptions')
    .select('organization_id, user_id')
    .eq('billing_provider', 'creem')
    .eq('provider_subscription_id', providerSubscriptionId)
    .maybeSingle();

  if (error) throw error;
  return {
    organizationId: asString(data?.organization_id),
    userId: asString(data?.user_id),
  };
}

async function resolvePlanDetails(
  productField: unknown,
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

  if (!envelope || typeof envelope !== 'object') {
    return NextResponse.json({ received: false, error: 'Malformed webhook envelope' }, { status: 400 });
  }
  const eventType = asString(envelope.eventType) || asString(envelope.type);
  const object = asRecord(envelope.object);
  const eventId = asString(envelope.id);

  if (!eventType || !object || !eventId) {
    return NextResponse.json({ received: false, error: 'Missing required webhook fields' }, { status: 400 });
  }

  let mode: 'test' | 'live';
  try {
    mode = resolveCreemConfig().mode;
  } catch {
    return NextResponse.json({ received: false, error: 'Creem billing is disabled' }, { status: 503 });
  }

  const providerMode = asString(object.mode) || asString(asRecord(object.subscription)?.mode);
  if (providerMode && (mode === 'live' ? !['prod', 'live', 'production'].includes(providerMode) : !['test', 'sandbox'].includes(providerMode))) {
    return NextResponse.json({ received: false, error: 'Webhook environment mismatch' }, { status: 403 });
  }
  const eventAt = toIsoTimestamp(envelope.created_at, '');
  if (!eventAt) {
    return NextResponse.json({ received: false, error: 'Missing provider event timestamp' }, { status: 400 });
  }

  const { data: claimRows, error: claimError } = await supabaseAdmin.rpc('claim_creem_webhook_event', {
    p_event_id: eventId,
    p_event_type: eventType,
  });
  if (claimError) {
    return NextResponse.json({ received: false, error: 'Could not claim billing webhook event' }, { status: 503 });
  }

  const claim = claimRows?.[0];
  if (!claim?.claim_token) {
    return claim?.current_status === 'processed'
      ? NextResponse.json({ received: true, duplicate: true })
      : NextResponse.json({ received: false, error: 'Billing webhook is already in progress' }, { status: 503 });
  }

  const finish = async (message: string | null) => {
    const { data, error } = await supabaseAdmin.rpc('finish_creem_webhook_event', {
      p_event_id: eventId,
      p_claim_token: claim.claim_token,
      p_error: message,
    });
    if (error || data !== true) throw new Error('Could not finish billing webhook claim');
  };
  const markEventProcessed = () => finish(null);
  const markEventFailed = (message: string) => finish(message);

  try {
    if (eventType === 'refund.created' || eventType === 'dispute.created') {
      const tx = asRecord(object.transaction);
      const transactionId = asString(tx?.id) || asString(object.transaction_id) || asString(object.transaction);
      const subscriptionId = asString(asRecord(object.subscription)?.id) || asString(object.subscription);
      const orderId = asString(object.order_id) || asString(asRecord(object.order)?.id) ||
        asString(tx?.order) || asString(asRecord(tx?.order)?.id);
      if (eventType === 'refund.created' && asString(object.status) && object.status !== 'succeeded') {
        await markEventProcessed();
        return NextResponse.json({ received: true, ignored: true, eventType });
      }
      const targetStatus = eventType === 'dispute.created' ? 'disputed'
        : tx?.status === 'partially_refunded' ? 'partially_refunded' : 'refunded';
      const reconcile = (resolvedOrderId: string | null) => supabaseAdmin.rpc('reconcile_creem_invoice_status', {
        p_order_id: resolvedOrderId,
        p_transaction_id: transactionId,
        p_subscription_id: subscriptionId,
        p_status: targetStatus,
        p_refund_minor: tx?.status === 'refunded' ? null : asNumber(object.refund_amount) ?? asNumber(object.amount),
      });

      let result = await reconcile(orderId);
      if (!result.error && result.data === 'missing' && transactionId) {
        const tx = await getCreemTransaction(transactionId);
        const remoteOrderId = idOf(tx.order) || orderId || transactionId;
        const remoteSubscriptionId = idOf(tx.subscription) || subscriptionId;
        if (remoteSubscriptionId && tx.id === transactionId && (!subscriptionId || subscriptionId === remoteSubscriptionId)) {
          const owner = await resolveWorkspaceOwnershipFromExistingSubscription(remoteSubscriptionId);
          const paidAmount = asNumber(tx.amount_paid);
          if (owner.organizationId && owner.userId && paidAmount !== null && tx.currency) {
            const written = await supabaseAdmin.rpc('record_verified_billing_order', {
              p_provider: 'creem', p_order_id: remoteOrderId, p_invoice_id: tx.id,
              p_user_id: owner.userId, p_organization_id: owner.organizationId,
              p_provider_subscription_id: remoteSubscriptionId, p_total_minor: paidAmount,
              p_currency: tx.currency.toUpperCase(), p_paid_at: toIsoTimestamp(tx.created_at, eventAt),
              p_receipt_url: null,
            });
            if (written.error || !['recorded', 'duplicate'].includes(written.data?.status)) {
              throw new Error('Could not reconcile the original Creem invoice');
            }
            result = await reconcile(remoteOrderId);
          }
        } else if (tx.type === 'payment' && !remoteSubscriptionId) {
          await markEventProcessed();
          return NextResponse.json({ received: true, ignored: true, eventType });
        }
      }
      if (result.error || result.data !== 'applied') throw new Error('Creem adjustment is waiting for its invoice');

      // Reverse add-on entitlement tied to a fully refunded or disputed order (safe no-op if none)
      if ((targetStatus === 'refunded' || targetStatus === 'disputed') && orderId) {
        const addonRevRes = await supabaseAdmin
          .from('subscription_addons')
          .update({ status: 'revoked', remaining_quantity: 0, updated_at: new Date().toISOString() })
          .eq('creem_order_id', orderId)
          .eq('status', 'active');
        if (addonRevRes?.error) {
          console.warn('[Creem Webhook] Add-on refund reversal warning:', addonRevRes.error.message);
        }
      }

      await markEventProcessed();
      return NextResponse.json({ received: true, eventType, status: targetStatus });
    }

    const isCheckoutCompleted = eventType === 'checkout.completed';
    const isSubscriptionEvent = SUBSCRIPTION_EVENTS.has(eventType);
    if (!isCheckoutCompleted && !isSubscriptionEvent) {
      await markEventProcessed();
      return NextResponse.json({ received: true, ignored: true, eventType });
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

    const addonIdMeta = asString(metadata?.addon_id);
    if (addonIdMeta && isCheckoutCompleted) {
      const addonDef = ADDON_PRODUCTS_BY_ID[addonIdMeta];
      const orgId = asString(metadata?.organization_id) || asString(metadata?.referenceId) || asString(metadata?.tenant_id);
      const userIdMeta = asString(metadata?.user_id);
      const qtyRaw = Number(asString(metadata?.quantity) || asNumber(metadata?.quantity) || 1);
      const quantity = Number.isInteger(qtyRaw) && qtyRaw > 0 && qtyRaw <= 100 ? qtyRaw : 1;
      const orderRecAddon = asRecord(object.order);
      const txRecAddon = asRecord(object.last_transaction) as CreemTransaction | null;
      const txIdAddon = asString(txRecAddon?.id) || idOf(orderRecAddon?.transaction);
      const orderIdAddon = asString(orderRecAddon?.id) || idOf(txRecAddon?.order) || txIdAddon || asString(object.id);
      const txCurrencyAddon = (asString(txRecAddon?.currency) || asString(orderRecAddon?.currency) || 'USD').toUpperCase();
      const paidMinorAddon = asNumber(txRecAddon?.amount_paid) ?? asNumber(orderRecAddon?.amount_paid) ??
        (orderRecAddon?.status === 'paid' ? asNumber(orderRecAddon.amount) : null);

      if (!addonDef || !orgId || !userIdMeta || !orderIdAddon || txCurrencyAddon !== 'USD' || paidMinorAddon === null || paidMinorAddon < 0) {
        const reason = 'Invalid payment or workspace metadata on Creem add-on checkout.';
        await markEventFailed(reason);
        return NextResponse.json({ received: false, error: reason }, { status: 422 });
      }

      const billingInterval = addonDef.kind === 'consumption_pack'
        ? 'one_time'
        : normalizeBillingCycle(asString(metadata?.billing_cycle));
      const expectedMinor =
        (addonDef.kind === 'recurring_capacity' && billingInterval === 'annual'
          ? addonDef.annualPriceUsd ?? addonDef.priceUsd * 12
          : addonDef.priceUsd) *
        100 *
        quantity;
      if (expectedMinor > 0 && paidMinorAddon === 0) {
        const reason = 'Unexpected zero payment on paid Creem add-on checkout.';
        await markEventFailed(reason);
        return NextResponse.json({ received: false, error: reason }, { status: 422 });
      }

      const { data: existingAddon } = await supabaseAdmin
        .from('subscription_addons')
        .select('id')
        .eq('organization_id', orgId)
        .eq('creem_order_id', orderIdAddon)
        .maybeSingle();

      if (!existingAddon) {
        const grantedUnits = quantity * addonDef.quantity;
        const expiryDays =
          addonDef.kind === 'recurring_capacity'
            ? billingInterval === 'annual'
              ? 365
              : 30
            : (addonDef.expiryMonths ?? 12) * 30;
        const expiresAt = new Date(Date.now() + expiryDays * 86_400_000).toISOString();
        const unitPriceCents =
          addonDef.kind === 'recurring_capacity' && billingInterval === 'annual'
            ? Math.round((addonDef.annualPriceUsd ?? addonDef.priceUsd * 12) * 100)
            : addonDef.priceUsd * 100;

        const { error: addonInsertErr } = await supabaseAdmin.from('subscription_addons').insert({
          organization_id: orgId,
          addon_id: addonDef.id,
          kind: addonDef.kind,
          resource: addonDef.resource,
          initial_quantity: grantedUnits,
          remaining_quantity: grantedUnits,
          unit_price_cents: unitPriceCents,
          billing_interval: billingInterval,
          status: 'active',
          creem_order_id: orderIdAddon,
          provider_subscription_id: providerSubscriptionId || null,
          expires_at: expiresAt,
        });
        // Ignore duplicate-key conflict (idempotent concurrent replay)
        if (addonInsertErr && addonInsertErr.code !== '23505') throw addonInsertErr;
      }

      const { error: orderErr } = await supabaseAdmin.rpc('record_verified_billing_order', {
        p_provider: 'creem',
        p_order_id: orderIdAddon,
        p_invoice_id: txIdAddon || orderIdAddon,
        p_user_id: userIdMeta,
        p_organization_id: orgId,
        p_provider_subscription_id: providerSubscriptionId || null,
        p_total_minor: Math.round(paidMinorAddon),
        p_currency: txCurrencyAddon,
        p_paid_at: eventAt,
        p_receipt_url: asString(orderRecAddon?.receipt_url) || null,
      });
      if (orderErr) throw orderErr;

      await markEventProcessed();
      return NextResponse.json({ received: true, duplicate: false, eventType, addonProvisioned: addonDef.id });
    }

    if (!providerSubscriptionId) {
      await markEventProcessed();
      return NextResponse.json({ received: true, ignored: true, eventType });
    }
    const { customerId, customerEmail, customerName } = extractCustomerInfo(
      subscriptionObj?.customer ? subscriptionObj : object,
    );
    const planDetails = await resolvePlanDetails(
      subscriptionObj?.product ?? object.product,
    );

    if (!planDetails.planId) {
      throw new Error('Creem subscription product is missing from the approved catalog');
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

    const rawSubStatus = asString(subscriptionObj?.status);
    const { status: mappedStatus, cancelAtPeriodEnd } = mapCreemStatus(eventType, rawSubStatus);
    if (!mappedStatus) throw new Error('Creem subscription status is missing or unsupported');

    const periodStart = toIsoTimestamp(subscriptionObj?.current_period_start_date, '') || null;
    const periodEnd = toIsoTimestamp(
      subscriptionObj?.current_period_end_date ?? subscriptionObj?.next_transaction_date,
      '',
    ) || null;
    const cancelAtRaw = subscriptionObj?.canceled_at ?? (cancelAtPeriodEnd ? periodEnd : null);
    const cancelAt = cancelAtRaw ? toIsoTimestamp(cancelAtRaw, periodEnd || eventAt) : null;

    const amountMinor = planDetails.productPriceMinor ?? 0;

    // Validate the payment evidence before applying any state from a paid event.
    const orderRec = asRecord(object.order);
    let txRec = (asRecord(object.last_transaction) || asRecord(subscriptionObj?.last_transaction)) as CreemTransaction | null;
    const transactionId = asString(txRec?.id) || idOf(orderRec?.transaction) || asString(subscriptionObj?.last_transaction_id);
    const shouldRecordOrder = eventType === 'subscription.paid' || (isCheckoutCompleted && mappedStatus === 'active');

    if (shouldRecordOrder && !txRec && transactionId) {
      txRec = await getCreemTransaction(transactionId);
      if (txRec.id !== transactionId) throw new Error('Creem returned an unexpected transaction');
    }
    const orderId = asString(orderRec?.id) || idOf(txRec?.order) || transactionId;
    const txCurrency = (asString(txRec?.currency) || asString(orderRec?.currency) || '').toUpperCase();
    const paidMinorRaw = asNumber(txRec?.amount_paid) ?? asNumber(orderRec?.amount_paid) ??
      (orderRec?.status === 'paid' ? asNumber(orderRec.amount) : null);
    if (shouldRecordOrder && (!orderId || txCurrency !== 'USD' || paidMinorRaw === null ||
      !Number.isSafeInteger(paidMinorRaw) || paidMinorRaw < 0 ||
      (idOf(txRec?.subscription) && idOf(txRec?.subscription) !== providerSubscriptionId))) {
      await markEventFailed('Invalid or mismatched payment evidence on Creem paid event.');
      return NextResponse.json({ received: false, error: 'Invalid paid order evidence' }, { status: 422 });
    }

    let subscriptionApplyResult: string | null = null;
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
      subscriptionApplyResult = typeof applyResult === 'string' ? applyResult : null;

      if (subError) {
        await markEventFailed(subError.message || 'apply_verified_billing_subscription failed');
        return NextResponse.json({ received: false, error: 'Failed to apply subscription state' }, { status: 500 });
      }

      if (applyResult === 'subscription_conflict') throw new Error('Another Creem subscription is linked to this workspace');
      if (applyResult === 'ownership_mismatch' || applyResult === 'invalid') {
        await markEventFailed(`Subscription rejected: ${applyResult}`);
        return NextResponse.json(
          { received: false, error: `Subscription ownership or payload rejected (${applyResult})` },
          { status: applyResult === 'ownership_mismatch' ? 422 : 400 },
        );
      }
    }

    if (shouldRecordOrder && orderId && paidMinorRaw !== null) {
      const receiptUrl =
        asString(orderRec?.receipt_url) ||
        asString(object.receipt_url) ||
        null;

      const paidAt = toIsoTimestamp(orderRec?.created_at ?? txRec?.created_at, eventAt);
      const { data: orderResult, error: orderErr } = await supabaseAdmin.rpc('record_verified_billing_order', {
        p_provider: 'creem',
        p_order_id: orderId,
        p_invoice_id: transactionId || orderId,
        p_user_id: userId,
        p_organization_id: organizationId,
        p_provider_subscription_id: providerSubscriptionId,
        p_total_minor: Math.round(paidMinorRaw),
        p_currency: txCurrency,
        p_paid_at: paidAt,
        p_receipt_url: receiptUrl,
      });

      if (orderErr || !['recorded', 'duplicate'].includes(orderResult?.status)) {
        await markEventFailed(orderErr?.message || 'record_verified_billing_order failed');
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
          nextBillingDate: periodEnd ? new Date(periodEnd).toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'long',
            day: 'numeric',
          }) : undefined,
        });
        const resend = new ResendEmailAdapter();
        await resend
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

    const checkoutRequest = isCheckoutCompleted ? asString(object.request_id) : null;
    let checkoutReservedPlatform: PlatformChannel | null = null;
    if (checkoutRequest && /^[0-9a-f-]{36}$/i.test(checkoutRequest)) {
      const { data: reservedRow } = await supabaseAdmin
        .from('creem_workspace_checkouts')
        .select('selected_platform')
        .eq('organization_id', organizationId)
        .eq('mode', mode)
        .eq('request_id', checkoutRequest)
        .maybeSingle();
      const reservedPlatformRaw = asString(reservedRow?.selected_platform)?.toLowerCase();
      if (reservedPlatformRaw && PLATFORM_CHANNELS.includes(reservedPlatformRaw as PlatformChannel)) {
        checkoutReservedPlatform = reservedPlatformRaw as PlatformChannel;
      }
      const { error } = await supabaseAdmin.from('creem_workspace_checkouts').delete()
        .eq('organization_id', organizationId).eq('mode', mode).eq('request_id', checkoutRequest);
      if (error) throw error;
    }

    if (organizationId && subscriptionApplyResult !== 'stale') {
      const eventStatus = mapCreemStatus(eventType, asString(object.status)).status;
      if (eventStatus === 'past_due') {
        const graceEnd = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString();
        const graceRes = await supabaseAdmin
          .from('subscriptions')
          .update({ grace_period_ends_at: graceEnd })
          .eq('organization_id', organizationId)
          .eq('billing_provider', 'creem')
          .eq('provider_subscription_id', providerSubscriptionId)
          .is('grace_period_ends_at', null);
        if (graceRes?.error) throw graceRes.error;
      } else if (eventStatus === 'expired' || eventStatus === 'cancelled') {
        if (eventStatus === 'expired') {
          const nowIso = new Date().toISOString();
          const recoveryIso = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
          const expRes = await supabaseAdmin
            .from('subscriptions')
            .update({ read_only_since: nowIso, data_recovery_until: recoveryIso })
            .eq('organization_id', organizationId)
            .eq('billing_provider', 'creem')
            .eq('provider_subscription_id', providerSubscriptionId);
          if (expRes?.error) throw expRes.error;
        }
        const addonCancelRes = await supabaseAdmin
          .from('subscription_addons')
          .update({
            status: eventStatus === 'cancelled' ? 'cancelled' : 'expired',
            updated_at: new Date().toISOString(),
          })
          .eq('organization_id', organizationId)
          .eq('kind', 'recurring_capacity')
          .eq('status', 'active');
        if (addonCancelRes?.error) throw addonCancelRes.error;
      } else if (eventStatus === 'active') {
        const actRes = await supabaseAdmin
          .from('subscriptions')
          .update({ grace_period_ends_at: null, read_only_since: null })
          .eq('organization_id', organizationId)
          .eq('billing_provider', 'creem')
          .eq('provider_subscription_id', providerSubscriptionId);
        if (actRes?.error) throw actRes.error;
      }

      const metaRec = asRecord(object.metadata);
      const selectedPlatformMetaRaw = asString(metaRec?.selected_platform)?.toLowerCase();
      const verifiedSelectedPlatform =
        selectedPlatformMetaRaw && PLATFORM_CHANNELS.includes(selectedPlatformMetaRaw as PlatformChannel)
          ? (selectedPlatformMetaRaw as PlatformChannel)
          : checkoutReservedPlatform;

      if (planDetails?.planId === 'single_platform' && verifiedSelectedPlatform) {
        const platRes = await supabaseAdmin
          .from('subscriptions')
          .update({ selected_platform: verifiedSelectedPlatform })
          .eq('organization_id', organizationId)
          .eq('billing_provider', 'creem')
          .eq('provider_subscription_id', providerSubscriptionId);
        if (platRes?.error) throw platRes.error;
      } else if (planDetails?.planId && planDetails.planId !== 'single_platform') {
        const clearPlatRes = await supabaseAdmin
          .from('subscriptions')
          .update({ selected_platform: null })
          .eq('organization_id', organizationId)
          .eq('billing_provider', 'creem')
          .eq('provider_subscription_id', providerSubscriptionId);
        if (clearPlatRes?.error) throw clearPlatRes.error;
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
