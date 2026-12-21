import { NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import { runWorkspaceProactiveScan } from '@/lib/autopilot/proactiveEngine';

const actionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('scan') }),
  z.object({ action: z.literal('suppress'), detectionId: z.string().uuid() }),
  z.object({ action: z.literal('dismiss'), detectionId: z.string().uuid() }),
  z.object({ action: z.literal('resolve'), detectionId: z.string().uuid() }),
]);

export async function GET(req: Request) {
  const auth = await authenticateStaffRequest(req);
  if (!auth.authenticated) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status, headers: { 'Cache-Control': 'no-store' } });
  }
  if (!isSupabaseAdminConfigured) {
    return NextResponse.json({ ok: true, data: { detections: [], unavailable: true } }, { headers: { 'Cache-Control': 'no-store' } });
  }
  const { data, error } = await supabaseAdmin
    .from('autopilot_detections')
    .select('*')
    .eq('domain_scope', 'workspace')
    .eq('organization_id', auth.session.organizationId)
    .order('last_observed_at', { ascending: false })
    .limit(50);

  return NextResponse.json(
    { ok: true, data: { detections: error ? [] : data || [], unavailable: Boolean(error) } },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function POST(req: Request) {
  const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
  if (!auth.authenticated) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status, headers: { 'Cache-Control': 'no-store' } });
  }
  const parsed = actionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Invalid proactive action.' }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }

  if (parsed.data.action === 'scan') {
    const scan = await runWorkspaceProactiveScan(auth.session.organizationId);
    return NextResponse.json({ ok: true, data: scan }, { headers: { 'Cache-Control': 'no-store' } });
  }

  if (!isSupabaseAdminConfigured) {
    return NextResponse.json({ ok: false, error: 'Database unavailable.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
  const nextStatus =
    parsed.data.action === 'suppress'
      ? 'suppressed'
      : parsed.data.action === 'dismiss'
      ? 'dismissed'
      : 'resolved';

  const { data, error } = await supabaseAdmin
    .from('autopilot_detections')
    .update({
      status: nextStatus,
      resolved_at: nextStatus === 'resolved' ? new Date().toISOString() : null,
    })
    .eq('id', parsed.data.detectionId)
    .eq('domain_scope', 'workspace')
    .eq('organization_id', auth.session.organizationId)
    .select('id, status')
    .maybeSingle();

  if (error || !data) {
    return NextResponse.json({ ok: false, error: 'Detection not found.' }, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  }
  return NextResponse.json({ ok: true, data }, { headers: { 'Cache-Control': 'no-store' } });
}
