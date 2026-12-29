import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import { isValidUuid } from '@/lib/crm/organizationHelper';
import { enforceEntitlement } from '@/lib/entitlements/enforceEntitlement';
import { apiErrorResponse, internalErrorResponse, zodValidationError } from '@/lib/security/apiError';

const headers = { 'Cache-Control': 'private, no-store' };

const CreateBusinessGoalSchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    description: z.string().trim().max(2000).optional().default(''),
    targetValue: z.number().finite().min(0).max(1_000_000_000),
    currentValue: z.number().finite().min(0).max(1_000_000_000).optional().default(0),
    unit: z.string().trim().min(1).max(40).optional().default('count'),
    targetDate: z.string().datetime({ offset: true }).optional().nullable(),
  })
  .strict();

const UpdateBusinessGoalSchema = z
  .object({
    id: z.string().uuid(),
    title: z.string().trim().min(1).max(200).optional(),
    description: z.string().trim().max(2000).optional(),
    targetValue: z.number().finite().min(0).max(1_000_000_000).optional(),
    currentValue: z.number().finite().min(0).max(1_000_000_000).optional(),
    unit: z.string().trim().min(1).max(40).optional(),
    targetDate: z.string().datetime({ offset: true }).optional().nullable(),
    status: z.enum(['active', 'achieved', 'paused', 'archived']).optional(),
  })
  .strict();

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
      return apiErrorResponse(503, 'DATABASE_UNAVAILABLE', 'Business goals storage is unavailable.');
    }

    const userId = auth.session.user.id;
    const orgId = auth.session.organizationId || userId;
    const base = supabaseAdmin
      .from('business_goals')
      .select('id, title, description, target_value, current_value, unit, target_date, status, created_at')
      .order('created_at', { ascending: false })
      .limit(200);

    const { data, error } = await scopeQuery(base, userId, orgId);
    if (error) throw error;

    return NextResponse.json({ success: true, goals: data || [] }, { headers });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to load business goals');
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
    const parsed = CreateBusinessGoalSchema.safeParse(body);
    if (!parsed.success) {
      return zodValidationError(parsed.error, 'Invalid business goal payload');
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
      return apiErrorResponse(503, 'DATABASE_UNAVAILABLE', 'Business goals storage is unavailable.');
    }

    const { data, error } = await supabaseAdmin
      .from('business_goals')
      .insert({
        user_id: userId,
        organization_id: isValidUuid(orgId) && orgId !== userId ? orgId : null,
        title: parsed.data.title,
        description: parsed.data.description,
        target_value: parsed.data.targetValue,
        current_value: parsed.data.currentValue,
        unit: parsed.data.unit,
        target_date: parsed.data.targetDate ?? null,
        status: 'active',
      })
      .select('id, title, description, target_value, current_value, unit, target_date, status, created_at')
      .single();

    if (error || !data) throw error || new Error('Insert failed');

    return NextResponse.json({ success: true, goal: data }, { status: 201, headers });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to create business goal');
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
    const parsed = UpdateBusinessGoalSchema.safeParse(body);
    if (!parsed.success) {
      return zodValidationError(parsed.error, 'Invalid business goal update payload');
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
      return apiErrorResponse(503, 'DATABASE_UNAVAILABLE', 'Business goals storage is unavailable.');
    }

    const updates: Record<string, unknown> = {};
    if (parsed.data.title !== undefined) updates.title = parsed.data.title;
    if (parsed.data.description !== undefined) updates.description = parsed.data.description;
    if (parsed.data.targetValue !== undefined) updates.target_value = parsed.data.targetValue;
    if (parsed.data.currentValue !== undefined) updates.current_value = parsed.data.currentValue;
    if (parsed.data.unit !== undefined) updates.unit = parsed.data.unit;
    if (parsed.data.targetDate !== undefined) updates.target_date = parsed.data.targetDate;
    if (parsed.data.status !== undefined) updates.status = parsed.data.status;

    if (Object.keys(updates).length === 0) {
      return apiErrorResponse(400, 'EMPTY_UPDATE', 'Provide at least one field to update.');
    }

    const base = supabaseAdmin.from('business_goals').update(updates).eq('id', parsed.data.id);
    const { data, error } = await scopeQuery(base, userId, orgId)
      .select('id, title, description, target_value, current_value, unit, target_date, status, created_at')
      .maybeSingle();

    if (error) throw error;
    if (!data) {
      return apiErrorResponse(404, 'NOT_FOUND', 'Business goal not found in active workspace.');
    }

    return NextResponse.json({ success: true, goal: data }, { headers });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to update business goal');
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
      return apiErrorResponse(400, 'INVALID_ID', 'A valid business goal ID is required.');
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
      return apiErrorResponse(503, 'DATABASE_UNAVAILABLE', 'Business goals storage is unavailable.');
    }

    const base = supabaseAdmin.from('business_goals').delete().eq('id', id);
    const { data, error } = await scopeQuery(base, userId, orgId).select('id');
    if (error) throw error;
    if (!data || data.length === 0) {
      return apiErrorResponse(404, 'NOT_FOUND', 'Business goal not found in active workspace.');
    }

    return NextResponse.json({ success: true, deletedId: id }, { headers });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to delete business goal');
  }
}
