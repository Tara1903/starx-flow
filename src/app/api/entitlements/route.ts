import { NextResponse } from 'next/server';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import {
  ADDON_PRODUCTS,
  ADDON_PRODUCTS_BY_ID,
  CANONICAL_PLANS,
  normalizeBillingCycle,
  PLAN_CATALOG_VERSION,
  PLATFORM_CHANNELS,
} from '@/lib/plans';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { loadOrganizationEntitlements, resolveBillingOrganizationId } from '@/lib/entitlements/enforceEntitlement';

export async function GET(request: Request) {
  const auth = await authenticateStaffRequest(request);
  if (!auth.authenticated) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { organizationId } = auth.session;
  const monthStart = new Date();
  monthStart.setUTCDate(1);
  monthStart.setUTCHours(0, 0, 0, 0);
  const monthStartIso = monthStart.toISOString();
  const monthEndIso = new Date(Date.UTC(monthStart.getUTCFullYear(), monthStart.getUTCMonth() + 1, 1)).toISOString();
  let billingOrgId: string;
  let entitlements;
  try {
    ({ billingOrgId } = await resolveBillingOrganizationId(organizationId, { requireConfirmedRead: true }));
    entitlements = await loadOrganizationEntitlements(organizationId, { requireConfirmedRead: true });
  } catch {
    return NextResponse.json({ error: 'Workspace entitlement could not be verified.' }, { status: 503 });
  }

  const [
    { data: sub },
    { data: addons },
    { data: reservations },
    { data: ledger },
    usageResult,
    billedUsage,
    reservationTotals,
    leadsRes,
    tasksRes,
    workflowsRes,
    membersRes,
    accountsRes,
    apptsRes,
    ordersRes,
  ] = await Promise.all([
    supabaseAdmin
      .from('subscriptions')
      .select('*')
      .eq('organization_id', billingOrgId)
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabaseAdmin
      .from('subscription_addons')
      .select('*')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false }),
    supabaseAdmin
      .from('ai_credit_reservations')
      .select('*')
      .eq('meter_resource', 'ai_credits')
      .or(`origin_workspace_id.eq.${organizationId},and(origin_workspace_id.is.null,organization_id.eq.${organizationId})`)
      .order('created_at', { ascending: false })
      .limit(25),
    supabaseAdmin
      .from('usage_ledger')
      .select('*')
      .or(`workspace_id.eq.${organizationId},and(workspace_id.is.null,organization_id.eq.${organizationId})`)
      .order('created_at', { ascending: false })
      .limit(25),
    supabaseAdmin
      .rpc('get_usage_period_totals', { p_user_id: null, p_organization_id: organizationId, p_start: monthStartIso, p_end: monthEndIso }),
    supabaseAdmin.rpc('get_billed_ai_period_totals', { p_billing_id: billingOrgId, p_start: monthStartIso, p_end: monthEndIso }),
    supabaseAdmin.rpc('get_billed_ai_reservation_totals', { p_billing_id: billingOrgId, p_start: monthStartIso, p_end: monthEndIso }),
    supabaseAdmin.from('leads').select('id', { count: 'exact', head: true }).eq('organization_id', organizationId),
    supabaseAdmin.from('tasks').select('id', { count: 'exact', head: true }).eq('organization_id', organizationId),
    supabaseAdmin.from('workflows').select('id', { count: 'exact', head: true }).eq('organization_id', organizationId),
    supabaseAdmin.from('organization_members').select('user_id', { count: 'exact', head: true }).eq('organization_id', organizationId),
    supabaseAdmin.from('connected_accounts').select('id, provider, status').eq('organization_id', organizationId),
    supabaseAdmin.from('appointments').select('id', { count: 'exact', head: true }).eq('organization_id', organizationId).gte('created_at', monthStartIso),
    supabaseAdmin.from('orders').select('id', { count: 'exact', head: true }).eq('organization_id', organizationId).gte('created_at', monthStartIso),
  ]);

  if (usageResult.error || !Array.isArray(usageResult.data) || billedUsage.error || !Array.isArray(billedUsage.data) || reservationTotals.error || !reservationTotals.data?.[0]) {
    return NextResponse.json({ error: 'Workspace AI usage could not be verified.' }, { status: 503 });
  }

  const plan = CANONICAL_PLANS[entitlements.planId];
  const billingCycle = normalizeBillingCycle(sub?.billing_cycle);
  const basePriceUsd = entitlements.planId === 'trial'
    ? 0
    : billingCycle === 'annual'
      ? plan.annualPrice
      : plan.price;

  const recurringAddonsMonthlyCents = (addons || [])
    .filter((a: any) => a.status === 'active' && a.kind === 'recurring_capacity')
    .reduce((sum: number, a: any) => sum + Number(a.unit_price_cents || 0), 0);

  const monthlyTotals: Record<string, number> = {};
  for (const row of usageResult.data) {
    const k = String(row.metric_type || '');
    monthlyTotals[k] = (monthlyTotals[k] || 0) + Number(row.total || 0);
  }

  const reservedCredits = Number(reservationTotals.data[0].reserved_total);
  const reservedIncluded = Number(reservationTotals.data[0].reserved_included);
  const legacyUnmetered = Number(reservationTotals.data[0].legacy_unmetered);

  const usedAiCredits = Number(billedUsage.data.find((row: { metric_type: string; total: number }) => row.metric_type === 'ai_requests')?.total ?? 0);
  const includedCredits = entitlements.limits.ai_credits_per_month;
  const purchasedCreditsRemaining = entitlements.consumptionPacks.ai_credits || 0;

  return NextResponse.json({
    success: true,
    catalogVersion: PLAN_CATALOG_VERSION,
    entitlements,
    subscriptionDetails: {
      planId: entitlements.planId,
      planName: plan.name,
      status: sub?.status ?? 'trialing',
      lifecycleState: entitlements.lifecycleState,
      billingCycle,
      basePriceUsd,
      recurringAddonsMonthlyUsd: recurringAddonsMonthlyCents / 100,
      selectedPlatform: entitlements.selectedPlatform,
      currentPeriodStart: sub?.current_period_start ?? null,
      currentPeriodEnd: sub?.current_period_end ?? null,
      nextResetAt: entitlements.planId === 'trial'
        ? null
        : new Date(Date.UTC(monthStart.getUTCFullYear(), monthStart.getUTCMonth() + 1, 1)).toISOString(),
      trialStartedAt: sub?.trial_started_at ?? sub?.created_at ?? null,
      trialEndsAt: sub?.trial_ends_at ?? null,
      cancelAtPeriodEnd: Boolean(sub?.cancel_at_period_end),
      gracePeriodEndsAt: sub?.grace_period_ends_at ?? null,
      readOnlySince: sub?.read_only_since ?? null,
      dataRecoveryUntil: sub?.data_recovery_until ?? null,
    },
    creditWallet: {
      includedTotal: includedCredits,
      includedUsed: Math.min(includedCredits, Math.max(0, usedAiCredits - reservedIncluded)),
      includedRemaining: Math.max(0, includedCredits - usedAiCredits),
      purchasedRemaining: purchasedCreditsRemaining,
      reservedCredits,
      availableTotal: Math.max(0, Math.max(0, includedCredits - usedAiCredits) + purchasedCreditsRemaining - legacyUnmetered),
      recentTransactions: (reservations || []).map((r: any) => ({
        id: r.id,
        modelId: r.model_id,
        reservedCredits: r.reserved_credits,
        settledCredits: r.settled_credits,
        status: r.status,
        executionOutcome: r.execution_outcome ?? null,
        createdAt: r.created_at,
        settledAt: r.settled_at,
      })),
      ledgerEntries: ledger || [],
    },
    purchasedAddons: (addons || []).map((a: any) => ({
      id: a.id,
      addonId: a.addon_id,
      name: ADDON_PRODUCTS_BY_ID[a.addon_id]?.name || a.addon_id,
      kind: a.kind,
      resource: a.resource,
      initialQuantity: a.initial_quantity,
      remainingQuantity: a.remaining_quantity,
      consumedQuantity: Math.max(0, Number(a.initial_quantity || 0) - Number(a.remaining_quantity || 0)),
      unitPriceUsd: Number(a.unit_price_cents || 0) / 100,
      billingInterval: a.billing_interval,
      status: a.status,
      purchasedAt: a.created_at,
      expiresAt: a.expires_at,
    })),
    liveUsage: {
      crm_contacts: leadsRes.count ?? 0,
      active_internal_tasks: tasksRes.count ?? 0,
      active_workflows: workflowsRes.count ?? 0,
      team_members: membersRes.count ?? 0,
      connected_accounts: (accountsRes.data || []).filter((a: any) => a.status === 'connected').length,
      appointments_per_month: apptsRes.count ?? 0,
      orders_per_month: ordersRes.count ?? 0,
      ai_credits_per_month: usedAiCredits,
      automation_executions_per_month: monthlyTotals.workflow_executions || 0,
      automated_outbound_messages_per_month:
        (monthlyTotals.whatsapp_messages || 0) +
        (monthlyTotals.instagram_messages || 0) +
        (monthlyTotals.messenger_messages || 0) +
        (monthlyTotals.web_chat_messages || 0),
      platform_funded_emails_per_month: monthlyTotals.email_messages || 0,
      kb_storage_mb: monthlyTotals.knowledge_ingestion_mb || 0,
    },
    availablePlans: Object.values(CANONICAL_PLANS),
    availableAddons: ADDON_PRODUCTS,
    supportedPlatforms: PLATFORM_CHANNELS,
  });
}
