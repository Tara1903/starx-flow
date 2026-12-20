import { NextRequest } from 'next/server';
import { z } from 'zod';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { commandError, commandOk, verifyCommandPermission } from '@/lib/command/auth';
import { PLATFORM_ROLE_KEYS, PLATFORM_ROLE_LABELS, ROLE_PERMISSION_MAP } from '@/lib/command/permissions';
import { recordCommandAudit } from '@/lib/command/audit';

const RoleMutationSchema = z.discriminatedUnion('action', [
  z.strictObject({
    action: z.literal('assign'),
    targetUserId: z.string().uuid(),
    roleKey: z.enum(PLATFORM_ROLE_KEYS),
    reason: z.string().trim().min(5).max(300),
    expiresAt: z.string().datetime().nullable().optional(),
  }),
  z.strictObject({
    action: z.literal('revoke'),
    targetUserId: z.string().uuid(),
    roleKey: z.enum(PLATFORM_ROLE_KEYS),
    reason: z.string().trim().min(5).max(300),
  }),
]);

export async function GET(req: NextRequest) {
  const auth = await verifyCommandPermission(req, 'roles.read');
  if (!auth.ok) return auth.res;

  const { data: assignments, error } = await supabaseAdmin
    .from('platform_user_roles')
    .select('id, user_id, role_key, granted_by, reason, expires_at, revoked_at, created_at')
    .order('created_at', { ascending: false })
    .limit(200);

  if (error) {
    return commandError(503, 'ROLES_UNAVAILABLE', 'Platform role ledger unavailable.', auth.actor.correlationId);
  }

  const userIds = Array.from(new Set((assignments || []).map((a) => a.user_id)));
  const { data: profiles } = userIds.length
    ? await supabaseAdmin.from('profiles').select('id, email, owner_name, business_name').in('id', userIds)
    : { data: [] };
  const profileMap = new Map((profiles || []).map((p) => [p.id, p]));

  return commandOk(
    {
      roles: PLATFORM_ROLE_KEYS.map((key) => ({
        key,
        displayName: PLATFORM_ROLE_LABELS[key],
        permissionCount: ROLE_PERMISSION_MAP[key].length,
        permissions: ROLE_PERMISSION_MAP[key],
      })),
      assignments: (assignments || []).map((a) => ({
        ...a,
        email: profileMap.get(a.user_id)?.email ?? null,
        ownerName: profileMap.get(a.user_id)?.owner_name ?? null,
      })),
    },
    { correlationId: auth.actor.correlationId }
  );
}

export async function POST(req: NextRequest) {
  const preAuth = await verifyCommandPermission(req, 'roles.configure', { requireStepUp: true });
  if (!preAuth.ok) return preAuth.res;
  const { actor } = preAuth;

  const parsed = RoleMutationSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return commandError(400, 'INVALID_ROLE_PAYLOAD', 'Invalid role assignment payload.', actor.correlationId);
  }

  const data = parsed.data;
  const isFounder = actor.roles.includes('founder_owner');

  // Only founder_owner can grant/revoke founder_owner or security_admin
  if ((data.roleKey === 'founder_owner' || data.roleKey === 'security_admin') && !isFounder) {
    return commandError(403, 'FOUNDER_REQUIRED', 'Only Founder / Platform Owner can manage this role.', actor.correlationId);
  }

  if (data.action === 'revoke' && !actor.permissions.has('roles.delete')) {
    return commandError(403, 'FORBIDDEN_PERMISSION', 'Missing required permission: roles.delete', actor.correlationId);
  }

  if (data.action === 'assign') {
    const { data: res, error } = await supabaseAdmin.rpc('assign_platform_role', {
      p_actor_id: actor.userId,
      p_target_user_id: data.targetUserId,
      p_role_key: data.roleKey,
      p_reason: data.reason,
      p_expires_at: data.expiresAt ?? null,
    });
    if (error || !(res as { ok?: boolean })?.ok) {
      const code = (res as { code?: string })?.code || 'ROLE_ASSIGN_FAILED';
      return commandError(code === 'SELF_GRANT_FORBIDDEN' ? 403 : 400, code, 'Could not assign role.', actor.correlationId);
    }
    await recordCommandAudit({
      actorUserId: actor.userId,
      actorRoles: actor.roles,
      action: 'platform_role.assigned',
      targetType: 'platform_user_role',
      targetId: data.targetUserId,
      outcome: 'succeeded',
      correlationId: actor.correlationId,
      reason: data.reason,
      after: { roleKey: data.roleKey, expiresAt: data.expiresAt ?? null },
      ip: actor.ip,
      userAgent: actor.userAgent,
    });
    return commandOk(res, { correlationId: actor.correlationId, status: 201 });
  }

  const { data: res, error } = await supabaseAdmin.rpc('revoke_platform_role', {
    p_actor_id: actor.userId,
    p_target_user_id: data.targetUserId,
    p_role_key: data.roleKey,
  });
  if (error || !(res as { ok?: boolean })?.ok) {
    const code = (res as { code?: string })?.code || 'ROLE_REVOKE_FAILED';
    return commandError(code === 'LAST_FOUNDER_PROTECTED' ? 409 : 400, code, 'Could not revoke role.', actor.correlationId);
  }
  await recordCommandAudit({
    actorUserId: actor.userId,
    actorRoles: actor.roles,
    action: 'platform_role.revoked',
    targetType: 'platform_user_role',
    targetId: data.targetUserId,
    outcome: 'succeeded',
    correlationId: actor.correlationId,
    reason: data.reason,
    before: { roleKey: data.roleKey },
    ip: actor.ip,
    userAgent: actor.userAgent,
  });
  return commandOk(res, { correlationId: actor.correlationId });
}
