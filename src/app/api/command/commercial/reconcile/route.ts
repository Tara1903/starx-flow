import { NextRequest } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { commandError, commandOk, verifyCommandPermission } from '@/lib/command/auth';
import { recordCommandAudit } from '@/lib/command/audit';

export async function GET(req: NextRequest) {
  const auth = await verifyCommandPermission(req, 'commercial.read', { auditDenied: false });
  if (!auth.ok) return auth.res;
  const { actor } = auth;

  const { data, error } = await supabaseAdmin
    .from('commercial_reconciliation_runs')
    .select('id, status, checked_subscriptions, checked_invoices, mismatches_count, summary_json, started_at, completed_at, triggered_by')
    .order('started_at', { ascending: false })
    .limit(20);

  if (error) {
    return commandOk({ runs: [], unavailable: true }, { correlationId: actor.correlationId, freshness: 'unavailable' });
  }
  return commandOk({ runs: data || [], unavailable: false }, { correlationId: actor.correlationId, freshness: 'realtime' });
}

export async function POST(req: NextRequest) {
  const auth = await verifyCommandPermission(req, 'billing.execute');
  if (!auth.ok) return auth.res;
  const { actor } = auth;

  // Strictly read-only drift inspection (zero charges, zero refunds, zero destructive mutations)
  const [subsRes, invsRes, addonsRes] = await Promise.all([
    supabaseAdmin
      .from('subscriptions')
      .select('id, organization_id, plan_id, status, billing_provider, provider_subscription_id, grace_period_ends_at'),
    supabaseAdmin
      .from('invoices')
      .select('id, organization_id, provider_order_id, amount, status'),
    supabaseAdmin
      .from('subscription_addons')
      .select('id, organization_id, addon_id, kind, status, creem_order_id, expires_at')
      .eq('status', 'active'),
  ]);

  if (subsRes.error || invsRes.error || addonsRes.error) {
    return commandError(500, 'RECONCILE_LOAD_FAILED', 'Unable to inspect billing records for reconciliation.', actor.correlationId);
  }

  const now = Date.now();
  const issues: Array<{ kind: string; id: string; organizationId: string | null; detail: string }> = [];

  const paidOrgs = new Set<string>();
  const seenOrders = new Map<string, number>();
  for (const inv of invsRes.data || []) {
    if (inv.status === 'paid' && inv.organization_id) paidOrgs.add(inv.organization_id);
    if (inv.provider_order_id) {
      const n = (seenOrders.get(inv.provider_order_id) || 0) + 1;
      seenOrders.set(inv.provider_order_id, n);
      if (n > 1) {
        issues.push({
          kind: 'duplicate_order_id',
          id: inv.id,
          organizationId: inv.organization_id,
          detail: `Order ${inv.provider_order_id} appears ${n} times in invoices.`,
        });
      }
    }
  }

  const activeSubOrgs = new Set<string>();
  for (const sub of subsRes.data || []) {
    if (sub.status === 'active' || sub.status === 'trialing') activeSubOrgs.add(sub.organization_id);
    if (sub.status === 'active' && sub.billing_provider === 'creem' && sub.plan_id !== 'free' && !paidOrgs.has(sub.organization_id)) {
      issues.push({
        kind: 'active_creem_without_paid_invoice',
        id: sub.id,
        organizationId: sub.organization_id,
        detail: `Active Creem ${sub.plan_id} subscription has no paid local invoice row.`,
      });
    }
    if (sub.status === 'past_due' && sub.grace_period_ends_at && Date.parse(sub.grace_period_ends_at) < now) {
      issues.push({
        kind: 'expired_grace_period',
        id: sub.id,
        organizationId: sub.organization_id,
        detail: `Grace period ended at ${sub.grace_period_ends_at} while status remains past_due.`,
      });
    }
  }

  for (const addon of addonsRes.data || []) {
    if (addon.kind === 'recurring_capacity' && !activeSubOrgs.has(addon.organization_id)) {
      issues.push({
        kind: 'orphaned_recurring_addon',
        id: addon.id,
        organizationId: addon.organization_id,
        detail: `Active recurring add-on ${addon.addon_id} without an active/trialing subscription.`,
      });
    }
    if (addon.expires_at && Date.parse(addon.expires_at) < now) {
      issues.push({
        kind: 'expired_active_addon',
        id: addon.id,
        organizationId: addon.organization_id,
        detail: `Add-on ${addon.addon_id} expired at ${addon.expires_at} but remains active.`,
      });
    }
  }

  const summary = {
    issues: issues.slice(0, 50),
    issueCount: issues.length,
    mode: 'read_only_drift_check',
  };
  const status = issues.length === 0 ? 'clean' : 'mismatches_found';

  const insertRes = await supabaseAdmin
    .from('commercial_reconciliation_runs')
    .insert({
      status,
      checked_subscriptions: subsRes.data?.length ?? 0,
      checked_invoices: invsRes.data?.length ?? 0,
      mismatches_count: issues.length,
      summary_json: summary,
      completed_at: new Date().toISOString(),
      triggered_by: actor.userId,
    })
    .select('id, status, checked_subscriptions, checked_invoices, mismatches_count, summary_json, started_at, completed_at')
    .single();

  await recordCommandAudit({
    actorUserId: actor.userId,
    actorType: 'human',
    actorRoles: actor.roles,
    action: 'commercial.reconciliation.run',
    targetType: 'commercial_reconciliation_run',
    targetId: insertRes.data?.id || null,
    outcome: 'succeeded',
    after: { status, mismatchesCount: issues.length },
    correlationId: actor.correlationId,
  });

  return commandOk(
    {
      run: insertRes.error ? { status, mismatches_count: issues.length, summary_json: summary } : insertRes.data,
      persisted: !insertRes.error,
    },
    { correlationId: actor.correlationId }
  );
}
