import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { enforceEntitlement } from '@/lib/entitlements/enforceEntitlement';
import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import { isValidUuid } from '@/lib/crm/organizationHelper';
import { apiErrorResponse, internalErrorResponse } from '@/lib/security/apiError';

const analyticsAggSchema = z.object({
  operations: z.object({
    workflowsTotal: z.number().finite(),
    workflowsActive: z.number().finite(),
    totalWorkflowRuns: z.number().finite(),
    openTasks: z.number().finite(),
    jobsPending: z.number().finite(),
    jobsCompleted: z.number().finite(),
    jobsFailed: z.number().finite(),
    activeSequenceEnrollments: z.number().finite(),
  }),
  revenueAndCrm: z.object({
    totalLeads: z.number().finite(),
    qualifiedLeads: z.number().finite(),
    pipelineValueEur: z.number().finite(),
    wonRevenueEur: z.number().finite(),
    ordersRevenueEur: z.number().finite(),
    upcomingBookings: z.number().finite(),
  }),
});

export async function GET(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, 'UNAUTHORIZED', auth.error);
    }

    const userId = auth.session.user.id;
    const resolvedOrg = auth.session.memberships?.length ? auth.session.organizationId : null;
    const requestedScope = new URL(req.url).searchParams.get('scope');
    const entCheck = await enforceEntitlement({
      organizationId: resolvedOrg || auth.session.organizationId || userId,
      userId,
      category: 'api_requests_per_min',
      requiredFeature: requestedScope === 'advanced' ? 'advanced_analytics' : requestedScope === 'custom' ? 'custom_reporting' : undefined,
      requireWriteAccess: false,
    });
    if (!entCheck.allowed) return entCheck.response;
    const historyDays = Math.min(30, Math.max(1, entCheck.entitlements.limits.analytics_history_days || 7));
    const now = new Date();
    const emptyResponse = {
      success: true,
      aiTelemetry: {
        totalRuns: 0,
        avgLatencyMs: 0,
        ragHitRatePct: 0,
        handoffRatePct: 0,
        crmLinkedRatePct: 0,
        providers: {} as Record<string, number>,
        topTools: [] as Array<{ tool: string; count: number }>,
        dailyRuns: [] as Array<{ date: string; count: number }>,
        recentTraces: [] as any[],
      },
      operations: {
        workflowsTotal: 0,
        workflowsActive: 0,
        totalWorkflowRuns: 0,
        openTasks: 0,
        jobsPending: 0,
        jobsCompleted: 0,
        jobsFailed: 0,
        activeSequenceEnrollments: 0,
      },
      revenueAndCrm: {
        totalLeads: 0,
        qualifiedLeads: 0,
        pipelineValueEur: 0,
        wonRevenueEur: 0,
        ordersRevenueEur: 0,
        upcomingBookings: 0,
      },
      recentLogs: [] as Array<{
        id: string;
        time: string;
        module: string;
        message: string;
        type: 'success' | 'info' | 'warning';
      }>,
    };

    if (!isSupabaseAdminConfigured || !isValidUuid(userId)) {
      return NextResponse.json(emptyResponse);
    }
    const unavailable = () => apiErrorResponse(503, 'ANALYTICS_UNAVAILABLE', 'Could not load workspace analytics.');
    if (auth.session.memberships?.length && !isValidUuid(resolvedOrg)) return unavailable();
    const scope = isValidUuid(resolvedOrg) ? resolvedOrg : null;
    const since30d = new Date(now.getTime() - historyDays * 86400000).toISOString();

    // Fast single-trip SQL aggregate path (exact past 1,000 rows, zero Node full-table transfer).
    // Issued in parallel with traces/execLogs to save a cross-region round trip.
    // Falls back gracefully only on pre-migration PGRST202 / 42883; fails closed (503) on malformed payloads.
    const personalOnly = { data: [], error: null };
    const [aggRpc, tracesRes, execLogsRes] = await Promise.all([
      supabaseAdmin.rpc('get_workspace_analytics_summary', {
        p_org_id: scope,
        p_user_id: userId,
        p_now: now.toISOString(),
      }),
      scope
        ? supabaseAdmin
            .from('ai_intelligence_traces')
            .select('id, channel, provider, model, intent, rag_chunks_count, memories_count, crm_linked, tool_names_used, requires_handoff, latency_ms, created_at')
            .eq('organization_id', scope)
            .gte('created_at', since30d)
            .order('created_at', { ascending: false })
            .limit(200)
        : personalOnly,
      !scope
        ? supabaseAdmin
            .from('execution_logs')
            .select('id, type, channel, message, timestamp')
            .is('organization_id', null)
            .eq('user_id', userId)
            .order('timestamp', { ascending: false })
            .limit(30)
        : personalOnly,
    ]);

    const isPreMigrationRpc = aggRpc.error?.code === 'PGRST202' || aggRpc.error?.code === '42883';
    if (aggRpc.error && !isPreMigrationRpc) return unavailable();
    if (tracesRes.error || execLogsRes.error) return unavailable();

    let operationsAgg: typeof emptyResponse.operations;
    let revenueAgg: typeof emptyResponse.revenueAndCrm;
    if (!isPreMigrationRpc) {
      const parsedAgg = analyticsAggSchema.safeParse(aggRpc.data);
      if (!parsedAgg.success) return unavailable();
      operationsAgg = parsedAgg.data.operations;
      revenueAgg = parsedAgg.data.revenueAndCrm;
    } else {
      const leads = supabaseAdmin.from('leads').select('id, status');
      const orders = supabaseAdmin.from('orders').select('total_amount, payment_status');
      const appts = supabaseAdmin.from('appointments').select('id', { count: 'exact', head: true })
        .in('status', ['scheduled', 'confirmed']).gte('start_time', now.toISOString());
      const [workflowsRes, leadsRes, dealsRes, ordersRes, apptsRes, tasksRes, jobsRes, enrollRes] = await Promise.all([
        scope
          ? supabaseAdmin.from('workflows').select('id, is_active, executions_count').eq('organization_id', scope)
          : supabaseAdmin.from('workflows').select('id, is_active, executions_count').eq('user_id', userId).is('organization_id', null),
        scope ? leads.eq('organization_id', scope) : leads.eq('user_id', userId).is('organization_id', null),
        scope
          ? supabaseAdmin.from('crm_deals').select('id, value, status').eq('organization_id', scope)
          : personalOnly,
        scope ? orders.eq('organization_id', scope) : orders.eq('user_id', userId).is('organization_id', null),
        scope ? appts.eq('organization_id', scope) : appts.eq('user_id', userId).is('organization_id', null),
        scope
          ? supabaseAdmin.from('tasks').select('id, status').eq('organization_id', scope).neq('status', 'completed')
          : supabaseAdmin.from('tasks').select('id, status').eq('user_id', userId).is('organization_id', null).neq('status', 'completed'),
        scope
          ? supabaseAdmin.from('receptionist_jobs').select('id, status').eq('organization_id', scope).limit(200)
          : personalOnly,
        scope
          ? supabaseAdmin.from('crm_sequence_enrollments').select('id', { count: 'exact', head: true })
              .eq('organization_id', scope).eq('status', 'active')
          : { ...personalOnly, count: 0 },
      ]);
      if ([workflowsRes, leadsRes, dealsRes, ordersRes, apptsRes, tasksRes, jobsRes, enrollRes]
        .some(result => result.error)) return unavailable();
      const wfs = (workflowsRes.data || []) as any[];
      const leadRows = (leadsRes.data || []) as any[];
      const deals = (dealsRes.data || []) as any[];
      const orderRows = (ordersRes.data || []) as any[];
      const jobs = (jobsRes.data || []) as any[];
      const openDeals = deals.filter((d) => d.status === 'open');
      const wonDeals = deals.filter((d) => d.status === 'won');
      const paidOrders = orderRows.filter((o) => o.payment_status === 'paid');
      operationsAgg = {
        workflowsTotal: wfs.length,
        workflowsActive: wfs.filter((w) => w.is_active).length,
        totalWorkflowRuns: wfs.reduce((sum, w) => sum + (Number(w.executions_count) || 0), 0),
        openTasks: (tasksRes.data || []).length,
        jobsPending: jobs.filter((j) => j.status === 'pending').length,
        jobsCompleted: jobs.filter((j) => j.status === 'completed').length,
        jobsFailed: jobs.filter((j) => j.status === 'failed').length,
        activeSequenceEnrollments: enrollRes.count ?? 0,
      };
      revenueAgg = {
        totalLeads: leadRows.length,
        qualifiedLeads: leadRows.filter((l) => l.status === 'qualified' || l.status === 'converted').length,
        pipelineValueEur: Math.round(openDeals.reduce((s, d) => s + (Number(d.value) || 0), 0)),
        wonRevenueEur: Math.round(wonDeals.reduce((s, d) => s + (Number(d.value) || 0), 0)),
        ordersRevenueEur: Math.round(paidOrders.reduce((s, o) => s + (Number(o.total_amount) || 0), 0)),
        upcomingBookings: apptsRes.count ?? 0,
      };
    }
    const traces = (tracesRes.data || []) as any[];
    const totalRuns = traces.length;
    const avgLatencyMs =
      totalRuns > 0
        ? Math.round(traces.reduce((acc, t) => acc + (Number(t.latency_ms) || 0), 0) / totalRuns)
        : 0;
    const ragHitRatePct =
      totalRuns > 0
        ? Math.round((traces.filter((t) => Number(t.rag_chunks_count || 0) > 0).length / totalRuns) * 100)
        : 0;
    const handoffRatePct =
      totalRuns > 0
        ? Math.round((traces.filter((t) => Boolean(t.requires_handoff)).length / totalRuns) * 100)
        : 0;
    const crmLinkedRatePct =
      totalRuns > 0
        ? Math.round((traces.filter((t) => Boolean(t.crm_linked)).length / totalRuns) * 100)
        : 0;

    const providers: Record<string, number> = Object.create(null);
    const toolMap = new Map<string, number>();
    const dailyMap = new Map<string, number>();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
      dailyMap.set(d, 0);
    }

    for (const t of traces) {
      const p = String(t.provider || 'unknown');
      providers[p] = (providers[p] || 0) + 1;
      for (const tool of (t.tool_names_used as string[]) || []) {
        toolMap.set(tool, (toolMap.get(tool) || 0) + 1);
      }
      const dayKey = String(t.created_at || '').slice(0, 10);
      if (dailyMap.has(dayKey)) {
        dailyMap.set(dayKey, (dailyMap.get(dayKey) || 0) + 1);
      }
    }

    const topTools = Array.from(toolMap.entries())
      .map(([tool, count]) => ({ tool, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);

    const recentLogs = [
      ...((execLogsRes.data || []) as any[]).map((row) => ({
        id: `exec-${row.id}`,
        time: new Date(row.timestamp || Date.now()).toLocaleTimeString([], { hour12: false }),
        sortTs: new Date(row.timestamp || Date.now()).getTime(),
        module: row.channel || row.type || 'Workflow Engine',
        message: row.message || 'Automation executed',
        type: (String(row.type || '').includes('error') ? 'warning' : 'success') as 'success' | 'info' | 'warning',
      })),
      ...traces.slice(0, 15).map((t) => ({
        id: `trace-${t.id}`,
        time: new Date(t.created_at || Date.now()).toLocaleTimeString([], { hour12: false }),
        sortTs: new Date(t.created_at || Date.now()).getTime(),
        module: `AI (${t.channel} · ${t.intent})`,
        message: `Provider ${t.provider} responded in ${t.latency_ms}ms · RAG hits: ${t.rag_chunks_count}${t.tool_names_used?.length ? ` · Tools: ${t.tool_names_used.join(', ')}` : ''}`,
        type: (t.requires_handoff ? 'warning' : 'info') as 'success' | 'info' | 'warning',
      })),
    ]
      .sort((a, b) => b.sortTs - a.sortTs)
      .slice(0, 25)
      .map(({ sortTs: _s, ...rest }) => rest);

    return NextResponse.json({
      success: true,
      capabilities: {
        standardAnalytics: entCheck.entitlements.featureFlags.standard_analytics,
        advancedAnalytics: entCheck.entitlements.featureFlags.advanced_analytics,
        customReporting: entCheck.entitlements.featureFlags.custom_reporting,
        analyticsHistoryDays: entCheck.entitlements.limits.analytics_history_days,
      },
      aiTelemetry: {
        totalRuns,
        avgLatencyMs,
        ragHitRatePct,
        handoffRatePct,
        crmLinkedRatePct,
        providers,
        topTools,
        dailyRuns: Array.from(dailyMap.entries()).map(([date, count]) => ({ date, count })),
        recentTraces: traces.slice(0, 10),
      },
      operations: operationsAgg,
      revenueAndCrm: revenueAgg,
      recentLogs,
    });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to load workspace analytics summary');
  }
}
