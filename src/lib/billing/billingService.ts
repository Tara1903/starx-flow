import { supabaseAdmin } from '@/lib/supabaseAdmin';
import {
  isPaidPlan,
  isSinglePlatformChannelAvailable,
  normalizeBillingCycle,
  normalizePlanId,
  PLATFORM_CHANNEL_LABELS,
  PLATFORM_CHANNELS,
  type BillingCycle,
  type PaidPlanTier,
  type PlatformChannel,
} from '@/lib/plans';
import {
  CreemApiError,
  resolveCreemConfig,
  creemBillingAdapter,
  cancelCreemSubscription,
  getCreemCheckout,
  getCreemSubscription,
  ensureCreemProduct,
  isCreemHostedUrl,
  pauseCreemSubscription,
  resumeCreemSubscription,
  upgradeCreemSubscription,
  type CreemSubscriptionObject,
  listCreemTransactions,
} from './creemClient';
import type {
  BillingInvoiceRecord,
  BillingWorkspaceActor,
  CheckoutSessionResult,
  PortalSessionResult,
  SubscriptionActionInput,
  SubscriptionActionResult,
  SubscriptionStatus,
} from './types';

export class BillingAccessError extends Error {
  readonly status: number;

  constructor(message: string, status = 403) {
    super(message);
    this.name = 'BillingAccessError';
    this.status = status;
  }
}

export async function verifyBillingWorkspaceAdmin(
  userId: string,
  organizationId: string,
): Promise<{ organizationId: string; role: string }> {
  const { data: membership, error } = await supabaseAdmin
    .from('organization_members')
    .select('organization_id, role')
    .eq('organization_id', organizationId)
    .eq('user_id', userId)
    .maybeSingle();

  if (error || !membership) {
    throw new BillingAccessError('You do not belong to this workspace.', 403);
  }

  const role = String(membership.role || '').toLowerCase();
  if (role !== 'owner' && role !== 'admin') {
    throw new BillingAccessError('Only workspace owners or admins can manage billing.', 403);
  }

  return { organizationId, role };
}

const MANAGED_SUBSCRIPTION_STATES = ['active', 'trialing', 'past_due', 'paused', 'unpaid', 'incomplete'];

export async function startWorkspaceCheckout(params: {
  actor: BillingWorkspaceActor;
  planId: string;
  billingCycle?: string | null;
  selectedPlatform?: PlatformChannel;
  successUrl?: string;
  originUrl?: string;
  discountCode?: string;
}): Promise<CheckoutSessionResult> {
  await verifyBillingWorkspaceAdmin(params.actor.userId, params.actor.organizationId);

  const normalizedPlan = normalizePlanId(params.planId);
  if (!isPaidPlan(normalizedPlan)) {
    throw new BillingAccessError(`Invalid paid subscription plan requested: ${params.planId}`, 400);
  }
  if (normalizedPlan === 'single_platform') {
    const ch = params.selectedPlatform;
    if (!ch || !PLATFORM_CHANNELS.includes(ch)) {
      throw new BillingAccessError('Select one communication platform for the Single Platform plan.', 400);
    }
    if (!isSinglePlatformChannelAvailable(ch)) {
      throw new BillingAccessError(
        `${PLATFORM_CHANNEL_LABELS[ch]} is awaiting Meta provider approval and is unavailable for Single Platform checkout.`,
        409,
      );
    }
  }

  const billingCycle = normalizeBillingCycle(params.billingCycle);
  if (!params.actor.email) {
    throw new BillingAccessError('A verified account email address is required for checkout.', 400);
  }

  const { mode } = resolveCreemConfig();
  const planId = normalizedPlan as PaidPlanTier;
  const resolvedPlatform = planId === 'single_platform' ? (params.selectedPlatform ?? null) : null;
  const product = await ensureCreemProduct(planId, billingCycle);
  const { organizationId, userId } = params.actor;
  const discountCode = params.discountCode?.trim() || null;

  for (let attempt = 0; attempt < 2; attempt++) {
    const { data: pending, error } = await supabaseAdmin.rpc('reserve_creem_workspace_checkout', {
      p_organization_id: organizationId,
      p_user_id: userId,
      p_mode: mode,
      p_product_id: product.id,
      p_discount_code: discountCode,
      p_selected_platform: resolvedPlatform,
    });
    if (error) throw error;
    if (!pending?.request_id) {
      throw new BillingAccessError('Manage or recover the existing workspace subscription before starting checkout.', 409);
    }
    const reservation = supabaseAdmin.from('creem_workspace_checkouts');
    const matchesPendingPlatform = (pending.selected_platform ?? null) === resolvedPlatform;
    if (pending.checkout_id) {
      const checkout = await getCreemCheckout(pending.checkout_id);
      if (checkout.id !== pending.checkout_id || checkout.request_id !== pending.request_id) {
        throw new BillingAccessError('Creem returned an unexpected checkout session.', 502);
      }
      if (['expired', 'canceled', 'cancelled', 'failed'].includes(checkout.status)) {
        const removed = await reservation.delete().eq('organization_id', organizationId).eq('mode', mode)
          .eq('request_id', pending.request_id);
        if (removed.error) throw removed.error;
        continue;
      }
      if (checkout.status === 'pending' && pending.user_id === userId &&
          pending.product_id === product.id && pending.discount_code === discountCode &&
          matchesPendingPlatform && isCreemHostedUrl(checkout.checkout_url)) {
        return { checkoutId: checkout.id, url: checkout.checkout_url, productId: product.id, planId, billingCycle, mode };
      }
    } else if (pending.user_id === userId && pending.product_id === product.id &&
               pending.discount_code === discountCode && matchesPendingPlatform) {
      let checkout: CheckoutSessionResult;
      try {
        checkout = await creemBillingAdapter.createCheckout({
          planId, billingCycle, selectedPlatform: params.selectedPlatform, actor: params.actor, successUrl: params.successUrl,
          originUrl: params.originUrl, discountCode: discountCode || undefined, requestId: pending.request_id,
        });
      } catch (err) {
        if (err instanceof CreemApiError && [400, 401, 403, 404, 422].includes(err.status)) {
          await reservation.delete().eq('organization_id', organizationId).eq('mode', mode)
            .eq('request_id', pending.request_id).is('checkout_id', null);
        }
        throw err;
      }
      const saved = await reservation.update({ checkout_id: checkout.checkoutId })
        .eq('organization_id', organizationId).eq('mode', mode).eq('request_id', pending.request_id);
      if (saved.error) throw saved.error;
      return checkout;
    }
    throw new BillingAccessError('This workspace already has a checkout in progress.', 409);
  }
  throw new BillingAccessError('The previous checkout ended. Start a new checkout.', 409);
}

export async function openWorkspaceBillingPortal(actor: BillingWorkspaceActor): Promise<PortalSessionResult> {
  await verifyBillingWorkspaceAdmin(actor.userId, actor.organizationId);

  const { data: sub, error } = await supabaseAdmin
    .from('subscriptions')
    .select('id, billing_provider, provider_customer_id')
    .eq('organization_id', actor.organizationId)
    .eq('user_id', actor.userId)
    .eq('billing_provider', 'creem')
    .not('provider_customer_id', 'is', null)
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error || !sub?.provider_customer_id) {
    const { data: legacySub } = await supabaseAdmin
      .from('subscriptions')
      .select('id, billing_provider, status')
      .eq('organization_id', actor.organizationId)
      .in('billing_provider', ['legacy_manual', 'polar'])
      .in('status', ['active', 'trialing'])
      .limit(1)
      .maybeSingle();

    if (legacySub) {
      throw new BillingAccessError(
        'This workspace is currently on an active legacy plan without an external billing portal profile. Select a paid plan upgrade to enroll in Creem billing.',
        409,
      );
    }

    throw new BillingAccessError(
      'No Creem billing profile is linked to this workspace yet. Subscribe to a plan first to access invoices and the billing portal.',
      404,
    );
  }

  return creemBillingAdapter.createCustomerPortal(sub.provider_customer_id);
}

export async function mutateWorkspaceSubscription(
  input: SubscriptionActionInput,
): Promise<SubscriptionActionResult> {
  await verifyBillingWorkspaceAdmin(input.actor.userId, input.actor.organizationId);

  const { data: sub, error } = await supabaseAdmin
    .from('subscriptions')
    .select('user_id, provider_subscription_id, provider_customer_id, provider_product_id, plan_id, billing_cycle, selected_platform')
    .eq('organization_id', input.actor.organizationId)
    .eq('billing_provider', 'creem')
    .not('provider_subscription_id', 'is', null)
    .in('status', MANAGED_SUBSCRIPTION_STATES)
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  if (!sub?.provider_subscription_id) {
    throw new BillingAccessError('No manageable Creem subscription was found for this workspace.', 404);
  }

  const subId = sub.provider_subscription_id as string;
  const currentPlan = normalizePlanId(sub.plan_id);
  const currentCycle = normalizeBillingCycle(sub.billing_cycle);
  const isPlanChange = input.action === 'upgrade' || input.action === 'downgrade';
  const plan = isPlanChange ? input.targetPlanId : currentPlan;
  const cycle = isPlanChange ? input.billingCycle || currentCycle : currentCycle;
  if (!plan || plan === 'free' || plan === 'trial') {
    throw new BillingAccessError('A paid subscription plan is required.', 400);
  }
  const existingSelectedPlatform = PLATFORM_CHANNELS.includes(sub.selected_platform as PlatformChannel)
    ? (sub.selected_platform as PlatformChannel)
    : null;
  let resolvedPlatform: PlatformChannel | null = null;
  if (plan === 'single_platform') {
    resolvedPlatform = input.selectedPlatform ?? existingSelectedPlatform;
    if (!resolvedPlatform || !PLATFORM_CHANNELS.includes(resolvedPlatform)) {
      throw new BillingAccessError('Select an eligible communication platform for Single Platform.', 400);
    }
    if (
      (isPlanChange || input.selectedPlatform) &&
      !isSinglePlatformChannelAvailable(resolvedPlatform)
    ) {
      throw new BillingAccessError(
        `${PLATFORM_CHANNEL_LABELS[resolvedPlatform]} is awaiting Meta provider approval and cannot be selected for Single Platform yet.`,
        409,
      );
    }
  }

  const before = await getCreemSubscription(subId);
  if (before.id !== subId) throw new BillingAccessError('Creem returned an unexpected subscription.', 502);
  if (isPlanChange && !['active', 'trialing'].includes(before.status)) {
    throw new BillingAccessError('Restore the current subscription before changing plans.', 409);
  }

  let result: CreemSubscriptionObject;
  switch (input.action) {
    case 'upgrade':
    case 'downgrade':
      result = plan === currentPlan && cycle === currentCycle
        ? before
        : await upgradeCreemSubscription(subId, plan, cycle);
      break;
    case 'cancel':
      result = await cancelCreemSubscription(subId, input.cancelMode || 'scheduled');
      break;
    case 'pause':
      result = await pauseCreemSubscription(subId);
      break;
    case 'resume':
      result = before.status === 'active' ? before : await resumeCreemSubscription(subId);
      break;
  }

  if (result.id !== subId) throw new BillingAccessError('Creem returned an unexpected subscription.', 502);
  const scheduled = result.status === 'scheduled_cancel';
  const status = (scheduled ? 'active' : result.status === 'canceled' ? 'cancelled' : result.status) as SubscriptionStatus;
  if (!['active', 'trialing', 'cancelled', 'expired', 'paused', 'unpaid', 'past_due', 'incomplete'].includes(status)) {
    throw new BillingAccessError('Creem returned an unsupported subscription state.', 502);
  }
  const periodEnd = result.current_period_end_date || null;
  const cancelAt = scheduled ? periodEnd : result.canceled_at || null;
  const productId = typeof result.product === 'string' ? result.product : result.product?.id;

  // Use the provider timestamp so an older API response cannot overwrite a newer webhook.
  if (result.updated_at && Number.isFinite(Date.parse(result.updated_at)) && (!isPlanChange || productId)) {
    const { data, error: syncError } = await supabaseAdmin.rpc('apply_verified_billing_subscription', {
      p_provider: 'creem',
      p_provider_subscription_id: subId,
      p_organization_id: input.actor.organizationId,
      p_user_id: sub.user_id,
      p_provider_customer_id: sub.provider_customer_id,
      p_provider_product_id: productId || sub.provider_product_id,
      p_plan_id: plan,
      p_billing_cycle: cycle,
      p_status: status,
      p_amount_minor: typeof result.product === 'object' ? result.product?.price ?? null : null,
      p_period_start: result.current_period_start_date || null,
      p_period_end: periodEnd,
      p_cancel_at: cancelAt,
      p_cancel_at_period_end: scheduled,
      p_event_at: result.updated_at,
    });
    if (syncError || !['applied', 'stale'].includes(data)) {
      console.error('[BillingService] Creem state synchronization will retry via webhook', syncError?.code || data);
    }
  }

  if (isPlanChange && plan === 'single_platform' && resolvedPlatform !== existingSelectedPlatform) {
    await supabaseAdmin
      .from('subscriptions')
      .update({ selected_platform: resolvedPlatform })
      .eq('billing_provider', 'creem')
      .eq('provider_subscription_id', subId);
  } else if (isPlanChange && plan !== 'single_platform' && existingSelectedPlatform !== null) {
    await supabaseAdmin
      .from('subscriptions')
      .update({ selected_platform: null })
      .eq('billing_provider', 'creem')
      .eq('provider_subscription_id', subId);
  }

  return {
    action: input.action,
    status,
    planId: status === 'active' || status === 'trialing' ? plan : 'free',
    billingCycle: cycle,
    selectedPlatform: status === 'active' || status === 'trialing' ? resolvedPlatform : null,
    providerSubscriptionId: subId,
    cancelAt,
  };
}

export async function listWorkspaceInvoices(
  actor: BillingWorkspaceActor,
): Promise<BillingInvoiceRecord[]> {
  const { data: membership } = await supabaseAdmin
    .from('organization_members')
    .select('organization_id')
    .eq('organization_id', actor.organizationId)
    .eq('user_id', actor.userId)
    .maybeSingle();

  if (!membership) {
    throw new BillingAccessError('You do not belong to this workspace.', 403);
  }

  const { data: localInvoices, error: invoiceError } = await supabaseAdmin
    .from('invoices')
    .select('id, user_id, organization_id, subscription_id, billing_provider, provider_invoice_id, provider_order_id, polar_invoice_id, polar_order_id, amount, currency, status, paid_at, receipt_url, created_at')
    .eq('organization_id', actor.organizationId)
    .order('created_at', { ascending: false })
    .limit(50);

  if (invoiceError) throw invoiceError;

  const mapped: BillingInvoiceRecord[] = (localInvoices || []).map((row) => ({
    id: String(row.id),
    userId: (row.user_id as string | null) ?? null,
    organizationId: (row.organization_id as string | null) ?? null,
    subscriptionId: (row.subscription_id as string | null) ?? null,
    providerInvoiceId: (row.provider_invoice_id as string | null) ?? (row.polar_invoice_id as string | null) ?? null,
    providerOrderId: (row.provider_order_id as string | null) ?? (row.polar_order_id as string | null) ?? null,
    amount: Number(row.amount || 0),
    currency: String(row.currency || 'USD').toUpperCase(),
    status: String(row.status || 'open'),
    paidAt: (row.paid_at as string | null) ?? null,
    receiptUrl: (row.receipt_url as string | null) ?? null,
    billingProvider: ((row.billing_provider as string | null) || 'creem') as BillingInvoiceRecord['billingProvider'],
    createdAt: String(row.created_at),
  }));

  if (mapped.length === 0) {
    const { data: creemSub } = await supabaseAdmin
      .from('subscriptions')
      .select('provider_customer_id, provider_subscription_id')
      .eq('organization_id', actor.organizationId)
      .eq('billing_provider', 'creem')
      .not('provider_customer_id', 'is', null)
      .limit(1)
      .maybeSingle();

    if (creemSub?.provider_customer_id) {
      try {
        const txs = await listCreemTransactions({
          customerId: creemSub.provider_customer_id as string,
          pageSize: 20,
        });
        return txs.filter((tx) =>
          creemSub.provider_subscription_id &&
          (typeof tx.subscription === 'string' ? tx.subscription : tx.subscription?.id) === creemSub.provider_subscription_id,
        ).map((tx) => ({
          id: tx.id,
          organizationId: actor.organizationId,
          providerInvoiceId: tx.id,
          providerOrderId: typeof tx.order === 'string' ? tx.order : tx.order?.id ?? tx.id,
          amount: Number(tx.amount_paid ?? tx.amount ?? 0) / 100,
          currency: String(tx.currency || 'USD').toUpperCase(),
          status: String(tx.status || 'paid'),
          paidAt: tx.created_at ? new Date(tx.created_at).toISOString() : null,
          receiptUrl: null,
          billingProvider: 'creem',
          createdAt: tx.created_at ? new Date(tx.created_at).toISOString() : new Date().toISOString(),
        }));
      } catch (err) {
        if (!(err instanceof CreemApiError && err.status === 503)) {
          console.warn('[BillingService] Transaction fallback skipped:', err instanceof Error ? err.message : err);
        }
      }
    }
  }

  return mapped;
}
