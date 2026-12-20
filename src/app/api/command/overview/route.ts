import { NextRequest } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { commandOk, verifyCommandPermission } from '@/lib/command/auth';
import { IntegrationHealthService } from '@/lib/integrations/healthService';

export async function GET(req: NextRequest) {
  const auth = await verifyCommandPermission(req, 'overview.read', { auditDenied: false });
  if (!auth.ok) return auth.res;
  const { actor } = auth;

  const rawRange = req.nextUrl.searchParams.get('range') || '30d';
  const windowDays = rawRange === '7d' ? 7 : rawRange === '90d' ? 90 : 30;

  const [metricsRes, actionsRes, infraHealth, incidentsRes, auditRes] = await Promise.all([
    supabaseAdmin.rpc('get_command_overview_metrics', { p_window_days: windowDays }),
    supabaseAdmin
      .from('command_action_items')
      .select('id, category, source, subsystem, severity, title, recommended_action, responsible_role, deep_link, status, detected_at')
      .in('status', ['open', 'escalated', 'acknowledged'])
      .order('detected_at', { ascending: false })
      .limit(12),
    IntegrationHealthService.getPlatformInfrastructureHealth({ probe: false }).catch(() => null),
    supabaseAdmin
      .from('platform_incidents')
      .select('id, title, severity, status, detected_at')
      .neq('status', 'resolved')
      .order('detected_at', { ascending: false })
      .limit(5),
    supabaseAdmin
      .from('platform_audit_logs')
      .select('id, action, target_type, target_id, outcome, actor_type, created_at')
      .order('created_at', { ascending: false })
      .limit(10),
  ]);

  // Fallback real aggregates when get_command_overview_metrics RPC is not yet pushed to hosted DB
  let metrics = metricsRes.error ? null : metricsRes.data;
  let metricsFreshness: 'realtime' | 'unavailable' = metrics ? 'realtime' : 'unavailable';

  if (!metrics) {
    const [orgsRes, profilesRes, subsRes] = await Promise.all([
      supabaseAdmin.from('organizations').select('id', { count: 'exact', head: true }),
      supabaseAdmin.from('profiles').select('id', { count: 'exact', head: true }),
      supabaseAdmin.from('subscriptions').select('plan_id, status, billing_cycle'),
    ]);
    if (!orgsRes.error && !profilesRes.error && !subsRes.error) {
      let mrrUsd = 0;
      let paying = 0;
      let trial = 0;
      const PRICES: Record<string, { m: number; a: number }> = {
        single_platform: { m: 19, a: 190 },
        starter: { m: 29, a: 290 },
        growth: { m: 59, a: 590 },
        pro: { m: 99, a: 990 },
      };
      for (const s of subsRes.data || []) {
        const st = String(s.status || '').toLowerCase();
        const plan = String(s.plan_id || '').toLowerCase();
        if (st === 'trial' || st === 'trialing') trial++;
        if (st === 'active' && plan in PRICES) {
          paying++;
          mrrUsd += String(s.billing_cycle || '').toLowerCase() === 'annual' ? PRICES[plan].a / 12 : PRICES[plan].m;
        }
      }
      metrics = {
        windowDays,
        workspaces: { total: orgsRes.count ?? 0, active: null, suspended: null, trial },
        customers: { totalUsers: profilesRes.count ?? 0, payingSubscriptions: paying },
        commercial: { mrrUsd: Number(mrrUsd.toFixed(2)), arrUsd: Number((mrrUsd * 12).toFixed(2)), currency: 'USD' },
        fleet: null,
        demoLeadsInWindow: null,
        openActionItems: actionsRes.data?.length ?? null,
      };
      metricsFreshness = 'realtime';
    }
  }

  return commandOk(
    {
      metrics,
      metricsNote: metricsRes.error ? 'Using live direct table aggregates (RPC migration pending hosted push).' : null,
      revenueTimeSeries: null,
      revenueTimeSeriesReason: 'Historical monthly revenue ledger series requires phase 4 invoice breakdown backfill; no simulated curves rendered.',
      actionQueue: actionsRes.error ? { items: [], unavailable: true } : { items: actionsRes.data || [], unavailable: false },
      openIncidents: incidentsRes.error ? { items: [], unavailable: true } : { items: incidentsRes.data || [], unavailable: false },
      recentAudit: auditRes.error ? { items: [], unavailable: true } : { items: auditRes.data || [], unavailable: false },
      infrastructure: infraHealth
        ? {
            items: infraHealth.infrastructure.map((i) => ({
              key: i.key,
              label: i.name,
              status: i.status,
              detail: i.detail,
            })),
            summary: infraHealth.summary,
          }
        : null,
    },
    { correlationId: actor.correlationId, freshness: metricsFreshness }
  );
}
