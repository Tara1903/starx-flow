import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import { isValidUuid, lookupExistingOrganizationId } from '@/lib/crm/organizationHelper';
import { enforceEntitlement } from '@/lib/entitlements/enforceEntitlement';
import { ActionRegistry } from '@/lib/sxie/runtime/actionRegistry';
import { ProactiveInsightsEngine } from '@/lib/sxie/intelligence/proactiveInsightsEngine';
import { apiErrorResponse, internalErrorResponse, zodValidationError } from '@/lib/security/apiError';

const headers = { 'Cache-Control': 'private, no-store' };

export interface UnifiedNotificationItem {
  id: string;
  source: 'autopilot' | 'approval' | 'conversation' | 'insight';
  severity: 'info' | 'warning' | 'critical';
  title: string;
  body: string;
  href: string;
  read: boolean;
  createdAt: string;
  entityId: string;
}

const PatchNotificationSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('mark_read'),
    source: z.enum(['autopilot', 'insight']),
    entityId: z.string().uuid(),
  }),
  z.object({
    action: z.literal('mark_all_read'),
  }),
]);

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

    const orgId =
      (await lookupExistingOrganizationId(auth.session.user.id, auth.session.organizationId)) ||
      auth.session.organizationId;

    if (!isSupabaseAdminConfigured || !isValidUuid(orgId)) {
      return NextResponse.json(
        {
          success: true,
          status: 'unavailable',
          notifications: [] as UnifiedNotificationItem[],
          counts: { unread: 0, approvals: 0 },
        },
        { headers }
      );
    }

    const [autopilotRes, convRes, approvalsList, insightsList] = await Promise.all([
      supabaseAdmin
        .from('autopilot_notifications')
        .select('id, title, body, severity, read_at, created_at')
        .eq('domain_scope', 'workspace')
        .eq('organization_id', orgId)
        .order('created_at', { ascending: false })
        .limit(15),
      supabaseAdmin
        .from('conversations')
        .select('id, customer_name, channel, last_message, last_message_at, status')
        .eq('organization_id', orgId)
        .eq('status', 'needs_attention')
        .order('last_message_at', { ascending: false })
        .limit(10),
      ActionRegistry.listPendingApprovals(orgId).catch(() => null),
      ProactiveInsightsEngine.listInsights(orgId, 'open').catch(() => null),
    ]);

    const unavailableSources: string[] = [];
    if (autopilotRes.error) unavailableSources.push('autopilot_notifications');
    if (convRes.error) unavailableSources.push('conversations');
    if (approvalsList === null) unavailableSources.push('pending_approvals');
    if (insightsList === null) unavailableSources.push('workspace_insights');
    const partial = unavailableSources.length > 0;

    const items: UnifiedNotificationItem[] = [];
    const seen = new Set<string>();
    const pushUnique = (item: UnifiedNotificationItem) => {
      const key = `${item.source}:${item.entityId}`;
      if (seen.has(key)) return;
      seen.add(key);
      items.push(item);
    };

    for (const app of approvalsList || []) {
      pushUnique({
        id: `approval:${app.id}`,
        source: 'approval',
        severity:
          app.riskTier === 'destructive' || app.riskTier === 'financial'
            ? 'critical'
            : 'warning',
        title: `Approval needed: ${app.actionName}`,
        body: 'Review and approve or reject this pending action in Autopilot.',
        href: '/dashboard/autopilot?tab=approvals',
        read: false,
        createdAt: String((app as any).createdAt || new Date().toISOString()),
        entityId: String(app.id),
      });
    }

    if (!convRes.error) {
      for (const conv of convRes.data || []) {
        pushUnique({
          id: `conv:${conv.id}`,
          source: 'conversation',
          severity: 'warning',
          title: `Needs attention: ${conv.customer_name || 'Customer'}`,
          body: String(conv.last_message || conv.channel || 'Customer thread waiting for reply').slice(0, 120),
          href: `/dashboard?section=conversations&conversationId=${encodeURIComponent(conv.id)}`,
          read: false,
          createdAt: String(conv.last_message_at || new Date().toISOString()),
          entityId: String(conv.id),
        });
      }
    }

    for (const ins of (insightsList || []).slice(0, 10)) {
      pushUnique({
        id: `insight:${ins.id}`,
        source: 'insight',
        severity: ins.severity === 'high' ? 'critical' : ins.severity === 'medium' ? 'warning' : 'info',
        title: ins.title,
        body: ins.suggestedAction || 'Open Business OS to review this insight.',
        href: '/dashboard?section=overview',
        read: false,
        createdAt: String(ins.lastDetectedAt || ins.firstDetectedAt || new Date().toISOString()),
        entityId: String(ins.id),
      });
    }

    if (!autopilotRes.error) {
      for (const row of autopilotRes.data || []) {
        pushUnique({
          id: `autopilot:${row.id}`,
          source: 'autopilot',
          severity:
            row.severity === 'critical' || row.severity === 'high'
              ? 'critical'
              : row.severity === 'warning'
                ? 'warning'
                : 'info',
          title: String(row.title || 'Autopilot notice'),
          body: String(row.body || '').slice(0, 140),
          href: '/dashboard/autopilot',
          read: Boolean(row.read_at),
          createdAt: String(row.created_at || new Date().toISOString()),
          entityId: String(row.id),
        });
      }
    }

    items.sort((a, b) => {
      if (a.read !== b.read) return a.read ? 1 : -1;
      const sevRank = { critical: 3, warning: 2, info: 1 };
      if (sevRank[a.severity] !== sevRank[b.severity]) return sevRank[b.severity] - sevRank[a.severity];
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

    const bounded = items.slice(0, 30);
    const unread = bounded.filter((i) => !i.read).length;

    return NextResponse.json(
      {
        success: true,
        status: partial ? (unavailableSources.length === 4 ? 'unavailable' : 'partial') : 'ok',
        ...(partial ? { unavailableSources } : {}),
        notifications: bounded,
        counts: { unread, approvals: (approvalsList || []).length },
      },
      { headers }
    );
  } catch (err) {
    return internalErrorResponse(err, 'Failed to load notifications');
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
    if (!auth.authenticated) {
      return apiErrorResponse(
        auth.status,
        auth.status === 403 ? 'FORBIDDEN' : 'UNAUTHORIZED',
        auth.error
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = PatchNotificationSchema.safeParse(body);
    if (!parsed.success) {
      return zodValidationError(parsed.error, 'Invalid notification update payload');
    }

    const orgId =
      (await lookupExistingOrganizationId(auth.session.user.id, auth.session.organizationId)) ||
      auth.session.organizationId;

    if (!isSupabaseAdminConfigured || !isValidUuid(orgId)) {
      return apiErrorResponse(503, 'DATABASE_UNAVAILABLE', 'Notifications database is unavailable.');
    }

    const entCheck = await enforceEntitlement({
      organizationId: orgId,
      userId: auth.session.user.id,
      category: 'db_writes_per_min',
      requireWriteAccess: true,
    });
    if (!entCheck.allowed) return entCheck.response;

    const nowIso = new Date().toISOString();

    if (parsed.data.action === 'mark_all_read') {
      const { error } = await supabaseAdmin
        .from('autopilot_notifications')
        .update({ read_at: nowIso })
        .eq('domain_scope', 'workspace')
        .eq('organization_id', orgId)
        .is('read_at', null);
      if (error) throw error;
      return NextResponse.json({ success: true }, { headers });
    }

    if (parsed.data.source === 'autopilot') {
      const { data, error } = await supabaseAdmin
        .from('autopilot_notifications')
        .update({ read_at: nowIso })
        .eq('domain_scope', 'workspace')
        .eq('organization_id', orgId)
        .eq('id', parsed.data.entityId)
        .select('id');
      if (error) throw error;
      if (!data || data.length === 0) {
        return apiErrorResponse(404, 'NOT_FOUND', 'Notification not found in active workspace.');
      }
    } else if (parsed.data.source === 'insight') {
      const { data, error } = await supabaseAdmin
        .from('workspace_insights')
        .update({ status: 'dismissed', dismissed_by: auth.session.user.id })
        .eq('organization_id', orgId)
        .eq('id', parsed.data.entityId)
        .select('id');
      if (error) throw error;
      if (!data || data.length === 0) {
        return apiErrorResponse(404, 'NOT_FOUND', 'Insight not found in active workspace.');
      }
    }

    return NextResponse.json({ success: true }, { headers });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to update notification');
  }
}
