import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { commandError, commandOk, verifyCommandPermission } from '@/lib/command/auth';
import { buildSafeCsv } from '@/lib/command/csv';
import { recordCommandAudit } from '@/lib/command/audit';

export async function GET(req: NextRequest) {
  const auth = await verifyCommandPermission(req, 'audit.read');
  if (!auth.ok) return auth.res;
  const { actor } = auth;

  const source = req.nextUrl.searchParams.get('source') || 'platform';
  const actionFilter = req.nextUrl.searchParams.get('action')?.trim() || '';
  const outcomeFilter = req.nextUrl.searchParams.get('outcome')?.trim() || '';
  const correlationFilter = req.nextUrl.searchParams.get('correlationId')?.trim() || '';
  const rawLimit = Number.parseInt(req.nextUrl.searchParams.get('limit') || '50', 10);
  const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), 200) : 50;

  if (source === 'sales') {
    const { data, error } = await supabaseAdmin
      .from('sales_audit_logs')
      .select('id, organization_id, actor_id, actor_profile, action, resource_type, resource_id, outcome, request_id, created_at')
      .order('created_at', { ascending: false })
      .limit(limit);
    if (error) return commandError(503, 'AUDIT_UNAVAILABLE', 'Sales audit log unavailable.', actor.correlationId);
    return commandOk({ source, events: data || [] }, { correlationId: actor.correlationId, pagination: { limit, hasMore: (data?.length ?? 0) === limit } });
  }

  if (source === 'android') {
    const { data, error } = await supabaseAdmin
      .from('android_release_audit_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);
    if (error) return commandError(503, 'AUDIT_UNAVAILABLE', 'Android release audit log unavailable.', actor.correlationId);
    return commandOk({ source, events: data || [] }, { correlationId: actor.correlationId, pagination: { limit, hasMore: (data?.length ?? 0) === limit } });
  }

  if (source === 'service_keys') {
    const { data, error } = await supabaseAdmin
      .from('service_key_audit_logs')
      .select('id, service_id, key_id, event_type, actor_id, details, created_at')
      .order('created_at', { ascending: false })
      .limit(limit);
    if (error) return commandError(503, 'AUDIT_UNAVAILABLE', 'Service key audit log unavailable.', actor.correlationId);
    return commandOk({ source, events: data || [] }, { correlationId: actor.correlationId, pagination: { limit, hasMore: (data?.length ?? 0) === limit } });
  }

  let query = supabaseAdmin
    .from('platform_audit_logs')
    .select('id, actor_user_id, actor_type, actor_role_snapshot, context_mode, target_organization_id, action, target_type, target_id, scope, outcome, correlation_id, reason, before_redacted, after_redacted, created_at')
    .order('created_at', { ascending: false })
    .limit(limit);

  if (actionFilter) query = query.ilike('action', `%${actionFilter.replace(/[%_]/g, '')}%`);
  if (outcomeFilter && ['allowed', 'denied', 'succeeded', 'failed', 'rolled_back'].includes(outcomeFilter)) {
    query = query.eq('outcome', outcomeFilter);
  }
  if (correlationFilter && /^[0-9a-f-]{8,64}$/i.test(correlationFilter)) {
    query = query.eq('correlation_id', correlationFilter);
  }

  const { data, error } = await query;
  if (error) {
    return commandError(503, 'AUDIT_UNAVAILABLE', 'Platform audit log unavailable.', actor.correlationId);
  }

  return commandOk(
    { source: 'platform', events: data || [] },
    { correlationId: actor.correlationId, pagination: { limit, hasMore: (data?.length ?? 0) === limit } }
  );
}

export async function POST(req: NextRequest) {
  const auth = await verifyCommandPermission(req, 'audit.export', { requireStepUp: true });
  if (!auth.ok) return auth.res;
  const { actor } = auth;

  const { data, error } = await supabaseAdmin
    .from('platform_audit_logs')
    .select('id, created_at, actor_user_id, actor_type, context_mode, action, target_type, target_id, outcome, correlation_id, reason')
    .order('created_at', { ascending: false })
    .limit(2000);

  if (error) return commandError(503, 'AUDIT_EXPORT_FAILED', 'Could not export audit logs.', actor.correlationId);

  const csv = buildSafeCsv(
    ['id', 'created_at', 'actor_user_id', 'actor_type', 'context_mode', 'action', 'target_type', 'target_id', 'outcome', 'correlation_id', 'reason'],
    (data || []).map((r) => [
      r.id, r.created_at, r.actor_user_id, r.actor_type, r.context_mode,
      r.action, r.target_type, r.target_id, r.outcome, r.correlation_id, r.reason,
    ])
  );

  await recordCommandAudit({
    actorUserId: actor.userId,
    actorRoles: actor.roles,
    action: 'audit.exported',
    targetType: 'platform_audit_logs',
    outcome: 'succeeded',
    correlationId: actor.correlationId,
    after: { rowCount: (data || []).length },
    ip: actor.ip,
    userAgent: actor.userAgent,
  });

  return new NextResponse(csv, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="starx-command-audit-${new Date().toISOString().slice(0, 10)}.csv"`,
      'Cache-Control': 'no-store',
      'x-correlation-id': actor.correlationId,
    },
  });
}
