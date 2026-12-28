import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { sanitizeClientError } from '@/lib/security/sanitizeClientError';
import { summarizePaidOrderAmounts } from '@/lib/mobile/dashboardRevenue';
import { loadOrganizationEntitlements } from '@/lib/entitlements/enforceEntitlement';
import { assertSuppliedDeviceNotRevoked, verifyPlatformAwareAppCheck } from '@/lib/security/mobileRouteSecurity';

export async function GET(req: NextRequest) {
  try {
    const appCheck = await verifyPlatformAwareAppCheck(req, '/api/mobile/v1/dashboard/summary');
    if (!appCheck.allowed) {
      return NextResponse.json({ error: 'App integrity check failed.', code: 'APP_CHECK_FAILED' }, { status: 403 });
    }
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }
    const devCheck = await assertSuppliedDeviceNotRevoked({
      req,
      userId: auth.session.user.id,
      organizationId: auth.session.organizationId,
    });
    if (!devCheck.ok) {
      return NextResponse.json({ error: devCheck.error, code: devCheck.code }, { status: devCheck.status });
    }

    const userId = auth.session.user.id;
    const orgId = auth.session.organizationId;
    const tenantId = orgId || userId;
    const organizationScoped = Boolean(auth.session.memberships?.length);
    const now = new Date();

    if (!isSupabaseAdminConfigured) {
      return NextResponse.json({ error: 'Dashboard data is unavailable.' }, { status: 503 });
    }

    const sevenDaysAgo = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6, 0, 0, 0, 0);
    const sevenDaysAgoIso = sevenDaysAgo.toISOString();

    const ordersQuery = supabaseAdmin
      .from('orders')
      .select('total_amount, payment_status, currency, created_at')
      .eq('payment_status', 'paid')
      .gte('created_at', sevenDaysAgoIso);
    const leadsTrendQuery = supabaseAdmin
      .from('leads')
      .select('id, status, created_at')
      .gte('created_at', sevenDaysAgoIso);
    const leadsAllFallbackQuery = supabaseAdmin.from('leads').select('id, status, created_at');
    const apptsQuery = supabaseAdmin
      .from('appointments')
      .select('id, status')
      .in('status', ['scheduled', 'confirmed'])
      .gte('start_time', now.toISOString());
    const convosQuery = supabaseAdmin
      .from('conversations')
      .select('id, customer_name, channel, status, unread_count, last_message, last_message_at, control_mode')
      .order('last_message_at', { ascending: false })
      .limit(20);
    const agentsQuery = supabaseAdmin
      .from('agents')
      .select('id, is_active, lifecycle_state');

    // Parallel fetch: reuse SQL analytics + paid revenue aggregate RPCs (exact past 1k rows, bounded trend queries)
    const [ordersRes, leadsTrendRes, apptsRes, agentsRes, convosRes, analyticsRpcRes, revenueRpcRes] = await Promise.all([
      organizationScoped ? ordersQuery.eq('organization_id', tenantId) : ordersQuery.eq('user_id', userId).is('organization_id', null),
      organizationScoped ? leadsTrendQuery.eq('organization_id', tenantId) : leadsTrendQuery.eq('user_id', userId).is('organization_id', null),
      organizationScoped ? apptsQuery.eq('organization_id', tenantId) : apptsQuery.eq('user_id', userId).is('organization_id', null),
      organizationScoped
        ? agentsQuery.eq('organization_id', tenantId).eq('domain_scope', 'workspace')
        : agentsQuery.eq('user_id', userId).is('organization_id', null),
      organizationScoped ? convosQuery.eq('organization_id', tenantId) : convosQuery.eq('user_id', userId).is('organization_id', null),
      supabaseAdmin.rpc('get_workspace_analytics_summary', {
        p_org_id: organizationScoped ? tenantId : null,
        p_user_id: userId,
        p_now: now.toISOString(),
      }),
      supabaseAdmin.rpc('get_workspace_paid_revenue_summary', {
        p_org_id: organizationScoped ? tenantId : null,
        p_user_id: userId,
      }),
    ]);

    if ([ordersRes, leadsTrendRes, apptsRes, agentsRes, convosRes].some(result => result.error)) {
      return NextResponse.json({ error: 'Could not load dashboard data. Please try again.' }, { status: 503 });
    }

    const analyticsSummary =
      !analyticsRpcRes.error && analyticsRpcRes.data && typeof analyticsRpcRes.data === 'object'
        ? (analyticsRpcRes.data as {
            operations?: Record<string, number>;
            revenueAndCrm?: { totalLeads?: number; qualifiedLeads?: number; upcomingBookings?: number };
          })
        : null;

    const trendPaidOrders = summarizePaidOrderAmounts(ordersRes.data || []).paidOrders;
    const sqlRev =
      !revenueRpcRes.error && revenueRpcRes.data && typeof revenueRpcRes.data === 'object'
        ? (revenueRpcRes.data as {
            revenueByCurrency?: Array<{ currency: string; amount: number }>;
            revenueCurrency?: string | null;
            totalRevenue?: number;
          })
        : null;
    const fallbackRev = summarizePaidOrderAmounts(ordersRes.data || []);
    const revenueByCurrency = sqlRev?.revenueByCurrency ?? fallbackRev.revenueByCurrency;
    const revenueCurrency = sqlRev ? (sqlRev.revenueCurrency ?? null) : fallbackRev.revenueCurrency;
    const totalRevenue = sqlRev ? Number(sqlRev.totalRevenue ?? 0) : fallbackRev.totalRevenue;
    const paidOrders = trendPaidOrders;

    let trendLeads = leadsTrendRes.data || [];
    let totalLeadsCount = Number(analyticsSummary?.revenueAndCrm?.totalLeads ?? 0);
    let convertedLeadsCount = 0;
    let activeLeadsCount = 0;
    let upcomingBookingsCount = Number(
      analyticsSummary?.revenueAndCrm?.upcomingBookings ?? (apptsRes.data || []).length
    );

    if (!analyticsSummary) {
      const allLeadsRes = await (organizationScoped
        ? leadsAllFallbackQuery.eq('organization_id', tenantId)
        : leadsAllFallbackQuery.eq('user_id', userId).is('organization_id', null));
      if (allLeadsRes.error) {
        return NextResponse.json({ error: 'Could not load dashboard data. Please try again.' }, { status: 503 });
      }
      const allLeads = allLeadsRes.data || [];
      trendLeads = allLeads;
      totalLeadsCount = allLeads.length;
      activeLeadsCount = allLeads.filter((l: any) => l.status !== 'lost').length;
      convertedLeadsCount = allLeads.filter((l: any) => l.status === 'converted').length;
    } else {
      const activeLeadsQuery = supabaseAdmin
        .from('leads')
        .select('id', { count: 'exact', head: true })
        .neq('status', 'lost');
      const convertedLeadsQuery = supabaseAdmin
        .from('leads')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'converted');
      const [activeCntRes, convCntRes] = await Promise.all([
        organizationScoped ? activeLeadsQuery.eq('organization_id', tenantId) : activeLeadsQuery.eq('user_id', userId).is('organization_id', null),
        organizationScoped ? convertedLeadsQuery.eq('organization_id', tenantId) : convertedLeadsQuery.eq('user_id', userId).is('organization_id', null),
      ]);
      if (activeCntRes.error || convCntRes.error) {
        return NextResponse.json({ error: 'Could not load dashboard metrics. Please try again.' }, { status: 503 });
      }
      activeLeadsCount = Number(activeCntRes.count ?? totalLeadsCount);
      convertedLeadsCount = Number(convCntRes.count ?? 0);
    }

    const conversionRate = totalLeadsCount > 0
      ? Math.round((convertedLeadsCount / totalLeadsCount) * 1000) / 10
      : 0.0;

    const activeAgentsCount = (agentsRes.data || []).filter((a: any) =>
      a.is_active && !['archived', 'paused', 'suspended', 'draft'].includes(String(a.lifecycle_state || 'active'))
    ).length;

    // Calculate real 7-day trend series based on actual database record timestamps
    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const last7Days: { dateStr: string; label: string; start: number; end: number }[] = [];

    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const startOfDay = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0).getTime();
      const endOfDay = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999).getTime();
      last7Days.push({
        dateStr: d.toISOString().split('T')[0],
        label: dayNames[d.getDay()],
        start: startOfDay,
        end: endOfDay
      });
    }

    const revenueTrend = revenueCurrency ? last7Days.map(day => {
      const dayTotal = paidOrders
        .filter((o: any) => {
          if (!o.created_at) return false;
          const t = new Date(o.created_at).getTime();
          return t >= day.start && t <= day.end;
        })
        .reduce((sum: number, curr: any) => sum + (Number(curr.total_amount) || 0), 0);
      return { label: day.label, value: Math.round(dayTotal * 100) / 100 };
    }) : [];

    const leadTrend = last7Days.map(day => {
      const dayCount = trendLeads.filter((l: any) => {
        if (!l.created_at) return false;
        const t = new Date(l.created_at).getTime();
        return t >= day.start && t <= day.end;
      }).length;
      return { label: day.label, value: dayCount };
    });

    // Channel breakdown from conversations
    const allConvos = convosRes.data || [];
    const channelCounts: Record<string, number> = {};
    for (const c of allConvos) {
      const ch = c.channel || 'web';
      channelCounts[ch] = (channelCounts[ch] || 0) + 1;
    }
    const totalConvoCount = allConvos.length || 1;
    const channelDistribution = Object.entries(channelCounts).map(([channel, count]) => ({
      channel,
      count,
      percentage: `${Math.round((count / totalConvoCount) * 100)}%`
    }));

    const recentConversations = allConvos.slice(0, 5).map((c: any) => ({
      id: c.id,
      userId: tenantId,
      customerName: c.customer_name,
      channel: c.channel,
      status: c.status,
      controlMode: c.control_mode || 'ai',
      unreadCount: c.unread_count || 0,
      lastMessage: c.last_message || 'Conversation thread',
      lastMessageAt: c.last_message_at
    }));

    let entitlements: Awaited<ReturnType<typeof loadOrganizationEntitlements>> | null = null;
    if (organizationScoped) {
      try {
        entitlements = await loadOrganizationEntitlements(tenantId);
      } catch {
        return NextResponse.json({ error: 'Could not verify workspace entitlements. Please try again.' }, { status: 503 });
      }
    }

    return NextResponse.json({
      success: true,
      apiVersion: '1.1',
      partial: Boolean(!sqlRev || !analyticsSummary),
      revenueWindow: sqlRev ? 'all_time' : 'last_7_days_fallback',
      entitlements,
      analyticsSummary,
      summary: {
        totalRevenue,
        revenueCurrency,
        revenueByCurrency,
        activeLeadsCount,
        upcomingBookingsCount,
        activeAgentsCount,
        conversionRate,
        revenueTrend,
        leadTrend,
        channelDistribution,
        recentConversations
      }
    });
  } catch (err: unknown) {
    console.error('[API /api/mobile/v1/dashboard/summary error]:', err);
    return NextResponse.json(
      { error: sanitizeClientError(err, 'Failed to assemble mobile dashboard summary') },
      { status: 500 }
    );
  }
}
