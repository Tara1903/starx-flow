import { NextRequest } from 'next/server';
import { z } from 'zod';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { commandError, commandOk, verifyCommandPermission } from '@/lib/command/auth';
import { recordCommandAudit } from '@/lib/command/audit';

const ActionSchema = z.discriminatedUnion('action', [
  z.strictObject({
    action: z.literal('suspend'),
    organizationId: z.string().uuid(),
    reason: z.string().trim().min(10).max(400),
    scope: z.strictObject({
      blockLogin: z.boolean().default(false),
      blockApi: z.boolean().default(true),
      blockAi: z.boolean().default(true),
      blockJobs: z.boolean().default(true),
      blockIntegrations: z.boolean().default(false),
    }),
  }),
  z.strictObject({
    action: z.literal('restore'),
    organizationId: z.string().uuid(),
    reason: z.string().trim().min(5).max(400),
  }),
]);

export async function GET(req: NextRequest) {
  const auth = await verifyCommandPermission(req, 'workspaces.read');
  if (!auth.ok) return auth.res;

  const q = (req.nextUrl.searchParams.get('q') || '').trim().replace(/[%_,()]/g, '').slice(0, 80);
  const statusFilter = req.nextUrl.searchParams.get('status') || '';
  const rawLimit = Number.parseInt(req.nextUrl.searchParams.get('limit') || '50', 10);
  const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), 100) : 50;

  let query = supabaseAdmin
    .from('organizations')
    .select('id, name, plan, status, suspended_at, suspension_reason, created_at, updated_at')
    .order('created_at', { ascending: false })
    .limit(limit);

  if (q) query = query.ilike('name', `%${q}%`);
  if (statusFilter && ['active', 'suspended', 'archived'].includes(statusFilter)) {
    query = query.eq('status', statusFilter);
  }

  let { data: orgs, error } = await query;
  if (error) {
    // Graceful pre-migration fallback if suspension columns not pushed yet
    let fb = supabaseAdmin.from('organizations').select('id, name, plan, created_at, updated_at').order('created_at', { ascending: false }).limit(limit);
    if (q) fb = fb.ilike('name', `%${q}%`);
    const fbRes = await fb;
    if (fbRes.error) return commandError(503, 'WORKSPACES_UNAVAILABLE', 'Could not load workspaces.', auth.actor.correlationId);
    orgs = (fbRes.data || []).map((o) => ({ ...o, status: 'active', suspended_at: null, suspension_reason: null }));
  }

  const ids = (orgs || []).map((o) => o.id);
  const [{ data: subs }, { data: members }] = await Promise.all([
    ids.length
      ? supabaseAdmin.from('subscriptions').select('organization_id, plan_id, status, billing_cycle, trial_ends_at').in('organization_id', ids)
      : Promise.resolve({ data: [] }),
    ids.length
      ? supabaseAdmin.from('organization_members').select('organization_id, role').in('organization_id', ids)
      : Promise.resolve({ data: [] }),
  ]);

  const subMap = new Map((subs || []).map((s) => [s.organization_id, s]));
  const memberCount = new Map<string, number>();
  for (const m of members || []) {
    memberCount.set(m.organization_id, (memberCount.get(m.organization_id) || 0) + 1);
  }

  const workspaces = (orgs || []).map((o) => ({
    ...o,
    memberCount: memberCount.get(o.id) || 0,
    subscription: subMap.get(o.id) || null,
  }));

  return commandOk({ workspaces }, { correlationId: auth.actor.correlationId, pagination: { limit, hasMore: workspaces.length === limit } });
}

export async function POST(req: NextRequest) {
  const parsedBody = await req.json().catch(() => null);
  const parsed = ActionSchema.safeParse(parsedBody);
  const perm = parsed.success && parsed.data.action === 'restore' ? 'workspaces.restore' : 'workspaces.suspend';
  const auth = await verifyCommandPermission(req, perm, { requireStepUp: true });
  if (!auth.ok) return auth.res;
  if (!parsed.success) {
    return commandError(400, 'INVALID_WORKSPACE_ACTION', 'Invalid workspace action payload.', auth.actor.correlationId);
  }

  const d = parsed.data;
  if (d.action === 'suspend') {
    const { error } = await supabaseAdmin
      .from('organizations')
      .update({
        status: 'suspended',
        suspended_at: new Date().toISOString(),
        suspended_by: auth.actor.userId,
        suspension_reason: d.reason,
        suspension_scope: d.scope,
      })
      .eq('id', d.organizationId);
    if (error) return commandError(503, 'SUSPEND_FAILED', 'Could not suspend workspace.', auth.actor.correlationId);

    if (d.scope.blockJobs) {
      await supabaseAdmin.from('fleet_emergency_stops').upsert({
        organization_id: d.organizationId,
        stopped: true,
        reason: `Workspace suspended: ${d.reason}`,
        updated_by: auth.actor.userId,
        updated_at: new Date().toISOString(),
      });
    }

    await recordCommandAudit({
      actorUserId: auth.actor.userId,
      actorRoles: auth.actor.roles,
      targetOrganizationId: d.organizationId,
      action: 'workspace.suspended',
      targetType: 'organization',
      targetId: d.organizationId,
      outcome: 'succeeded',
      correlationId: auth.actor.correlationId,
      reason: d.reason,
      after: { status: 'suspended', scope: d.scope },
      ip: auth.actor.ip,
      userAgent: auth.actor.userAgent,
    });
    return commandOk({ status: 'suspended', organizationId: d.organizationId, dataPreserved: true }, { correlationId: auth.actor.correlationId });
  }

  const { error } = await supabaseAdmin
    .from('organizations')
    .update({
      status: 'active',
      suspended_at: null,
      suspended_by: null,
      suspension_reason: null,
      suspension_scope: {},
    })
    .eq('id', d.organizationId);
  if (error) return commandError(503, 'RESTORE_FAILED', 'Could not restore workspace.', auth.actor.correlationId);

  await supabaseAdmin
    .from('fleet_emergency_stops')
    .update({ stopped: false, reason: `Workspace restored: ${d.reason}`, updated_by: auth.actor.userId, updated_at: new Date().toISOString() })
    .eq('organization_id', d.organizationId);

  await recordCommandAudit({
    actorUserId: auth.actor.userId,
    actorRoles: auth.actor.roles,
    targetOrganizationId: d.organizationId,
    action: 'workspace.restored',
    targetType: 'organization',
    targetId: d.organizationId,
    outcome: 'succeeded',
    correlationId: auth.actor.correlationId,
    reason: d.reason,
    after: { status: 'active' },
    ip: auth.actor.ip,
    userAgent: auth.actor.userAgent,
  });
  return commandOk({ status: 'active', organizationId: d.organizationId }, { correlationId: auth.actor.correlationId });
}
