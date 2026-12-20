import { NextRequest } from 'next/server';
import { z } from 'zod';
import { createClient } from '@supabase/supabase-js';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { commandError, commandOk, verifyCommandPermission } from '@/lib/command/auth';
import { recordCommandAudit } from '@/lib/command/audit';

const StepUpSchema = z.discriminatedUnion('method', [
  z.strictObject({
    method: z.literal('password_reauth'),
    password: z.string().min(1).max(256),
    scope: z.string().min(1).max(80).default('*'),
  }),
  z.strictObject({
    method: z.literal('lock'),
  }),
]);

export async function POST(req: NextRequest) {
  const auth = await verifyCommandPermission(req, 'overview.read', {
    requireStepUp: false,
    rateLimitBucket: { key: `step-up:${req.headers.get('x-forwarded-for') || 'local'}`, capacity: 5, refillPerSecond: 0.083 },
  });
  if (!auth.ok) return auth.res;
  const { actor } = auth;

  const parsed = StepUpSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return commandError(400, 'INVALID_STEP_UP_PAYLOAD', 'Invalid step-up verification request.', actor.correlationId);
  }

  if (parsed.data.method === 'lock') {
    await supabaseAdmin
      .from('command_step_up_grants')
      .update({ consumed_at: new Date().toISOString() })
      .eq('user_id', actor.userId)
      .eq('session_id_hash', actor.sessionHash)
      .is('consumed_at', null);

    await recordCommandAudit({
      actorUserId: actor.userId,
      actorRoles: actor.roles,
      action: 'step_up.locked',
      targetType: 'command_step_up',
      outcome: 'succeeded',
      correlationId: actor.correlationId,
      ip: actor.ip,
      userAgent: actor.userAgent,
    });
    return commandOk({ active: false }, { correlationId: actor.correlationId });
  }

  if (!actor.email) {
    return commandError(400, 'EMAIL_REQUIRED', 'Account email is required for password reauthentication.', actor.correlationId);
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !anonKey) {
    return commandError(503, 'AUTH_UNAVAILABLE', 'Authentication verification service unavailable.', actor.correlationId);
  }

  // Verify password against Supabase Auth using disposable client (never mutates global session!)
  const tempClient = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: verified, error: verifyErr } = await tempClient.auth.signInWithPassword({
    email: actor.email,
    password: parsed.data.password,
  });

  if (verifyErr || !verified?.user || verified.user.id !== actor.userId) {
    await recordCommandAudit({
      actorUserId: actor.userId,
      actorRoles: actor.roles,
      action: 'step_up.failed',
      targetType: 'command_step_up',
      outcome: 'denied',
      correlationId: actor.correlationId,
      reason: 'INVALID_REAUTH_CREDENTIAL',
      ip: actor.ip,
      userAgent: actor.userAgent,
    });
    return commandError(403, 'REAUTH_FAILED', 'Verification failed. Password did not match.', actor.correlationId);
  }

  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
  const { data: grant, error: insertErr } = await supabaseAdmin
    .from('command_step_up_grants')
    .insert({
      user_id: actor.userId,
      session_id_hash: actor.sessionHash,
      permission_scope: parsed.data.scope,
      method: 'password_reauth',
      expires_at: expiresAt,
    })
    .select('id, permission_scope, expires_at, method')
    .single();

  if (insertErr || !grant) {
    return commandError(500, 'STEP_UP_PERSIST_FAILED', 'Could not record step-up verification.', actor.correlationId);
  }

  await recordCommandAudit({
    actorUserId: actor.userId,
    actorRoles: actor.roles,
    action: 'step_up.verified',
    targetType: 'command_step_up',
    targetId: grant.id,
    outcome: 'succeeded',
    correlationId: actor.correlationId,
    after: { method: 'password_reauth', scope: grant.permission_scope, expiresAt: grant.expires_at },
    ip: actor.ip,
    userAgent: actor.userAgent,
  });

  return commandOk(
    { active: true, scope: grant.permission_scope, expiresAt: grant.expires_at, method: grant.method },
    { correlationId: actor.correlationId }
  );
}
