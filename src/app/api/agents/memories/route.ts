import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import { isValidUuid } from '@/lib/crm/organizationHelper';
import { enforceEntitlement } from '@/lib/entitlements/enforceEntitlement';
import { apiErrorResponse, internalErrorResponse, zodValidationError } from '@/lib/security/apiError';

const headers = { 'Cache-Control': 'private, no-store' };

const UpsertAgentMemorySchema = z
  .object({
    leadId: z.string().uuid().optional().nullable(),
    key: z.string().trim().min(1).max(160),
    value: z.string().trim().min(1).max(4000),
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

    const leadId = req.nextUrl.searchParams.get('leadId');
    if (leadId && !z.string().uuid().safeParse(leadId).success) {
      return apiErrorResponse(400, 'INVALID_ID', 'Invalid lead ID.');
    }

    if (!isSupabaseAdminConfigured) {
      return apiErrorResponse(503, 'DATABASE_UNAVAILABLE', 'Agent memory storage is unavailable.');
    }

    const userId = auth.session.user.id;
    const orgId = auth.session.organizationId || userId;

    let query = scopeQuery(
      supabaseAdmin
        .from('agent_memories')
        .select('id, lead_id, key, value, created_at')
        .order('created_at', { ascending: false })
        .limit(200),
      userId,
      orgId
    );
    if (leadId) {
      query = query.eq('lead_id', leadId);
    }

    const { data, error } = await query;
    if (error) throw error;

    return NextResponse.json({ success: true, memories: data || [] }, { headers });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to load agent memories');
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return apiErrorResponse(
        auth.status,
        auth.status === 403 ? 'FORBIDDEN' : 'UNAUTHORIZED',
        auth.error
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = UpsertAgentMemorySchema.safeParse(body);
    if (!parsed.success) {
      return zodValidationError(parsed.error, 'Invalid agent memory payload');
    }

    const userId = auth.session.user.id;
    const orgId = auth.session.organizationId || userId;
    const scopedOrgId = isValidUuid(orgId) && orgId !== userId ? orgId : null;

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

    const leadId = parsed.data.leadId ?? null;
    if (leadId) {
      let leadQuery = supabaseAdmin.from('leads').select('id').eq('id', leadId);
      leadQuery = scopedOrgId
        ? leadQuery.eq('organization_id', scopedOrgId)
        : leadQuery.eq('user_id', userId).is('organization_id', null);
      const { data: leadRow, error: leadErr } = await leadQuery.maybeSingle();
      if (leadErr) throw leadErr;
      if (!leadRow) {
        return apiErrorResponse(404, 'LEAD_NOT_FOUND', 'Lead not found in active workspace.');
      }
    }

    let lookup = scopeQuery(
      supabaseAdmin.from('agent_memories').select('id').eq('key', parsed.data.key),
      userId,
      orgId
    );
    lookup = leadId ? lookup.eq('lead_id', leadId) : lookup.is('lead_id', null);
    const { data: existing, error: existingErr } = await lookup.limit(1).maybeSingle();
    if (existingErr) throw existingErr;

    if (existing?.id) {
      const { data: updated, error: updateErr } = await scopeQuery(
        supabaseAdmin
          .from('agent_memories')
          .update({ value: parsed.data.value })
          .eq('id', existing.id),
        userId,
        orgId
      )
        .select('id, lead_id, key, value, created_at')
        .single();
      if (updateErr || !updated) throw updateErr || new Error('Update failed');
      return NextResponse.json({ success: true, memory: updated }, { headers });
    }

    const { data: inserted, error: insertErr } = await supabaseAdmin
      .from('agent_memories')
      .insert({
        user_id: userId,
        organization_id: scopedOrgId,
        lead_id: leadId,
        key: parsed.data.key,
        value: parsed.data.value,
      })
      .select('id, lead_id, key, value, created_at')
      .single();

    if (insertErr || !inserted) throw insertErr || new Error('Insert failed');

    return NextResponse.json({ success: true, memory: inserted }, { status: 201, headers });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to save agent memory');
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

    let query = scopeQuery(supabaseAdmin.from('agent_memories').delete(), userId, orgId);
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
