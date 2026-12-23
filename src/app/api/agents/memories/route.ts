import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import { isValidUuid } from '@/lib/crm/organizationHelper';
import { enforceEntitlement } from '@/lib/entitlements/enforceEntitlement';
import { apiErrorResponse, internalErrorResponse } from '@/lib/security/apiError';

const headers = { 'Cache-Control': 'private, no-store' };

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

    const userId = auth.session.user.id;
    const orgId = auth.session.organizationId || userId;
    const leadId = req.nextUrl.searchParams.get('leadId');
    if (leadId && !z.string().uuid().safeParse(leadId).success) {
      return apiErrorResponse(400, 'INVALID_ID', 'Invalid lead ID.');
    }

    const entCheck = await enforceEntitlement({
      organizationId: orgId,
      userId,
      category: 'db_writes_per_min',
      requireWriteAccess: true,
    });
    if (!entCheck.allowed) return entCheck.response;

    if (!isSupabaseAdminConfigured) {
      return apiErrorResponse(503, 'DATABASE_UNAVAILABLE', 'Agent memory storage is unavailable.');
    }

    let query = supabaseAdmin.from('agent_memories').delete();
    if (isValidUuid(orgId) && orgId !== userId) {
      query = query.eq('organization_id', orgId);
    } else {
      query = query.eq('user_id', userId).is('organization_id', null);
    }
    if (leadId) {
      query = query.eq('lead_id', leadId);
    }

    const { data, error } = await query.select('id');
    if (error) throw error;

    return NextResponse.json(
      { success: true, cleared: Array.isArray(data) ? data.length : 0 },
      { headers }
    );
  } catch (err) {
    return internalErrorResponse(err, 'Failed to clear agent memories');
  }
}
