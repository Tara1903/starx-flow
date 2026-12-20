import { NextRequest } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { commandError, commandOk, verifyCommandPermission } from '@/lib/command/auth';
import { recordCommandAudit } from '@/lib/command/audit';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(req: NextRequest) {
  const auth = await verifyCommandPermission(req, 'commercial.read', { auditDenied: false });
  if (!auth.ok) return auth.res;
  const { actor } = auth;

  const { data, error } = await supabaseAdmin
    .from('commercial_offers')
    .select('id, code, name, offer_type, discount_type, discount_value, max_redemptions, current_redemptions, status, starts_at, ends_at, eligible_plans, notes, created_at')
    .order('created_at', { ascending: false })
    .limit(100);

  if (error) {
    return commandOk({ offers: [], unavailable: true }, { correlationId: actor.correlationId, freshness: 'unavailable' });
  }
  return commandOk({ offers: data || [], unavailable: false }, { correlationId: actor.correlationId, freshness: 'realtime' });
}

export async function POST(req: NextRequest) {
  const auth = await verifyCommandPermission(req, 'offers.approve');
  if (!auth.ok) return auth.res;
  const { actor } = auth;

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const code = typeof body?.code === 'string' ? body.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '') : '';
  const name = typeof body?.name === 'string' ? body.name.trim().slice(0, 120) : '';
  const offerType = typeof body?.offerType === 'string' ? body.offerType : 'promo';
  const discountType = body?.discountType === 'fixed_cents' ? 'fixed_cents' : 'percent';
  const discountValue = Number(body?.discountValue);
  const maxRedemptions = body?.maxRedemptions ? Number(body.maxRedemptions) : null;
  const notes = typeof body?.notes === 'string' ? body.notes.trim().slice(0, 500) : null;

  if (!code || code.length < 3 || !name || !Number.isFinite(discountValue) || discountValue <= 0) {
    return commandError(400, 'INVALID_OFFER', 'Provide code (min 3 chars), name, and positive discountValue.', actor.correlationId);
  }
  if (discountType === 'percent' && discountValue > 100) {
    return commandError(400, 'INVALID_DISCOUNT', 'Percentage discount cannot exceed 100%.', actor.correlationId);
  }

  const { data, error } = await supabaseAdmin
    .from('commercial_offers')
    .insert({
      code,
      name,
      offer_type: ['promo', 'founding100', 'campaign', 'partner'].includes(offerType) ? offerType : 'promo',
      discount_type: discountType,
      discount_value: Math.round(discountValue),
      max_redemptions: maxRedemptions && Number.isInteger(maxRedemptions) && maxRedemptions > 0 ? maxRedemptions : null,
      status: 'draft',
      notes,
      created_by: actor.userId,
    })
    .select('id, code, name, offer_type, discount_type, discount_value, max_redemptions, status, created_at')
    .single();

  if (error) {
    return commandError(error.code === '23505' ? 409 : 500, 'OFFER_CREATE_FAILED', 'Could not create offer.', actor.correlationId);
  }

  await recordCommandAudit({
    actorUserId: actor.userId,
    actorType: 'human',
    actorRoles: actor.roles,
    action: 'commercial.offer.created',
    targetType: 'commercial_offer',
    targetId: data.id,
    outcome: 'succeeded',
    after: data,
    correlationId: actor.correlationId,
  });

  return commandOk({ offer: data }, { correlationId: actor.correlationId });
}

export async function PATCH(req: NextRequest) {
  const auth = await verifyCommandPermission(req, 'offers.suspend', { stepUpScope: 'commercial.offer_status' });
  if (!auth.ok) return auth.res;
  const { actor } = auth;

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const id = typeof body?.id === 'string' ? body.id.trim() : '';
  const status = typeof body?.status === 'string' ? body.status.trim() : '';
  if (!UUID_RE.test(id) || !['draft', 'active', 'paused', 'expired'].includes(status)) {
    return commandError(400, 'INVALID_OFFER_UPDATE', 'Valid offer id and status required.', actor.correlationId);
  }

  const { data, error } = await supabaseAdmin
    .from('commercial_offers')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select('id, code, status')
    .maybeSingle();

  if (error || !data) {
    return commandError(error ? 500 : 404, 'OFFER_UPDATE_FAILED', 'Offer not found or update failed.', actor.correlationId);
  }

  await recordCommandAudit({
    actorUserId: actor.userId,
    actorType: 'human',
    actorRoles: actor.roles,
    action: `commercial.offer.status_${status}`,
    targetType: 'commercial_offer',
    targetId: id,
    outcome: 'succeeded',
    after: data,
    correlationId: actor.correlationId,
  });

  return commandOk({ offer: data }, { correlationId: actor.correlationId });
}
