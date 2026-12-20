import { NextRequest } from 'next/server';
import { z } from 'zod';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { commandError, commandOk, verifyCommandPermission } from '@/lib/command/auth';
import { recordCommandAudit } from '@/lib/command/audit';

const CreateGrantSchema = z.strictObject({
  targetOrganizationId: z.string().uuid(),
  accessMode: z.enum(['read_only', 'scoped_write']).default('read_only'),
  scopePermissions: z.array(z.string().min(2).max(60)).min(1).max(10).default(['workspace.read']),
  reason: z.string().trim().min(10).max(400),
  ticketRef: z.string().trim().max(80).optional(),
  durationMinutes: z.number().int().min(15).max(240).default(30),
});

const RevokeSchema = z.strictObject({
  id: z.string().uuid(),
});

export async function GET(req: NextRequest) {
  const auth = await verifyCommandPermission(req, 'customers.read');
  if (!auth.ok) return auth.res;

  const { data, error } = await supabaseAdmin
    .from('support_access_grants')
    .select('id, operator_user_id, target_organization_id, access_mode, scope_permissions, reason, ticket_ref, starts_at, expires_at, revoked_at, created_at')
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) {
    return commandOk({ grants: [], unavailable: true }, { correlationId: auth.actor.correlationId, freshness: 'unavailable' });
  }
  return commandOk({ grants: data || [], unavailable: false }, { correlationId: auth.actor.correlationId });
}

export async function POST(req: NextRequest) {
  const auth = await verifyCommandPermission(req, 'support.access_sensitive', { requireStepUp: true });
  if (!auth.ok) return auth.res;

  const parsed = CreateGrantSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return commandError(400, 'INVALID_GRANT', 'Invalid support access grant request.', auth.actor.correlationId);
  }
  const d = parsed.data;
  const startsAt = new Date();
  const expiresAt = new Date(startsAt.getTime() + d.durationMinutes * 60 * 1000);

  const { data, error } = await supabaseAdmin
    .from('support_access_grants')
    .insert({
      operator_user_id: auth.actor.userId,
      target_organization_id: d.targetOrganizationId,
      access_mode: d.accessMode,
      scope_permissions: d.scopePermissions,
      reason: d.reason,
      ticket_ref: d.ticketRef ?? null,
      approved_by: auth.actor.roles.includes('founder_owner') ? auth.actor.userId : null,
      starts_at: startsAt.toISOString(),
      expires_at: expiresAt.toISOString(),
    })
    .select('*')
    .single();

  if (error) return commandError(503, 'GRANT_CREATE_FAILED', 'Could not create support access grant.', auth.actor.correlationId);

  await recordCommandAudit({
    actorUserId: auth.actor.userId,
    actorRoles: auth.actor.roles,
    contextMode: 'support',
    targetOrganizationId: d.targetOrganizationId,
    action: 'support_grant.created',
    targetType: 'support_access_grant',
    targetId: data.id,
    outcome: 'succeeded',
    correlationId: auth.actor.correlationId,
    reason: d.reason,
    after: { accessMode: d.accessMode, durationMinutes: d.durationMinutes, expiresAt: expiresAt.toISOString() },
  });

  return commandOk({ grant: data }, { correlationId: auth.actor.correlationId, status: 201 });
}

export async function DELETE(req: NextRequest) {
  const auth = await verifyCommandPermission(req, 'customers.read', { requireStepUp: false });
  if (!auth.ok) return auth.res;
  const parsed = RevokeSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return commandError(400, 'INVALID_GRANT_ID', 'Invalid grant ID.', auth.actor.correlationId);
  }
  const { error } = await supabaseAdmin
    .from('support_access_grants')
    .update({ revoked_at: new Date().toISOString(), revoked_by: auth.actor.userId })
    .eq('id', parsed.data.id)
    .is('revoked_at', null);
  if (error) return commandError(503, 'GRANT_REVOKE_FAILED', 'Could not revoke grant.', auth.actor.correlationId);
  await recordCommandAudit({
    actorUserId: auth.actor.userId,
    actorRoles: auth.actor.roles,
    action: 'support_grant.revoked',
    targetType: 'support_access_grant',
    targetId: parsed.data.id,
    outcome: 'succeeded',
    correlationId: auth.actor.correlationId,
  });
  return commandOk({ revoked: true }, { correlationId: auth.actor.correlationId });
}
