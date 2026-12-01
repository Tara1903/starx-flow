import { supabaseAdmin } from '@/lib/supabaseAdmin';
import {
  normalizeBillingCycle,
  normalizePlanId,
  isPaidPlan,
  type BillingCycle,
  type PaidPlanTier,
} from '@/lib/plans';
import {
  CreemApiError,
  creemBillingAdapter,
  getCreemSubscription,
  listCreemTransactions,
} from './creemClient';
import type {
  BillingInvoiceRecord,
  BillingWorkspaceActor,
  CheckoutSessionResult,
  PortalSessionResult,
  SubscriptionActionInput,
  SubscriptionActionResult,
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

export async function startWorkspaceCheckout(params: {
  actor: BillingWorkspaceActor;
  planId: string;
  billingCycle?: string | null;
  successUrl?: string;
  originUrl?: string;
  discountCode?: string;
}): Promise<CheckoutSessionResult> {
  await verifyBillingWorkspaceAdmin(params.actor.userId, params.actor.organizationId);

  const normalizedPlan = normalizePlanId(params.planId);
  if (!isPaidPlan(normalizedPlan)) {
    throw new BillingAccessError(`Invalid paid subscription plan requested: ${params.planId}`, 400);
  }

  const billingCycle = normalizeBillingCycle(params.billingCycle);
  if (!params.actor.email) {
    throw new BillingAccessError('A verified account email address is required for checkout.', 400);
  }

  return creemBillingAdapter.createCheckout({
    planId: normalizedPlan as PaidPlanTier,
    billingCycle,
    actor: params.actor,
    successUrl: params.successUrl,
    originUrl: params.originUrl,
    discountCode: params.discountCode,
  });
}

export async function openWorkspaceBillingPortal(actor: BillingWorkspaceActor): Promise<PortalSessionResult> {
  await verifyBillingWorkspaceAdmin(actor.userId, actor.organizationId);

  const { data: sub, error } = await supabaseAdmin
    .from('subscriptions')
    .select('id, billing_provider, provider_customer_id')
    .eq('organization_id', actor.organizationId)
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
    .select('id, user_id, billing_provider, provider_subscription_id, provider_customer_id, plan_id, billing_cycle, status, amount, current_period_start, current_period_end, provider_event_at')
    .eq('organization_id', input.actor.organizationId)
    .eq('billing_provider', 'creem')
    .not('provider_subscription_id', 'is', null)
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error || !sub?.provider_subscription_id) {
    throw new BillingAccessError(
      'No active Creem subscription was found for this workspace.',
      404,
    );
  }

  const subId = sub.provider_subscription_id as string;
  const currentCycle: BillingCycle = normalizeBillingCycle(sub.billing_cycle as string | null);
  const currentPlan = normalizePlanId(sub.plan_id as string | null);

  async function syncMutatedSubscriptionState(params: {
    productId: string | null;
    planId: string;
    billingCycle: BillingCycle;
    status: string;
    periodStart: string | null;
    periodEnd: string | null;
    cancelAt: string | null;
    cancelAtPeriodEnd: boolean;
  }): Promise<void> {
    for (let attempt = 0; attempt < 2; attempt++) {
      const { data: latestRow } = await supabaseAdmin
        .from('subscriptions')
        .select('provider_event_at')
        .eq('id', sub!.id)
        .maybeSingle();

      const prevMs = latestRow?.provider_event_at ? Date.parse(String(latestRow.provider_event_at)) : 0;
      const nowIso = new Date(Math.max(Date.now(), Number.isFinite(prevMs) ? prevMs + 1 : 0)).toISOString();

      const { data: rpcResult, error: rpcError } = await supabaseAdmin.rpc('apply_verified_billing_subscription', {
        p_provider: 'creem',
        p_provider_subscription_id: subId,
        p_organization_id: input.actor.organizationId,
        p_user_id: sub!.user_id,
        p_provider_customer_id: sub!.provider_customer_id,
        p_provider_product_id: params.productId,
        p_plan_id: params.planId,
        p_billing_cycle: params.billingCycle,
        p_status: params.status,
        p_amount_minor: null,
        p_period_start: params.periodStart || nowIso,
        p_period_end: params.periodEnd || nowIso,
        p_cancel_at: params.cancelAt,
        p_cancel_at_period_end: params.cancelAtPeriodEnd,
        p_event_at: nowIso,
      });

      if (rpcError) {
        throw rpcError;
      }
      if (rpcResult === 'applied') {
        return;
      }
      if (rpcResult !== 'stale') {
        throw new BillingAccessError(`Failed to synchronize workspace subscription state (${String(rpcResult)}).`, 409);
      }
    }

    throw new BillingAccessError('Concurrent billing event delayed subscription state sync; please retry.', 409);
  }

  if (input.action === 'upgrade') {
    const targetPlan = input.targetPlanId;
    if (!targetPlan || !isPaidPlan(targetPlan)) {
      throw new BillingAccessError('A valid target plan (starter, growth, or pro) is required for upgrade.', 400);
    }
    const targetCycle = input.billingCycle ? normalizeBillingCycle(input.billingCycle) : currentCycle;
    const upgraded = await creemBillingAdapter.upgradeSubscription(subId, targetPlan, targetCycle);
    const liveSub = await getCreemSubscription(subId).catch(() => null);

    const periodStart = liveSub?.current_period_start_date || (sub.current_period_start as string) || null;
    const periodEnd = upgraded.currentPeriodEnd || liveSub?.current_period_end_date || (sub.current_period_end as string) || null;
    const nextStatus = upgraded.status === 'trialing' ? 'trialing' : 'active';

    await syncMutatedSubscriptionState({
      productId: upgraded.productId ?? null,
      planId: targetPlan,
      billingCycle: targetCycle,
      status: nextStatus,
      periodStart,
      periodEnd,
      cancelAt: null,
      cancelAtPeriodEnd: false,
    });

    return {
      action: 'upgrade',
      status: nextStatus,
      planId: targetPlan,
      billingCycle: targetCycle,
      providerSubscriptionId: subId,
      cancelAt: null,
    };
  }

  if (input.action === 'cancel') {
    const mode = input.cancelMode || 'scheduled';
    const cancelled = await creemBillingAdapter.cancelSubscription(subId, mode);
    const nextStatus = mode === 'immediate' || cancelled.status === 'canceled' ? 'cancelled' : 'active';
    const cancelAt = cancelled.cancelAt || cancelled.currentPeriodEnd || new Date().toISOString();

    await syncMutatedSubscriptionState({
      productId: null,
      planId: currentPlan,
      billingCycle: currentCycle,
      status: nextStatus,
      periodStart: (sub.current_period_start as string | null) ?? null,
      periodEnd: cancelled.currentPeriodEnd || (sub.current_period_end as string | null) || null,
      cancelAt,
      cancelAtPeriodEnd: mode === 'scheduled',
    });

    return {
      action: 'cancel',
      status: nextStatus,
      planId: nextStatus === 'cancelled' ? 'free' : currentPlan,
      billingCycle: currentCycle,
      providerSubscriptionId: subId,
      cancelAt,
    };
  }

  if (input.action === 'pause') {
    await creemBillingAdapter.pauseSubscription(subId);
    await syncMutatedSubscriptionState({
      productId: null,
      planId: currentPlan,
      billingCycle: currentCycle,
      status: 'paused',
      periodStart: (sub.current_period_start as string | null) ?? null,
      periodEnd: (sub.current_period_end as string | null) ?? null,
      cancelAt: null,
      cancelAtPeriodEnd: false,
    });

    return {
      action: 'pause',
      status: 'paused',
      planId: 'free',
      billingCycle: currentCycle,
      providerSubscriptionId: subId,
    };
  }

  const resumed = await creemBillingAdapter.resumeSubscription(subId);
  await syncMutatedSubscriptionState({
    productId: null,
    planId: currentPlan,
    billingCycle: currentCycle,
    status: 'active',
    periodStart: (sub.current_period_start as string | null) ?? null,
    periodEnd: resumed.currentPeriodEnd || (sub.current_period_end as string | null) || null,
    cancelAt: null,
    cancelAtPeriodEnd: false,
  });

  return {
    action: 'resume',
    status: 'active',
    planId: currentPlan,
    billingCycle: currentCycle,
    providerSubscriptionId: subId,
    cancelAt: null,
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

  const { data: localInvoices } = await supabaseAdmin
    .from('invoices')
    .select('id, user_id, organization_id, subscription_id, billing_provider, provider_invoice_id, provider_order_id, polar_invoice_id, polar_order_id, amount, currency, status, paid_at, receipt_url, created_at')
    .eq('organization_id', actor.organizationId)
    .order('created_at', { ascending: false })
    .limit(50);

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
      .select('provider_customer_id')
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
        return txs.map((tx) => ({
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
