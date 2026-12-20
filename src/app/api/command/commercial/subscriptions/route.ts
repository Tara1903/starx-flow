import { NextRequest } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { commandError, commandOk, verifyCommandPermission } from '@/lib/command/auth';
import { recordCommandAudit } from '@/lib/command/audit';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VALID_PLANS = new Set(['free', 'single_platform', 'starter', 'growth', 'pro']);
const VALID_STATUSES = new Set(['active', 'trial', 'paused', 'cancelled']);

export async function GET(req: NextRequest) {
  const auth = await verifyCommandPermission(req, 'commercial.read', { auditDenied: false });
  if (!auth.ok) return auth.res;
  const { actor } = auth;

  const statusFilter = (req.nextUrl.searchParams.get('status') || '').trim().toLowerCase();
  const planFilter = (req.nextUrl.searchParams.get('plan') || '').trim().toLowerCase();
  const limitRaw = Number.parseInt(req.nextUrl.searchParams.get('limit') || '100', 10);
  const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(limitRaw, 1), 250) : 100;

  let query = supabaseAdmin
    .from('subscriptions')
    .select(
      'id, organization_id, user_id, plan_id, billing_cycle, selected_platform, status, billing_provider, provider_subscription_id, amount_minor, current_period_end, grace_period_ends_at, read_only_since, cancel_at_period_end, updated_at, organizations(name, plan)'
    )
    .order('updated_at', { ascending: false })
    .limit(limit);

  if (statusFilter) query = query.eq('status', statusFilter);
  if (planFilter && VALID_PLANS.has(planFilter)) query = query.eq('plan_id', planFilter);

  const { data, error } = await query;
  if (error) {
    return commandError(500, 'COMMERCIAL_SUBS_FAILED', 'Failed to load subscriptions.', actor.correlationId);
  }

  return commandOk(
    { subscriptions: data || [], count: data?.length ?? 0 },
    { correlationId: actor.correlationId, freshness: 'realtime' }
  );
}

export async function PATCH(req: NextRequest) {
  const auth = await verifyCommandPermission(req, 'billing.execute', { stepUpScope: 'commercial.manual_billing' });
  if (!auth.ok) return auth.res;
  const { actor } = auth;

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const organizationId = typeof body?.organizationId === 'string' ? body.organizationId.trim() : '';
  const ownerId = typeof body?.ownerId === 'string' ? body.ownerId.trim() : '';
  const planId = typeof body?.planId === 'string' ? body.planId.trim().toLowerCase() : null;
  const status = typeof body?.status === 'string' ? body.status.trim().toLowerCase() : null;
  const reason = typeof body?.reason === 'string' ? body.reason.trim() : '';

  if (!UUID_RE.test(organizationId) || !UUID_RE.test(ownerId)) {
    return commandError(400, 'INVALID_IDS', 'Valid organizationId and ownerId UUIDs are required.', actor.correlationId);
  }
  if (!reason || reason.length < 5) {
    return commandError(400, 'REASON_REQUIRED', 'A written justification (min 5 characters) is required.', actor.correlationId);
  }
  if ((planId && !VALID_PLANS.has(planId)) || (status && !VALID_STATUSES.has(status)) || (!planId && !status)) {
    return commandError(400, 'INVALID_BILLING_CHANGE', 'Provide a valid planId or status.', actor.correlationId);
  }

  const { data, error } = await supabaseAdmin.rpc('set_manual_workspace_billing', {
    p_organization_id: organizationId,
    p_owner_id: ownerId,
    p_plan: planId,
    p_status: planId ? (planId === 'free' ? 'trial' : 'active') : status,
  });

  if (error) {
    return commandError(500, 'MANUAL_BILLING_FAILED', 'Failed to update manual workspace billing.', actor.correlationId);
  }
  if (data !== 'applied') {
    const msg =
      data === 'provider_managed'
        ? 'This subscription is managed by Creem. Modify it in Creem to preserve Merchant of Record reconciliation.'
        : 'Workspace billing record could not be updated.';
    return commandError(data === 'not_found' ? 404 : 409, 'BILLING_CONFLICT', msg, actor.correlationId);
  }

  await recordCommandAudit({
    actorUserId: actor.userId,
    actorType: 'human',
    actorRoles: actor.roles,
    action: 'commercial.subscription.manual_update',
    targetType: 'organization',
    targetId: organizationId,
    targetOrganizationId: organizationId,
    outcome: 'succeeded',
    reason,
    after: { ownerId, planId, status },
    correlationId: actor.correlationId,
  });

  return commandOk({ applied: true, organizationId, planId, status }, { correlationId: actor.correlationId });
}
