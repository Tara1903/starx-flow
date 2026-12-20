import { NextRequest } from 'next/server';
import { z } from 'zod';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { commandError, commandOk, verifyCommandPermission } from '@/lib/command/auth';
import { COMMAND_CONTEXT_COOKIE, signCommandContext } from '@/lib/command/context';
import { recordCommandAudit } from '@/lib/command/audit';

const SwitchSchema = z.discriminatedUnion('mode', [
  z.strictObject({ mode: z.literal('platform') }),
  z.strictObject({ mode: z.literal('workspace'), targetOrganizationId: z.string().uuid() }),
  z.strictObject({ mode: z.literal('support'), supportGrantId: z.string().uuid() }),
]);

export async function GET(req: NextRequest) {
  const auth = await verifyCommandPermission(req, 'overview.read', { auditDenied: false });
  if (!auth.ok) return auth.res;
  const { actor } = auth;

  const [{ data: memberships }, { data: activeGrants }, { data: stepUp }] = await Promise.all([
    supabaseAdmin
      .from('organization_members')
      .select('organization_id, role, organizations(id, name, plan, status)')
      .eq('user_id', actor.userId),
    supabaseAdmin
      .from('support_access_grants')
      .select('id, target_organization_id, access_mode, scope_permissions, reason, expires_at')
      .eq('operator_user_id', actor.userId)
      .is('revoked_at', null)
      .gt('expires_at', new Date().toISOString())
      .order('expires_at', { ascending: false })
      .limit(10),
    supabaseAdmin
      .from('command_step_up_grants')
      .select('permission_scope, expires_at, method')
      .eq('user_id', actor.userId)
      .eq('session_id_hash', actor.sessionHash)
      .is('consumed_at', null)
      .gt('expires_at', new Date().toISOString())
      .order('expires_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  const workspaces = (memberships || []).map((m) => {
    const org = (Array.isArray(m.organizations) ? m.organizations[0] : m.organizations) as
      | { id: string; name: string; plan: string; status?: string }
      | null;
    return {
      organizationId: m.organization_id,
      membershipRole: m.role,
      name: org?.name ?? 'Workspace',
      plan: org?.plan ?? 'trial',
      status: org?.status ?? 'active',
    };
  });

  return commandOk(
    {
      user: { id: actor.userId, email: actor.email },
      roles: actor.roles,
      permissions: Array.from(actor.permissions),
      activeContext: actor.context
        ? {
            mode: actor.context.mode,
            targetOrganizationId: actor.context.targetOrgId ?? null,
            supportGrantId: actor.context.grantId ?? null,
            expiresAt: new Date(actor.context.exp * 1000).toISOString(),
          }
        : { mode: 'platform', targetOrganizationId: null, supportGrantId: null, expiresAt: null },
      stepUp: stepUp
        ? { active: true, scope: stepUp.permission_scope, expiresAt: stepUp.expires_at, method: stepUp.method }
        : { active: false, scope: null, expiresAt: null, method: null },
      workspaces,
      activeSupportGrants: activeGrants || [],
      environment: process.env.VERCEL_ENV || (process.env.NODE_ENV === 'production' ? 'production' : 'local'),
    },
    { correlationId: actor.correlationId, freshness: 'realtime' }
  );
}

export async function POST(req: NextRequest) {
  const auth = await verifyCommandPermission(req, 'overview.read', { requireStepUp: false });
  if (!auth.ok) return auth.res;
  const { actor } = auth;

  const parsed = SwitchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return commandError(400, 'INVALID_CONTEXT_REQUEST', 'Invalid context switch request.', actor.correlationId);
  }

  let cookieValue = '';
  let targetOrgId: string | null = null;
  let grantId: string | null = null;
  let ttlSeconds = 12 * 3600;

  if (parsed.data.mode === 'workspace') {
    const { data: member } = await supabaseAdmin
      .from('organization_members')
      .select('organization_id')
      .eq('user_id', actor.userId)
      .eq('organization_id', parsed.data.targetOrganizationId)
      .maybeSingle();
    if (!member) {
      return commandError(403, 'WORKSPACE_MEMBERSHIP_REQUIRED', 'You are not a member of that workspace.', actor.correlationId);
    }
    targetOrgId = parsed.data.targetOrganizationId;
  } else if (parsed.data.mode === 'support') {
    const { data: grant } = await supabaseAdmin
      .from('support_access_grants')
      .select('id, target_organization_id, expires_at, revoked_at, operator_user_id')
      .eq('id', parsed.data.supportGrantId)
      .eq('operator_user_id', actor.userId)
      .is('revoked_at', null)
      .gt('expires_at', new Date().toISOString())
      .maybeSingle();
    if (!grant) {
      return commandError(403, 'SUPPORT_GRANT_INVALID', 'Active support access grant required.', actor.correlationId);
    }
    grantId = grant.id;
    targetOrgId = grant.target_organization_id;
    ttlSeconds = Math.max(60, Math.floor((Date.parse(grant.expires_at) - Date.now()) / 1000));
  }

  try {
    cookieValue = signCommandContext(
      { sid: actor.sessionHash.slice(0, 24), userId: actor.userId, mode: parsed.data.mode, targetOrgId, grantId },
      ttlSeconds
    );
  } catch {
    return commandError(503, 'CONTEXT_SECRET_MISSING', 'Command context signing secret is unavailable.', actor.correlationId);
  }

  await recordCommandAudit({
    actorUserId: actor.userId,
    actorRoles: actor.roles,
    contextMode: parsed.data.mode,
    targetOrganizationId: targetOrgId,
    action: 'context.switched',
    targetType: 'command_context',
    targetId: targetOrgId ?? 'platform',
    outcome: 'succeeded',
    correlationId: actor.correlationId,
    after: { mode: parsed.data.mode, targetOrganizationId: targetOrgId, grantId },
    ip: actor.ip,
    userAgent: actor.userAgent,
  });

  const res = commandOk(
    { mode: parsed.data.mode, targetOrganizationId: targetOrgId, supportGrantId: grantId },
    { correlationId: actor.correlationId }
  );
  res.cookies.set(COMMAND_CONTEXT_COOKIE, cookieValue, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: ttlSeconds,
  });
  return res;
}
