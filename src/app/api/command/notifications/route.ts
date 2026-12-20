import { NextRequest } from 'next/server';
import { z } from 'zod';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { commandError, commandOk, verifyCommandPermission } from '@/lib/command/auth';

const ReadSchema = z.strictObject({ id: z.string().uuid() });

export async function GET(req: NextRequest) {
  const auth = await verifyCommandPermission(req, 'overview.read', { auditDenied: false });
  if (!auth.ok) return auth.res;
  const { actor } = auth;

  const { data, error } = await supabaseAdmin
    .from('command_notifications')
    .select('id, required_permission, title, body, severity, deep_link, read_at, created_at')
    .or(`recipient_user_id.eq.${actor.userId},recipient_user_id.is.null`)
    .order('created_at', { ascending: false })
    .limit(30);

  if (error) {
    return commandOk({ notifications: [], unavailable: true, reason: 'Notifications table not yet migrated.' }, { correlationId: actor.correlationId, freshness: 'unavailable' });
  }

  const filtered = (data || []).filter(
    (n) => !n.required_permission || actor.permissions.has(n.required_permission as Parameters<typeof actor.permissions.has>[0])
  );

  return commandOk({ notifications: filtered, unavailable: false }, { correlationId: actor.correlationId });
}

export async function POST(req: NextRequest) {
  const auth = await verifyCommandPermission(req, 'overview.read', { requireStepUp: false });
  if (!auth.ok) return auth.res;
  const parsed = ReadSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return commandError(400, 'INVALID_NOTIFICATION_ID', 'Invalid notification ID.', auth.actor.correlationId);
  }
  const { error } = await supabaseAdmin
    .from('command_notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('id', parsed.data.id)
    .or(`recipient_user_id.eq.${auth.actor.userId},recipient_user_id.is.null`);
  if (error) return commandError(503, 'NOTIFICATION_UPDATE_FAILED', 'Could not mark notification read.', auth.actor.correlationId);
  return commandOk({ read: true }, { correlationId: auth.actor.correlationId });
}
