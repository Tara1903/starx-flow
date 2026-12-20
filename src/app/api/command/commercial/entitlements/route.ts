import { NextRequest } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { commandError, commandOk, verifyCommandPermission } from '@/lib/command/auth';
import { recordCommandAudit } from '@/lib/command/audit';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(req: NextRequest) {
  const auth = await verifyCommandPermission(req, 'commercial.read', { auditDenied: false });
  if (!auth.ok) return auth.res;
  const { actor } = auth;

  const orgFilter = (req.nextUrl.searchParams.get('organizationId') || '').trim();
  let query = supabaseAdmin
    .from('entitlement_overrides')
    .select('id, organization_id, resource, value, override_value, reason, granted_by, expires_at, revoked_at, created_at, organizations(name)')
    .order('created_at', { ascending: false })
    .limit(100);

  if (orgFilter && UUID_RE.test(orgFilter)) query = query.eq('organization_id', orgFilter);

  const { data, error } = await query;
  if (error) {
    return commandOk({ overrides: [], unavailable: true }, { correlationId: actor.correlationId, freshness: 'unavailable' });
  }
  return commandOk({ overrides: data || [], unavailable: false }, { correlationId: actor.correlationId, freshness: 'realtime' });
}

export async function POST(req: NextRequest) {
  const auth = await verifyCommandPermission(req, 'entitlements.configure', { stepUpScope: 'commercial.entitlement_override' });
  if (!auth.ok) return auth.res;
  const { actor } = auth;

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const organizationId = typeof body?.organizationId === 'string' ? body.organizationId.trim() : '';
  const resource = typeof body?.resource === 'string' ? body.resource.trim().slice(0, 80) : '';
  const valueNum = Number(body?.value);
  const reason = typeof body?.reason === 'string' ? body.reason.trim().slice(0, 500) : '';
  const expiresAt = typeof body?.expiresAt === 'string' && body.expiresAt.trim() ? body.expiresAt.trim() : null;

  if (!UUID_RE.test(organizationId) || !resource || !Number.isFinite(valueNum) || valueNum < 0 || reason.length < 5) {
    return commandError(
      400,
      'INVALID_OVERRIDE',
      'Provide valid organizationId, resource, non-negative numeric value, and justification (min 5 chars).',
      actor.correlationId
    );
  }

  const { data, error } = await supabaseAdmin
    .from('entitlement_overrides')
    .insert({
      organization_id: organizationId,
      resource,
      value: Math.round(valueNum),
      override_value: Math.round(valueNum),
      reason,
      granted_by: actor.userId,
      expires_at: expiresAt,
    })
    .select('id, organization_id, resource, override_value, reason, expires_at, created_at')
    .single();

  if (error) {
    return commandError(500, 'OVERRIDE_FAILED', 'Failed to create entitlement override.', actor.correlationId);
  }

  await recordCommandAudit({
    actorUserId: actor.userId,
    actorType: 'human',
    actorRoles: actor.roles,
    action: 'commercial.entitlement_override.created',
    targetType: 'entitlement_override',
    targetId: data.id,
    targetOrganizationId: organizationId,
    reason,
    outcome: 'succeeded',
    after: data,
    correlationId: actor.correlationId,
  });

  return commandOk({ override: data }, { correlationId: actor.correlationId });
}

export async function PATCH(req: NextRequest) {
  const auth = await verifyCommandPermission(req, 'entitlements.configure', { stepUpScope: 'commercial.entitlement_override' });
  if (!auth.ok) return auth.res;
  const { actor } = auth;

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const id = typeof body?.id === 'string' ? body.id.trim() : '';
  if (!UUID_RE.test(id)) {
    return commandError(400, 'INVALID_ID', 'Valid override id required.', actor.correlationId);
  }

  const { data, error } = await supabaseAdmin
    .from('entitlement_overrides')
    .update({ revoked_at: new Date().toISOString() })
    .eq('id', id)
    .is('revoked_at', null)
    .select('id, organization_id, resource, revoked_at')
    .maybeSingle();

  if (error || !data) {
    return commandError(error ? 500 : 404, 'OVERRIDE_REVOKE_FAILED', 'Override not found or already revoked.', actor.correlationId);
  }

  await recordCommandAudit({
    actorUserId: actor.userId,
    actorType: 'human',
    actorRoles: actor.roles,
    action: 'commercial.entitlement_override.revoked',
    targetType: 'entitlement_override',
    targetId: id,
    targetOrganizationId: data.organization_id,
    outcome: 'succeeded',
    after: data,
    correlationId: actor.correlationId,
  });

  return commandOk({ override: data }, { correlationId: actor.correlationId });
}
