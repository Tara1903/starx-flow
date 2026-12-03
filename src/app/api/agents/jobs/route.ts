import { NextRequest, NextResponse } from 'next/server';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import { apiErrorResponse, internalErrorResponse } from '@/lib/security/apiError';

export async function GET(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) return apiErrorResponse(auth.status, 'UNAUTHORIZED', auth.error);
    if (!isSupabaseAdminConfigured) return apiErrorResponse(503, 'FLEET_UNAVAILABLE', 'Fleet queue unavailable.');
    const { data, error } = await supabaseAdmin.from('receptionist_jobs')
      .select('id,target_id,status,scheduled_for,attempts,max_attempts,last_error,created_at,updated_at,completed_at,payload')
      .eq('organization_id', auth.session.organizationId).eq('job_type', 'agent_execution')
      .order('created_at', { ascending: false }).limit(50);
    if (error) throw error;
    return NextResponse.json({ jobs: (data || []).map((job) => ({ ...job, payload: { message: String(job.payload?.message || '').slice(0, 500) } })) }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) { return internalErrorResponse(error, 'Could not load Fleet execution jobs'); }
}
