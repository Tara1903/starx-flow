import { NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import { findEligibleWaitlistMatches, offerWaitlistSlotAtomically } from '@/lib/autopilot/quotationsAndWaitlist';

const actionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('add'),
    customerName: z.string().min(1).max(120),
    customerPhone: z.string().max(40).optional().nullable(),
    customerEmail: z.string().email().optional().nullable(),
    serviceName: z.string().min(1).max(160),
    preferredDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
    priority: z.number().int().min(1).max(500).default(100),
    consentGranted: z.boolean(),
  }),
  z.object({
    action: z.literal('match'),
    serviceName: z.string().min(1).max(160),
    slotStartIso: z.string().min(10),
  }),
  z.object({
    action: z.literal('offer'),
    waitlistEntryId: z.string().uuid(),
    slotStartIso: z.string().min(10),
    slotEndIso: z.string().min(10),
  }),
]);

export async function GET(req: Request) {
  const auth = await authenticateStaffRequest(req);
  if (!auth.authenticated) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status, headers: { 'Cache-Control': 'no-store' } });
  }
  if (!isSupabaseAdminConfigured) {
    return NextResponse.json({ ok: true, data: { entries: [], unavailable: true } }, { headers: { 'Cache-Control': 'no-store' } });
  }
  const { data, error } = await supabaseAdmin
    .from('autopilot_waitlist_entries')
    .select('*')
    .eq('organization_id', auth.session.organizationId)
    .order('priority', { ascending: true })
    .order('created_at', { ascending: true })
    .limit(50);

  return NextResponse.json(
    { ok: true, data: { entries: error ? [] : data || [], unavailable: Boolean(error) } },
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
    return NextResponse.json({ ok: false, error: parsed.error.issues[0]?.message || 'Invalid waitlist request.' }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }

  if (parsed.data.action === 'match') {
    const matches = await findEligibleWaitlistMatches({
      organizationId: auth.session.organizationId,
      serviceName: parsed.data.serviceName,
      slotStartIso: parsed.data.slotStartIso,
    });
    return NextResponse.json({ ok: true, data: { matches } }, { headers: { 'Cache-Control': 'no-store' } });
  }

  if (parsed.data.action === 'offer') {
    const res = await offerWaitlistSlotAtomically({
      organizationId: auth.session.organizationId,
      waitlistEntryId: parsed.data.waitlistEntryId,
      slotStartIso: parsed.data.slotStartIso,
      slotEndIso: parsed.data.slotEndIso,
    });
    return NextResponse.json(res, { status: res.ok ? 200 : 409, headers: { 'Cache-Control': 'no-store' } });
  }

  if (!isSupabaseAdminConfigured) {
    return NextResponse.json({ ok: false, error: 'Database unavailable.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
  const { data, error } = await supabaseAdmin
    .from('autopilot_waitlist_entries')
    .insert({
      organization_id: auth.session.organizationId,
      customer_name: parsed.data.customerName,
      customer_phone: parsed.data.customerPhone ?? null,
      customer_email: parsed.data.customerEmail ?? null,
      service_name: parsed.data.serviceName,
      preferred_date: parsed.data.preferredDate ?? null,
      priority: parsed.data.priority,
      consent_granted: parsed.data.consentGranted,
      status: 'waiting',
    })
    .select('*')
    .single();
  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }
  return NextResponse.json({ ok: true, data }, { status: 201, headers: { 'Cache-Control': 'no-store' } });
}
