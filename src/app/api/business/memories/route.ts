import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import { isValidUuid } from '@/lib/crm/organizationHelper';
import { enforceEntitlement } from '@/lib/entitlements/enforceEntitlement';
import { apiErrorResponse, internalErrorResponse, zodValidationError } from '@/lib/security/apiError';

const headers = { 'Cache-Control': 'private, no-store' };

const CreateBusinessMemorySchema = z
  .object({
    key: z.string().trim().min(1).max(160),
    value: z.string().trim().min(1).max(4000),
    category: z.string().trim().min(1).max(64).optional().default('general'),
  })
  .strict();

const UpdateBusinessMemorySchema = z
  .object({
    id: z.string().uuid(),
    key: z.string().trim().min(1).max(160).optional(),
    value: z.string().trim().min(1).max(4000).optional(),
    category: z.string().trim().min(1).max(64).optional(),
  })
  .strict()
  .refine((d) => d.key !== undefined || d.value !== undefined || d.category !== undefined, {
    message: 'At least one field is required to update.',
  });

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function scopeQuery(query: any, userId: string, orgId: string): any {
  return isValidUuid(orgId) && orgId !== userId
    ? query.eq('organization_id', orgId)
    : query.eq('user_id', userId).is('organization_id', null);
}

export async function GET(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return apiErrorResponse(
        auth.status,
        auth.status === 403 ? 'FORBIDDEN' : 'UNAUTHORIZED',
        auth.error
      );
    }

    if (!isSupabaseAdminConfigured) {
      return apiErrorResponse(503, 'DATABASE_UNAVAILABLE', 'Business memory storage is unavailable.');
    }

    const userId = auth.session.user.id;
    const orgId = auth.session.organizationId || userId;
    const base = supabaseAdmin
      .from('business_memories')
      .select('id, key, value, category, created_at')
      .order('created_at', { ascending: false })
      .limit(200);

    const { data, error } = await scopeQuery(base, userId, orgId);
    if (error) throw error;

    return NextResponse.json({ success: true, memories: data || [] }, { headers });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to load business memories');
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
    if (!auth.authenticated) {
      return apiErrorResponse(
        auth.status,
        auth.status === 403 ? 'FORBIDDEN' : 'UNAUTHORIZED',
        auth.error
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = CreateBusinessMemorySchema.safeParse(body);
    if (!parsed.success) {
      return zodValidationError(parsed.error, 'Invalid business memory payload');
    }

    const userId = auth.session.user.id;
    const orgId = auth.session.organizationId || userId;

    const entCheck = await enforceEntitlement({
      organizationId: orgId,
      userId,
      category: 'db_writes_per_min',
      requireWriteAccess: true,
    });
    if (!entCheck.allowed) return entCheck.response;

    if (!isSupabaseAdminConfigured) {
      return apiErrorResponse(503, 'DATABASE_UNAVAILABLE', 'Business memory storage is unavailable.');
    }

    const { data, error } = await supabaseAdmin
      .from('business_memories')
      .insert({
        user_id: userId,
        organization_id: isValidUuid(orgId) && orgId !== userId ? orgId : null,
        key: parsed.data.key,
        value: parsed.data.value,
        category: parsed.data.category,
      })
      .select('id, key, value, category, created_at')
      .single();

    if (error || !data) throw error || new Error('Insert failed');

    return NextResponse.json({ success: true, memory: data }, { status: 201, headers });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to save business memory');
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
    if (!auth.authenticated) {
      return apiErrorResponse(
        auth.status,
        auth.status === 403 ? 'FORBIDDEN' : 'UNAUTHORIZED',
        auth.error
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = UpdateBusinessMemorySchema.safeParse(body);
    if (!parsed.success) {
      return zodValidationError(parsed.error, 'Invalid business memory update payload');
    }

    const userId = auth.session.user.id;
    const orgId = auth.session.organizationId || userId;

    const entCheck = await enforceEntitlement({
      organizationId: orgId,
      userId,
      category: 'db_writes_per_min',
      requireWriteAccess: true,
    });
    if (!entCheck.allowed) return entCheck.response;

    if (!isSupabaseAdminConfigured) {
      return apiErrorResponse(503, 'DATABASE_UNAVAILABLE', 'Business memory storage is unavailable.');
    }

    const updates: Record<string, string> = {};
    if (parsed.data.key !== undefined) updates.key = parsed.data.key;
    if (parsed.data.value !== undefined) updates.value = parsed.data.value;
    if (parsed.data.category !== undefined) updates.category = parsed.data.category;

    const base = supabaseAdmin.from('business_memories').update(updates).eq('id', parsed.data.id);
    const { data, error } = await scopeQuery(base, userId, orgId)
      .select('id, key, value, category, created_at')
      .maybeSingle();

    if (error) throw error;
    if (!data) {
      return apiErrorResponse(404, 'NOT_FOUND', 'Business memory not found in active workspace.');
    }

    return NextResponse.json({ success: true, memory: data }, { headers });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to update business memory');
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
    if (!auth.authenticated) {
      return apiErrorResponse(
        auth.status,
        auth.status === 403 ? 'FORBIDDEN' : 'UNAUTHORIZED',
        auth.error
      );
    }

    const id = req.nextUrl.searchParams.get('id');
    if (!id || !z.string().uuid().safeParse(id).success) {
      return apiErrorResponse(400, 'INVALID_ID', 'A valid business memory ID is required.');
    }

    const userId = auth.session.user.id;
    const orgId = auth.session.organizationId || userId;

    const entCheck = await enforceEntitlement({
      organizationId: orgId,
      userId,
      category: 'db_writes_per_min',
      requireWriteAccess: true,
    });
    if (!entCheck.allowed) return entCheck.response;

    if (!isSupabaseAdminConfigured) {
      return apiErrorResponse(503, 'DATABASE_UNAVAILABLE', 'Business memory storage is unavailable.');
    }

    const base = supabaseAdmin.from('business_memories').delete().eq('id', id);
    const { data, error } = await scopeQuery(base, userId, orgId).select('id');
    if (error) throw error;
    if (!data || data.length === 0) {
      return apiErrorResponse(404, 'NOT_FOUND', 'Business memory not found in active workspace.');
    }

    return NextResponse.json({ success: true, deletedId: id }, { headers });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to delete business memory');
  }
}
