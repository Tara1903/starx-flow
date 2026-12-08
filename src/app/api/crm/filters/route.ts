import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import { isValidUuid, newUuid } from '@/lib/crm/organizationHelper';
import { apiErrorResponse, internalErrorResponse, zodValidationError } from '@/lib/security/apiError';

const FilterConfigSchema = z
  .object({
    search: z.string().max(120).optional(),
    status: z.string().max(40).optional(),
    source: z.string().max(40).optional(),
    ownerId: z.string().max(60).optional(),
    segment: z.enum(['all', 'high_fit', 'contactable', 'active_pipeline', 'opted_in']).optional(),
    industryCategory: z.string().max(80).optional(),
    staleMode: z.enum(['all', 'stale', 'overdue', 'active', 'snoozed', 'opted_out']).optional(),
    sortBy: z.enum(['newest', 'score', 'deal_value', 'stale_days']).optional(),
  })
  .strict();

const CreateSavedFilterSchema = z
  .object({
    name: z.string().trim().min(2).max(80),
    scope: z.enum(['personal', 'shared']).default('personal'),
    filterConfig: FilterConfigSchema,
    isDefault: z.boolean().optional().default(false),
  })
  .strict();

const inMemoryFilters = new Map<string, any>();

export async function GET(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, 'UNAUTHORIZED', auth.error);
    }

    const orgId = auth.session.organizationId || auth.session.user.id;
    const userId = auth.session.user.id;

    if (isSupabaseAdminConfigured && isValidUuid(orgId)) {
      const { data, error } = await supabaseAdmin
        .from('crm_saved_filters')
        .select('*')
        .eq('organization_id', orgId)
        .or(`scope.eq.shared,created_by.eq.${userId}`)
        .order('created_at', { ascending: false })
        .limit(50);

      if (!error && Array.isArray(data)) {
        return NextResponse.json({
          success: true,
          filters: data.map((row: any) => ({
            id: String(row.id),
            organizationId: String(row.organization_id),
            createdBy: String(row.created_by),
            name: String(row.name),
            scope: row.scope === 'shared' ? 'shared' : 'personal',
            filterConfig: row.filter_config || {},
            isDefault: Boolean(row.is_default),
            createdAt: String(row.created_at),
          })),
        });
      }
    }

    const memList = Array.from(inMemoryFilters.values()).filter(
      (f) => f.organizationId === orgId && (f.scope === 'shared' || f.createdBy === userId)
    );
    return NextResponse.json({ success: true, filters: memList });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to load CRM saved filters');
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, 'UNAUTHORIZED', auth.error);
    }

    const body = await req.json().catch(() => null);
    const parsed = CreateSavedFilterSchema.safeParse(body);
    if (!parsed.success) {
      return zodValidationError(parsed.error, 'Invalid saved filter payload');
    }

    const orgId = auth.session.organizationId || auth.session.user.id;
    const userId = auth.session.user.id;

    // Only admins/owners create shared workspace views to prevent team clutter
    if (parsed.data.scope === 'shared' && auth.session.role === 'agent') {
      return apiErrorResponse(403, 'FORBIDDEN', 'Only workspace owners or admins can create shared team filters.');
    }

    if (isSupabaseAdminConfigured && isValidUuid(orgId) && isValidUuid(userId)) {
      const { data, error } = await supabaseAdmin
        .from('crm_saved_filters')
        .insert({
          organization_id: orgId,
          created_by: userId,
          name: parsed.data.name,
          scope: parsed.data.scope,
          filter_config: parsed.data.filterConfig,
          is_default: parsed.data.isDefault,
        })
        .select('*')
        .single();

      if (!error && data) {
        return NextResponse.json(
          {
            success: true,
            filter: {
              id: String(data.id),
              organizationId: String(data.organization_id),
              createdBy: String(data.created_by),
              name: String(data.name),
              scope: data.scope === 'shared' ? 'shared' : 'personal',
              filterConfig: data.filter_config || {},
              isDefault: Boolean(data.is_default),
              createdAt: String(data.created_at),
            },
          },
          { status: 201 }
        );
      }
    }

    const mem = {
      id: newUuid(),
      organizationId: orgId,
      createdBy: userId,
      name: parsed.data.name,
      scope: parsed.data.scope,
      filterConfig: parsed.data.filterConfig,
      isDefault: parsed.data.isDefault,
      createdAt: new Date().toISOString(),
    };
    inMemoryFilters.set(mem.id, mem);
    return NextResponse.json({ success: true, filter: mem }, { status: 201 });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to save CRM filter');
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, 'UNAUTHORIZED', auth.error);
    }

    const id = req.nextUrl.searchParams.get('id');
    if (!id) return apiErrorResponse(400, 'INVALID_ID', 'Filter id is required');

    const orgId = auth.session.organizationId || auth.session.user.id;
    const userId = auth.session.user.id;

    if (isSupabaseAdminConfigured && isValidUuid(orgId) && isValidUuid(id)) {
      let query = supabaseAdmin
        .from('crm_saved_filters')
        .delete()
        .eq('id', id)
        .eq('organization_id', orgId);
      if (auth.session.role === 'agent') {
        query = query.eq('created_by', userId);
      }
      const { data, error } = await query.select('id');
      if (error) throw error;
      if (!Array.isArray(data) || data.length === 0) {
        return apiErrorResponse(404, 'NOT_FOUND', 'Saved filter not found or cannot be deleted');
      }
      return NextResponse.json({ success: true, id });
    }

    const existing = inMemoryFilters.get(id);
    if (!existing || existing.organizationId !== orgId) {
      return apiErrorResponse(404, 'NOT_FOUND', 'Saved filter not found');
    }
    if (auth.session.role === 'agent' && existing.createdBy !== userId) {
      return apiErrorResponse(403, 'FORBIDDEN', 'Cannot delete another team member’s filter');
    }
    inMemoryFilters.delete(id);
    return NextResponse.json({ success: true, id });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to delete saved filter');
  }
}
