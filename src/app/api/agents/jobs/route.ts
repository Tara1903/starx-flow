import { NextRequest, NextResponse } from 'next/server';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import { apiErrorResponse, internalErrorResponse } from '@/lib/security/apiError';

export async function GET(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) return apiErrorResponse(auth.status, 'UNAUTHORIZED', auth.error);
    if (!isSupabaseAdminConfigured) return apiErrorResponse(503, 'FLEET_UNAVAILABLE', 'Fleet queue unavailable.');
    const canManage = auth.session.role === 'owner' || auth.session.role === 'admin';
    const [{ data, error }, { data: orgRow }] = await Promise.all([
      supabaseAdmin.from('receptionist_jobs')
        .select('id,target_id,status,scheduled_for,attempts,max_attempts,last_error,created_at,updated_at,completed_at,payload')
        .eq('organization_id', auth.session.organizationId).eq('job_type', 'agent_execution')
        .order('created_at', { ascending: false }).limit(50),
      supabaseAdmin.from('organizations')
        .select('settings')
        .eq('id', auth.session.organizationId)
        .maybeSingle(),
    ]);
    if (error) throw error;
    const jobs = (data || []).map((job) => ({
      ...job,
      payload: { message: String(job.payload?.message || '').slice(0, 500) },
    }));
    const settings = (orgRow?.settings || {}) as Record<string, unknown>;
    return NextResponse.json({
      jobs,
      canManage,
      workspaceStopped: settings.aiFleetStopped === true,
      overview: {
        queued: jobs.filter((j) => j.status === 'pending').length,
        scheduled: jobs.filter((j) => j.status === 'pending' && Date.parse(j.scheduled_for) > Date.now()).length,
        running: jobs.filter((j) => j.status === 'processing').length,
        completed: jobs.filter((j) => j.status === 'completed').length,
        failed: jobs.filter((j) => j.status === 'failed').length,
        pendingApprovals: 0,
      },
    }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) { return internalErrorResponse(error, 'Could not load Fleet execution jobs'); }
}
