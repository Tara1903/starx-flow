import { NextRequest } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { commandOk, verifyCommandPermission } from '@/lib/command/auth';
import { AI_REFERENCE_COSTS, CANONICAL_PLANS } from '@/lib/plans';

export async function GET(req: NextRequest) {
  const auth = await verifyCommandPermission(req, 'commercial.read', { auditDenied: false });
  if (!auth.ok) return auth.res;
  const { actor } = auth;

  const [subsRes, invoicesRes, addonsRes, reconRes, usageRes] = await Promise.all([
    supabaseAdmin
      .from('subscriptions')
      .select('id, organization_id, plan_id, billing_cycle, status, billing_provider, amount_minor, grace_period_ends_at, read_only_since'),
    supabaseAdmin
      .from('invoices')
      .select('id, amount, currency, status, paid_at, created_at')
      .order('created_at', { ascending: false })
      .limit(500),
    supabaseAdmin
      .from('subscription_addons')
      .select('id, addon_id, kind, status, unit_price_cents, billing_interval')
      .eq('status', 'active'),
    supabaseAdmin
      .from('commercial_reconciliation_runs')
      .select('id, status, mismatches_count, summary_json, started_at, completed_at')
      .order('started_at', { ascending: false })
      .limit(1),
    supabaseAdmin
      .from('ai_usage_logs')
      .select('model, input_tokens, output_tokens, created_at')
      .order('created_at', { ascending: false })
      .limit(500),
  ]);

  let mrrCents = 0;
  let addonMrrCents = 0;
  const statusCounts: Record<string, number> = {};
  const planBreakdown: Record<string, { count: number; monthly: number; annual: number; mrrUsd: number }> = {
    single_platform: { count: 0, monthly: 0, annual: 0, mrrUsd: 0 },
    starter: { count: 0, monthly: 0, annual: 0, mrrUsd: 0 },
    growth: { count: 0, monthly: 0, annual: 0, mrrUsd: 0 },
    pro: { count: 0, monthly: 0, annual: 0, mrrUsd: 0 },
    free: { count: 0, monthly: 0, annual: 0, mrrUsd: 0 },
  };

  for (const s of subsRes.data || []) {
    const st = String(s.status || 'unknown').toLowerCase();
    statusCounts[st] = (statusCounts[st] || 0) + 1;
    const planKey = String(s.plan_id || 'free').toLowerCase();
    const cycle = String(s.billing_cycle || 'monthly').toLowerCase() === 'annual' ? 'annual' : 'monthly';
    if (planBreakdown[planKey]) {
      planBreakdown[planKey].count += 1;
      planBreakdown[planKey][cycle] += 1;
    }
    if (st === 'active' && planKey in CANONICAL_PLANS && planKey !== 'free') {
      const def = CANONICAL_PLANS[planKey as keyof typeof CANONICAL_PLANS];
      const monthlyEquivalent = cycle === 'annual' ? Math.round(def.annualPriceInCents / 12) : def.priceInCents;
      mrrCents += monthlyEquivalent;
      if (planBreakdown[planKey]) {
        planBreakdown[planKey].mrrUsd = Number((planBreakdown[planKey].mrrUsd + monthlyEquivalent / 100).toFixed(2));
      }
    }
  }

  for (const addon of addonsRes.data || []) {
    if (addon.kind === 'recurring_capacity' && typeof addon.unit_price_cents === 'number') {
      addonMrrCents +=
        String(addon.billing_interval || 'monthly') === 'annual'
          ? Math.round(addon.unit_price_cents / 12)
          : addon.unit_price_cents;
    }
  }

  let grossPaidUsd = 0;
  let refundedUsd = 0;
  let disputedCount = 0;
  let paidCount = 0;
  for (const inv of invoicesRes.data || []) {
    const amt = Number(inv.amount || 0);
    const st = String(inv.status || '').toLowerCase();
    if (st === 'paid') {
      grossPaidUsd += amt;
      paidCount += 1;
    } else if (st === 'refunded' || st === 'partially_refunded') {
      refundedUsd += amt;
    } else if (st === 'disputed') {
      disputedCount += 1;
    }
  }

  // Internal AI reference cost telemetry — strictly separate from customer flat 1 credit/turn policy
  let estimatedAiCostUsd = 0;
  let pricedLogs = 0;
  let unpricedLogs = 0;
  const costMap = AI_REFERENCE_COSTS;
  for (const row of usageRes.data || []) {
    const ref = costMap[String(row.model || '')];
    if (!ref) {
      unpricedLogs += 1;
      continue;
    }
    const inTok = Number(row.input_tokens || 0);
    const outTok = Number(row.output_tokens || 0);
    estimatedAiCostUsd += (inTok / 1_000_000) * ref.inputPer1MTokensUsd + (outTok / 1_000_000) * ref.outputPer1MTokensUsd;
    pricedLogs += 1;
  }

  const totalMrrUsd = Number(((mrrCents + addonMrrCents) / 100).toFixed(2));
  return commandOk(
    {
      mrr: {
        plansUsd: Number((mrrCents / 100).toFixed(2)),
        addonsUsd: Number((addonMrrCents / 100).toFixed(2)),
        totalUsd: totalMrrUsd,
        arrUsd: Number((totalMrrUsd * 12).toFixed(2)),
        currency: 'USD',
      },
      subscriptions: {
        total: subsRes.data?.length ?? 0,
        statusCounts,
        planBreakdown,
        unavailable: Boolean(subsRes.error),
      },
      invoices: {
        paidCount,
        grossPaidUsd: Number(grossPaidUsd.toFixed(2)),
        refundedUsd: Number(refundedUsd.toFixed(2)),
        disputedCount,
        unavailable: Boolean(invoicesRes.error),
      },
      latestReconciliation: reconRes.error ? null : reconRes.data?.[0] ?? null,
      reconciliationUnavailable: Boolean(reconRes.error),
      aiCostTelemetry: {
        note: 'Internal reference estimate only — customer billing remains flat 1 credit/turn.',
        sampleSize: usageRes.data?.length ?? 0,
        pricedLogs,
        unpricedLogs,
        estimatedUsd: Number(estimatedAiCostUsd.toFixed(4)),
        unavailable: Boolean(usageRes.error),
      },
      historicalSeries: null,
      historicalSeriesReason: 'No historical monthly ledger snapshot backfill yet; synthetic trend curves intentionally omitted.',
    },
    { correlationId: actor.correlationId, freshness: 'realtime' }
  );
}
