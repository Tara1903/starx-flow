import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import { apiErrorResponse, internalErrorResponse, zodValidationError } from '@/lib/security/apiError';
import { queueAndroidAlert } from '@/lib/mobile/androidPushDelivery';
import {
  canonicalPayloadDigest, extractIdempotencyKey, IdempotencyConflictError, runWithIdempotency,
} from '@/lib/idempotency';
import { enforceEntitlement } from '@/lib/entitlements/enforceEntitlement';

const CreateOrder = z.object({
  customerName: z.string().trim().min(1).max(180),
  customerPhone: z.string().trim().max(50).optional(),
  customerEmail: z.email().max(180).optional(),
  currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/).optional(),
  items: z.array(z.object({
    name: z.string().trim().min(1).max(180),
    quantity: z.number().int().min(1).max(999),
    price: z.number().finite().min(0).max(1000000),
  }).strict()).min(1).max(100),
}).strict();
const PatchOrder = z.object({
  orderId: z.uuid(),
  status: z.enum(['pending', 'processing', 'completed', 'cancelled']),
}).strict();
const noStore = { 'Cache-Control': 'private, no-store' };

function orderScope(session: Extract<Awaited<ReturnType<typeof authenticateStaffRequest>>, { authenticated: true }>['session']) {
  const workspace = session.memberships?.some(m => m.organization_id === session.organizationId) ?? false;
  return { userId: session.user.id, organizationId: workspace ? session.organizationId : null };
}

export async function GET(req: NextRequest) {
  const auth = await authenticateStaffRequest(req);
  if (!auth.authenticated) return apiErrorResponse(auth.status, 'ORDER_ACCESS_DENIED', auth.error);
  if (!isSupabaseAdminConfigured) return apiErrorResponse(503, 'ORDERS_UNAVAILABLE', 'Order storage is unavailable.');
  const pageResult = z.coerce.number().int().min(1).max(10000).safeParse(req.nextUrl.searchParams.get('page') ?? '1');
  if (!pageResult.success) return apiErrorResponse(422, 'ORDER_PAGE_INVALID', 'Invalid order page.');
  const { userId, organizationId } = orderScope(auth.session);
  const entCheck = await enforceEntitlement({
    organizationId: organizationId ?? userId,
    userId,
    category: 'api_requests_per_min',
    requireWriteAccess: false,
  });
  if (!entCheck.allowed) return entCheck.response;
  const page = pageResult.data;
  const pageSize = 100;
  const query = supabaseAdmin.from('orders').select('*', { count: 'exact' });
  const { data, count, error } = await (organizationId
    ? query.eq('organization_id', organizationId)
    : query.is('organization_id', null).eq('user_id', userId))
    .order('created_at', { ascending: false })
    .range((page - 1) * pageSize, page * pageSize - 1);
  if (error) return internalErrorResponse(error, 'Could not load workspace orders');
  return NextResponse.json({
    orders: data ?? [], organizationId: organizationId ?? userId, total: count ?? 0,
    nextPage: page * pageSize < (count ?? 0) ? page + 1 : null,
  }, { headers: noStore });
}

export async function POST(req: NextRequest) {
  const auth = await authenticateStaffRequest(req);
  if (!auth.authenticated) return apiErrorResponse(auth.status, 'ORDER_ACCESS_DENIED', auth.error);
  if (!isSupabaseAdminConfigured) return apiErrorResponse(503, 'ORDERS_UNAVAILABLE', 'Order storage is unavailable.');
  const parsed = CreateOrder.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return zodValidationError(parsed.error, 'Invalid order');
  const { userId, organizationId } = orderScope(auth.session);
  const entCheck = await enforceEntitlement({
    organizationId: organizationId ?? userId,
    userId,
    category: 'db_writes_per_min',
    requireWriteAccess: true,
  });
  if (!entCheck.allowed) return entCheck.response;
  const rawKey = extractIdempotencyKey(req);
  const scopedKey = rawKey ? `order:${organizationId ?? userId}:${userId}:${rawKey}` : null;
  const totalCents = parsed.data.items.reduce((sum, item) => sum + Math.round(item.price * 100) * item.quantity, 0);
  if (!Number.isSafeInteger(totalCents) || totalCents > 100000000000) {
    return apiErrorResponse(422, 'ORDER_TOTAL_INVALID', 'Order total is too large.');
  }
  const totalAmount = totalCents / 100;

  try {
    const { result, deduplicated } = await runWithIdempotency(scopedKey, async () => {
      const { data, error } = await supabaseAdmin.from('orders').insert({
        user_id: userId,
        organization_id: organizationId,
        order_number: `SX-${crypto.randomUUID().slice(0, 10).toUpperCase()}`,
        customer_name: parsed.data.customerName,
        customer_phone: parsed.data.customerPhone || null,
        customer_email: parsed.data.customerEmail || null,
        items: parsed.data.items,
        total_amount: totalAmount,
        currency: parsed.data.currency || 'EUR',
        status: 'pending',
        payment_status: 'unpaid',
        idempotency_key: scopedKey,
      }).select('*').single();
      if (error?.code === '23505' && scopedKey) {
        const query = supabaseAdmin.from('orders').select('*').eq('user_id', userId).eq('idempotency_key', scopedKey);
        const { data: existing, error: lookupError } = await (organizationId
          ? query.eq('organization_id', organizationId)
          : query.is('organization_id', null)).maybeSingle();
        if (lookupError) throw lookupError;
        if (existing) {
          const same = existing.customer_name === parsed.data.customerName &&
            existing.customer_phone === (parsed.data.customerPhone || null) &&
            existing.customer_email === (parsed.data.customerEmail || null) &&
            Number(existing.total_amount) === totalAmount &&
            canonicalPayloadDigest(existing.items) === canonicalPayloadDigest(parsed.data.items);
          if (!same) throw new IdempotencyConflictError();
          return { order: existing, dbDeduplicated: true };
        }
      }
      if (error || !data) throw error || new Error('Order was not saved.');
      return { order: data, dbDeduplicated: false };
    }, { requestDigest: scopedKey ? canonicalPayloadDigest(parsed.data) : null });
    if (!deduplicated && !result.dbDeduplicated && organizationId && result.order?.id) {
      await queueAndroidAlert({
        organizationId,
        entityId: result.order.id,
        eventId: `order-created:${result.order.id}`,
        eventType: 'order_update',
      }).catch(() => {});
    }
    return NextResponse.json({ order: result.order, deduplicated: deduplicated || result.dbDeduplicated },
      { status: deduplicated || result.dbDeduplicated ? 200 : 201, headers: noStore });
  } catch (error) {
    if (error instanceof IdempotencyConflictError) return apiErrorResponse(409, error.code, error.message);
    return internalErrorResponse(error, 'Could not create order');
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await authenticateStaffRequest(req);
  if (!auth.authenticated) return apiErrorResponse(auth.status, 'ORDER_ACCESS_DENIED', auth.error);
  if (!isSupabaseAdminConfigured) return apiErrorResponse(503, 'ORDERS_UNAVAILABLE', 'Order storage is unavailable.');
  const parsed = PatchOrder.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return zodValidationError(parsed.error, 'Only fulfillment status can be changed here');
  const { userId, organizationId } = orderScope(auth.session);
  const entCheck = await enforceEntitlement({
    organizationId: organizationId ?? userId,
    userId,
    category: 'db_writes_per_min',
    requireWriteAccess: true,
  });
  if (!entCheck.allowed) return entCheck.response;
  const query = supabaseAdmin.from('orders').update({
    status: parsed.data.status,
    updated_at: new Date().toISOString(),
  }).eq('id', parsed.data.orderId);
  const { data, error } = await (organizationId
    ? query.eq('organization_id', organizationId)
    : query.is('organization_id', null).eq('user_id', userId)).select('*').maybeSingle();
  if (error) return internalErrorResponse(error, 'Could not update order');
  if (!data) return apiErrorResponse(404, 'ORDER_NOT_FOUND', 'Order not found in this workspace.');
  if (organizationId) {
    await queueAndroidAlert({
      organizationId,
      entityId: parsed.data.orderId,
      eventId: `order-status:${parsed.data.orderId}:${parsed.data.status}`,
      eventType: 'order_update',
    }).catch(() => {});
  }
  return NextResponse.json({ order: data }, { headers: noStore });
}
