import { NextRequest, NextResponse } from 'next/server';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import { isValidUuid, lookupExistingOrganizationId } from '@/lib/crm/organizationHelper';
import { ActionRegistry } from '@/lib/sxie/runtime/actionRegistry';
import { ProactiveInsightsEngine } from '@/lib/sxie/intelligence/proactiveInsightsEngine';
import { apiErrorResponse, internalErrorResponse } from '@/lib/security/apiError';

const headers = { 'Cache-Control': 'private, no-store' };

type BlockStatus = 'ok' | 'empty' | 'unavailable';

interface CountBlock {
  status: BlockStatus;
  count: number | null;
}

async function safeCount(
  fn: () => PromiseLike<{ count: number | null; error: unknown }>
): Promise<CountBlock> {
  try {
    const { count, error } = await fn();
    if (error || count === null || count === undefined) {
      return { status: 'unavailable', count: null };
    }
    return { status: count === 0 ? 'empty' : 'ok', count };
  } catch {
    return { status: 'unavailable', count: null };
  }
}

export async function GET(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return apiErrorResponse(
        auth.status,
        auth.status === 403 ? 'FORBIDDEN' : 'UNAUTHORIZED',
        auth.error
      );
    }

    const userId = auth.session.user.id;
    const orgId =
      (await lookupExistingOrganizationId(userId, auth.session.organizationId)) ||
      auth.session.organizationId;

    if (!isSupabaseAdminConfigured || !isValidUuid(orgId)) {
      return NextResponse.json(
        {
          success: true,
          generatedAt: new Date().toISOString(),
          organizationId: orgId || null,
          status: 'unavailable',
          locale: { currency: 'USD', timezone: 'UTC' },
          counts: {
            leads: { status: 'unavailable', count: null },
            unreadConversations: { status: 'unavailable', count: null },
            appointmentsUpcoming: { status: 'unavailable', count: null },
            openTasks: { status: 'unavailable', count: null },
            pendingOrders: { status: 'unavailable', count: null },
            knowledgeDocs: { status: 'unavailable', count: null },
            openKnowledgeGaps: { status: 'unavailable', count: null },
            pendingApprovals: { status: 'unavailable', count: null },
            openInsights: { status: 'unavailable', count: null },
            activeWorkflows: { status: 'unavailable', count: null },
          },
          recentWorkflowSummary: {
            status: 'unavailable',
            total: null,
            active: null,
            executions: null,
            savedHours: null,
          },
        },
        { headers }
      );
    }

    const nowIso = new Date().toISOString();

    const [
      orgRes,
      leadsBlock,
      unreadBlock,
      apptsBlock,
      tasksBlock,
      ordersBlock,
      kbBlock,
      gapsBlock,
      workflowsRes,
      approvalsList,
      insightsList,
    ] = await Promise.all([
      supabaseAdmin.from('organizations').select('settings').eq('id', orgId).maybeSingle(),
      safeCount(() =>
        supabaseAdmin.from('leads').select('id', { count: 'exact', head: true }).eq('organization_id', orgId)
      ),
      safeCount(() =>
        supabaseAdmin
          .from('conversations')
          .select('id', { count: 'exact', head: true })
          .eq('organization_id', orgId)
          .eq('status', 'needs_attention')
      ),
      safeCount(() =>
        supabaseAdmin
          .from('appointments')
          .select('id', { count: 'exact', head: true })
          .eq('organization_id', orgId)
          .gte('start_time', nowIso)
          .in('status', ['scheduled', 'confirmed'])
      ),
      safeCount(() =>
        supabaseAdmin
          .from('tasks')
          .select('id', { count: 'exact', head: true })
          .eq('organization_id', orgId)
          .neq('status', 'completed')
      ),
      safeCount(() =>
        supabaseAdmin
          .from('orders')
          .select('id', { count: 'exact', head: true })
          .eq('organization_id', orgId)
          .in('status', ['pending', 'processing'])
      ),
      safeCount(() =>
        supabaseAdmin
          .from('knowledge_documents')
          .select('id', { count: 'exact', head: true })
          .eq('organization_id', orgId)
          .eq('status', 'indexed')
          .eq('source_status', 'active')
          .is('superseded_by', null)
      ),
      safeCount(() =>
        supabaseAdmin
          .from('workspace_knowledge_gaps')
          .select('id', { count: 'exact', head: true })
          .eq('organization_id', orgId)
          .eq('status', 'open')
      ),
      (orgId !== userId
        ? supabaseAdmin
            .from('workflows')
            .select('id, is_active, executions_count, saved_hours')
            .eq('organization_id', orgId)
        : supabaseAdmin
            .from('workflows')
            .select('id, is_active, executions_count, saved_hours')
            .eq('user_id', userId)
            .is('organization_id', null)
      ).limit(200),
      ActionRegistry.listPendingApprovals(orgId).catch(() => null),
      ProactiveInsightsEngine.listInsights(orgId, 'open').catch(() => null),
    ]);

    const settings = ((orgRes.data as { settings?: Record<string, unknown> } | null)?.settings || {}) as Record<string, unknown>;
    const currency =
      typeof settings.currency === 'string' && /^[A-Z]{3}$/.test(settings.currency)
        ? settings.currency
        : 'USD';
    const timezone =
      typeof settings.timezone === 'string' && settings.timezone.trim()
        ? settings.timezone.trim()
        : 'UTC';

    const wfRows = workflowsRes.error ? null : workflowsRes.data || [];
    const activeWf = wfRows ? wfRows.filter((w: any) => w.is_active === true).length : null;
    const totalExec = wfRows
      ? wfRows.reduce((acc: number, w: any) => acc + Number(w.executions_count || 0), 0)
      : null;
    const savedHours = wfRows
      ? Number(wfRows.reduce((acc: number, w: any) => acc + Number(w.saved_hours || 0), 0).toFixed(1))
      : null;
    const workflowTruncated = Boolean(wfRows && wfRows.length >= 200);

    const approvalsCount = Array.isArray(approvalsList) ? approvalsList.length : null;
    const insightsCount = Array.isArray(insightsList) ? insightsList.length : null;

    const counts = {
      leads: leadsBlock,
      unreadConversations: unreadBlock,
      appointmentsUpcoming: apptsBlock,
      openTasks: tasksBlock,
      pendingOrders: ordersBlock,
      knowledgeDocs: kbBlock,
      openKnowledgeGaps: gapsBlock,
      pendingApprovals:
        approvalsCount === null
          ? { status: 'unavailable' as BlockStatus, count: null }
          : { status: (approvalsCount === 0 ? 'empty' : 'ok') as BlockStatus, count: approvalsCount },
      openInsights:
        insightsCount === null
          ? { status: 'unavailable' as BlockStatus, count: null }
          : { status: (insightsCount === 0 ? 'empty' : 'ok') as BlockStatus, count: insightsCount },
      activeWorkflows:
        activeWf === null
          ? { status: 'unavailable' as BlockStatus, count: null }
          : { status: (activeWf === 0 ? 'empty' : 'ok') as BlockStatus, count: activeWf },
    };
    const countValues = Object.values(counts);
    const unavailableCount = countValues.filter((c) => c.status === 'unavailable').length;
    const overallStatus: 'ok' | 'partial' | 'unavailable' =
      unavailableCount === 0
        ? 'ok'
        : unavailableCount === countValues.length
          ? 'unavailable'
          : 'partial';

    return NextResponse.json(
      {
        success: true,
        generatedAt: new Date().toISOString(),
        organizationId: orgId,
        status: overallStatus,
        locale: { currency, timezone },
        counts,
        recentWorkflowSummary:
          wfRows === null
            ? { status: 'unavailable', total: null, active: null, executions: null, savedHours: null, truncated: false }
            : {
                status: wfRows.length === 0 ? 'empty' : 'ok',
                total: wfRows.length,
                active: activeWf,
                executions: totalExec,
                savedHours,
                truncated: workflowTruncated,
              },
      },
      { headers }
    );
  } catch (err) {
    return internalErrorResponse(err, 'Failed to load workspace overview');
  }
}
