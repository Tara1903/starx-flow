import { NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import { createDeterministicQuotation } from '@/lib/autopilot/quotationsAndWaitlist';
import { recordImpactEvent } from '@/lib/autopilot/impactEngine';

const createQuoteSchema = z.object({
  title: z.string().min(2).max(160),
  customerName: z.string().min(1).max(120),
  customerContact: z.string().max(120).optional().nullable(),
  currency: z.string().length(3).default('USD'),
  discountPct: z.number().min(0).max(100).default(0),
  taxPct: z.number().min(0).max(50).default(0),
  notes: z.string().max(1000).optional().nullable(),
  missingRequirements: z.array(z.string()).default([]),
  validDays: z.number().int().min(1).max(180).default(14),
  lineItems: z.array(
    z.object({
      description: z.string().min(1).max(200),
      quantity: z.number().positive(),
      unit: z.string().min(1).max(32).default('unit'),
      unitPriceCents: z.number().int().nonnegative(),
    })
  ).min(1).max(50),
});

const patchQuoteSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(['draft', 'awaiting_approval', 'approved', 'sent', 'accepted', 'declined', 'expired']),
});

export async function GET(req: Request) {
  const auth = await authenticateStaffRequest(req);
  if (!auth.authenticated) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status, headers: { 'Cache-Control': 'no-store' } });
  }
  if (!isSupabaseAdminConfigured) {
    return NextResponse.json({ ok: true, data: { quotations: [], unavailable: true } }, { headers: { 'Cache-Control': 'no-store' } });
  }
  const { data, error } = await supabaseAdmin
    .from('autopilot_quotations')
    .select('*')
    .eq('organization_id', auth.session.organizationId)
    .order('created_at', { ascending: false })
    .limit(50);

  return NextResponse.json(
    { ok: true, data: { quotations: error ? [] : data || [], unavailable: Boolean(error) } },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function POST(req: Request) {
  const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
  if (!auth.authenticated) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status, headers: { 'Cache-Control': 'no-store' } });
  }
  const parsed = createQuoteSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: parsed.error.issues[0]?.message || 'Invalid quotation.' }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }
  const res = await createDeterministicQuotation({
    organizationId: auth.session.organizationId,
    ...parsed.data,
    createdBy: auth.session.user.id,
  });
  if (res.ok && res.quotation) {
    await recordImpactEvent({
      organizationId: auth.session.organizationId,
      capabilityId: 'business.quotations.create',
      outcomeType: 'quote_prepared',
      attributionClass: 'potential_opportunity',
      dedupeKey: `quote:${String((res.quotation as { id?: string; quote_number?: string }).id || res.quotation.quote_number)}`,
      potentialValueCents: Number((res.quotation as { total_cents?: number }).total_cents || 0),
      evidenceRef: String(res.quotation.quote_number || ''),
    });
  }
  return NextResponse.json(res, { status: res.ok ? 201 : 400, headers: { 'Cache-Control': 'no-store' } });
}

export async function PATCH(req: Request) {
  const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
  if (!auth.authenticated) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status, headers: { 'Cache-Control': 'no-store' } });
  }
  const parsed = patchQuoteSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Invalid status update.' }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }
  if (!isSupabaseAdminConfigured) {
    return NextResponse.json({ ok: false, error: 'Database unavailable.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
  const { data, error } = await supabaseAdmin
    .from('autopilot_quotations')
    .update({
      status: parsed.data.status,
      approved_by: parsed.data.status === 'approved' ? auth.session.user.id : undefined,
      updated_at: new Date().toISOString(),
    })
    .eq('id', parsed.data.id)
    .eq('organization_id', auth.session.organizationId)
    .select('id, status')
    .maybeSingle();

  if (error || !data) {
    return NextResponse.json({ ok: false, error: 'Quotation not found.' }, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  }
  return NextResponse.json({ ok: true, data }, { headers: { 'Cache-Control': 'no-store' } });
}
