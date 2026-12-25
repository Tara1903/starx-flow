import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import { enforceEntitlement } from '@/lib/entitlements/enforceEntitlement';
import { apiErrorResponse, internalErrorResponse, zodValidationError } from '@/lib/security/apiError';

const headers = { 'Cache-Control': 'private, no-store' };

const CreateLogSchema = z.object({
  type: z.enum(['trigger', 'ai_process', 'ai_reply', 'system', 'success', 'warning', 'error', 'info', 'incoming', 'ai']),
  channel: z.string().trim().min(1).max(64),
  message: z.string().trim().min(1).max(1000),
}).strict();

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
    const parsed = CreateLogSchema.safeParse(body);
    if (!parsed.success) {
      return zodValidationError(parsed.error, 'Invalid execution log payload');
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
      return apiErrorResponse(503, 'DATABASE_UNAVAILABLE', 'Execution log storage is unavailable.');
    }

    const { data, error } = await supabaseAdmin
      .from('execution_logs')
      .insert({
        user_id: userId,
        organization_id: auth.session.memberships?.some(m => m.organization_id === orgId) ? orgId : null,
        type: parsed.data.type,
        channel: parsed.data.channel,
        message: parsed.data.message,
      })
      .select('id, timestamp, type, channel, message')
      .single();

    if (error) throw error;

    return NextResponse.json({ success: true, log: data }, { status: 201, headers });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to record execution log');
  }
}
