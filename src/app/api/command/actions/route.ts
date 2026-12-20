import { NextRequest } from 'next/server';
import { z } from 'zod';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { commandError, commandOk, verifyCommandPermission } from '@/lib/command/auth';
import { recordCommandAudit } from '@/lib/command/audit';

const CreateActionSchema = z.strictObject({
  category: z.enum(['approval', 'commercial_anomaly', 'security_alert', 'failed_job', 'integration_incident', 'config_review', 'operational_task', 'website_alert']),
  severity: z.enum(['info', 'warning', 'critical']),
  title: z.string().trim().min(3).max(200),
  subsystem: z.string().trim().min(2).max(80).default('core'),
  recommendedAction: z.string().trim().max(500).optional(),
  responsibleRole: z.string().trim().max(60).optional(),
  deepLink: z.string().trim().max(240).optional(),
  sourceDedupeKey: z.string().trim().max(180).optional(),
});

const PatchActionSchema = z.strictObject({
  id: z.string().uuid(),
  status: z.enum(['open', 'acknowledged', 'escalated', 'resolved', 'dismissed']).optional(),
  assignedTo: z.string().uuid().nullable().optional(),
});

export async function GET(req: NextRequest) {
  const auth = await verifyCommandPermission(req, 'actions.read');
  if (!auth.ok) return auth.res;
  const statusParam = req.nextUrl.searchParams.get('status') || '';
  let q = supabaseAdmin
    .from('command_action_items')
    .select('*')
    .order('detected_at', { ascending: false })
    .limit(100);
  if (statusParam && ['open', 'acknowledged', 'escalated', 'resolved', 'dismissed'].includes(statusParam)) {
    q = q.eq('status', statusParam);
  }
  const { data, error } = await q;
  if (error) {
    return commandOk({ items: [], unavailable: true, reason: 'Attention queue table not yet migrated.' }, { correlationId: auth.actor.correlationId, freshness: 'unavailable' });
  }
  return commandOk({ items: data || [], unavailable: false }, { correlationId: auth.actor.correlationId });
}

export async function POST(req: NextRequest) {
  const auth = await verifyCommandPermission(req, 'actions.update', { requireStepUp: false });
  if (!auth.ok) return auth.res;
  const parsed = CreateActionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return commandError(400, 'INVALID_ACTION_ITEM', 'Invalid operational action payload.', auth.actor.correlationId);
  }
  const d = parsed.data;
  const { data, error } = await supabaseAdmin
    .from('command_action_items')
    .upsert(
      {
        category: d.category,
        severity: d.severity,
        title: d.title,
        subsystem: d.subsystem,
        recommended_action: d.recommendedAction ?? null,
        responsible_role: d.responsibleRole ?? null,
        deep_link: d.deepLink?.startsWith('/command') ? d.deepLink : null,
        source_dedupe_key: d.sourceDedupeKey ?? null,
        status: 'open',
        updated_at: new Date().toISOString(),
      },
      d.sourceDedupeKey ? { onConflict: 'source_dedupe_key' } : undefined
    )
    .select('*')
    .single();
  if (error) return commandError(503, 'ACTION_CREATE_FAILED', 'Could not create action item.', auth.actor.correlationId);
  await recordCommandAudit({
    actorUserId: auth.actor.userId,
    actorRoles: auth.actor.roles,
    action: 'action_item.upserted',
    targetType: 'command_action_item',
    targetId: data.id,
    outcome: 'succeeded',
    correlationId: auth.actor.correlationId,
    after: { severity: d.severity, category: d.category, title: d.title },
  });
  return commandOk({ item: data }, { correlationId: auth.actor.correlationId, status: 201 });
}

export async function PATCH(req: NextRequest) {
  const auth = await verifyCommandPermission(req, 'actions.update', { requireStepUp: false });
  if (!auth.ok) return auth.res;
  const parsed = PatchActionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return commandError(400, 'INVALID_ACTION_PATCH', 'Invalid action update payload.', auth.actor.correlationId);
  }
  const update: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (parsed.data.status) {
    update.status = parsed.data.status;
    if (parsed.data.status === 'resolved' || parsed.data.status === 'dismissed') {
      update.resolved_by = auth.actor.userId;
      update.resolved_at = new Date().toISOString();
    }
  }
  if (parsed.data.assignedTo !== undefined) update.assigned_to = parsed.data.assignedTo;

  const { data, error } = await supabaseAdmin
    .from('command_action_items')
    .update(update)
    .eq('id', parsed.data.id)
    .select('*')
    .maybeSingle();
  if (error) return commandError(503, 'ACTION_UPDATE_FAILED', 'Could not update action item.', auth.actor.correlationId);
  if (!data) return commandError(404, 'ACTION_NOT_FOUND', 'Action item not found.', auth.actor.correlationId);

  await recordCommandAudit({
    actorUserId: auth.actor.userId,
    actorRoles: auth.actor.roles,
    action: 'action_item.updated',
    targetType: 'command_action_item',
    targetId: data.id,
    outcome: 'succeeded',
    correlationId: auth.actor.correlationId,
    after: update,
  });
  return commandOk({ item: data }, { correlationId: auth.actor.correlationId });
}
