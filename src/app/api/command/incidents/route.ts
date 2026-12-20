import { NextRequest } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { commandError, commandOk, verifyCommandPermission } from '@/lib/command/auth';
import { recordCommandAudit } from '@/lib/command/audit';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(req: NextRequest) {
  const auth = await verifyCommandPermission(req, 'incidents.read', { auditDenied: false });
  if (!auth.ok) return auth.res;
  const { actor } = auth;

  const { data, error } = await supabaseAdmin
    .from('platform_incidents')
    .select('id, title, description, subsystem, severity, status, detected_at, resolved_at, updated_at')
    .order('detected_at', { ascending: false })
    .limit(50);

  if (error) {
    return commandOk({ incidents: [], unavailable: true }, { correlationId: actor.correlationId, freshness: 'unavailable' });
  }
  return commandOk({ incidents: data || [], unavailable: false }, { correlationId: actor.correlationId, freshness: 'realtime' });
}

export async function POST(req: NextRequest) {
  const auth = await verifyCommandPermission(req, 'incidents.create');
  if (!auth.ok) return auth.res;
  const { actor } = auth;

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const title = typeof body?.title === 'string' ? body.title.trim().slice(0, 180) : '';
  const description = typeof body?.description === 'string' ? body.description.trim().slice(0, 2000) : null;
  const subsystem = typeof body?.subsystem === 'string' ? body.subsystem.trim().slice(0, 60) : 'platform';
  const severity = typeof body?.severity === 'string' && ['sev1', 'sev2', 'sev3', 'sev4'].includes(body.severity) ? body.severity : 'sev3';

  if (!title || title.length < 4) {
    return commandError(400, 'INVALID_INCIDENT', 'Provide a descriptive incident title (min 4 chars).', actor.correlationId);
  }

  const { data, error } = await supabaseAdmin
    .from('platform_incidents')
    .insert({ title, description, subsystem, severity, status: 'investigating', created_by: actor.userId })
    .select('id, title, subsystem, severity, status, detected_at')
    .single();

  if (error || !data) {
    return commandError(500, 'INCIDENT_CREATE_FAILED', 'Could not create incident.', actor.correlationId);
  }

  await supabaseAdmin.from('platform_incident_events').insert({
    incident_id: data.id,
    event_type: 'created',
    message: `Incident opened (${severity}) on ${subsystem}: ${title}`,
    actor_user_id: actor.userId,
  });

  await recordCommandAudit({
    actorUserId: actor.userId,
    actorType: 'human',
    actorRoles: actor.roles,
    action: 'infra.incident.created',
    targetType: 'platform_incident',
    targetId: data.id,
    outcome: 'succeeded',
    after: data,
    correlationId: actor.correlationId,
  });

  return commandOk({ incident: data }, { correlationId: actor.correlationId });
}

export async function PATCH(req: NextRequest) {
  const auth = await verifyCommandPermission(req, 'incidents.update');
  if (!auth.ok) return auth.res;
  const { actor } = auth;

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const id = typeof body?.id === 'string' ? body.id.trim() : '';
  const status = typeof body?.status === 'string' ? body.status.trim() : '';
  const note = typeof body?.note === 'string' ? body.note.trim().slice(0, 1000) : '';

  if (!UUID_RE.test(id) || !['investigating', 'identified', 'monitoring', 'resolved'].includes(status)) {
    return commandError(400, 'INVALID_UPDATE', 'Valid incident id and status required.', actor.correlationId);
  }

  const { data, error } = await supabaseAdmin
    .from('platform_incidents')
    .update({
      status,
      resolved_at: status === 'resolved' ? new Date().toISOString() : null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .select('id, status, resolved_at')
    .maybeSingle();

  if (error || !data) {
    return commandError(error ? 500 : 404, 'INCIDENT_UPDATE_FAILED', 'Incident not found or update failed.', actor.correlationId);
  }

  await supabaseAdmin.from('platform_incident_events').insert({
    incident_id: id,
    event_type: status === 'resolved' ? 'resolved' : 'status_change',
    message: note || `Status changed to ${status}`,
    actor_user_id: actor.userId,
  });

  await recordCommandAudit({
    actorUserId: actor.userId,
    actorType: 'human',
    actorRoles: actor.roles,
    action: `infra.incident.${status}`,
    targetType: 'platform_incident',
    targetId: id,
    outcome: 'succeeded',
    reason: note || null,
    after: data,
    correlationId: actor.correlationId,
  });

  return commandOk({ incident: data }, { correlationId: actor.correlationId });
}
