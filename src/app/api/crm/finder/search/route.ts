import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { executeFinderSearch, FinderSearchError, FinderSearchSchema } from '@/lib/crm/finderSearch';
import { ReceptionistJobScheduler } from '@/lib/jobs/receptionistJobScheduler';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import { extractIdempotencyKey } from '@/lib/idempotency';
import { apiErrorResponse, internalErrorResponse, zodValidationError } from '@/lib/security/apiError';
import { guardRestrictedSalesAccess } from '@/lib/sales/capabilityProfile';

const RequestSchema = FinderSearchSchema.extend({ scheduledFor: z.iso.datetime({ offset: true }).optional() });

async function authenticateWorkspace(req: NextRequest) {
  const auth = await authenticateStaffRequest(req);
  if (!auth.authenticated) return { error: apiErrorResponse(auth.status, 'UNAUTHORIZED', auth.error) };
  const { organizationId, user, memberships } = auth.session;
  if (!memberships?.some((membership) => membership.organization_id === organizationId)) {
    return { error: apiErrorResponse(403, 'WORKSPACE_REQUIRED', 'Select a workspace to use Lead Finder.') };
  }
  return { organizationId, userId: user.id, session: auth.session };
}

export async function GET(req: NextRequest) {
  try {
    const auth = await authenticateWorkspace(req);
    if (auth.error) return auth.error;
    const salesGuard = await guardRestrictedSalesAccess(req, auth.session!, 'routine_crm');
    if (salesGuard) return salesGuard;
    const jobId = req.nextUrl.searchParams.get('job');
    let query = supabaseAdmin.from('receptionist_jobs')
      .select(jobId ? 'id,status,scheduled_for,last_error,payload' : 'id,status,scheduled_for,last_error')
      .eq('organization_id', auth.organizationId).eq('job_type', 'lead_discovery');
    if (jobId) {
      if (!z.uuid().safeParse(jobId).success) return apiErrorResponse(400, 'INVALID_JOB_ID', 'Invalid Lead Finder job.');
      query = query.eq('id', jobId);
    }
    const jobs = await query.order('created_at', { ascending: false }).limit(jobId ? 1 : 15);
    if (jobs.error) throw jobs.error;
    return NextResponse.json({ jobs: jobs.data });
  } catch (err) {
    return internalErrorResponse(err, 'Could not load scheduled searches');
  }
}

export const maxDuration = 45;

export async function POST(req: NextRequest) {
  try {
    const auth = await authenticateWorkspace(req);
    if (auth.error) return auth.error;
    const salesGuard = await guardRestrictedSalesAccess(req, auth.session!, 'routine_crm');
    if (salesGuard) return salesGuard;
    const body = await req.json().catch(() => null);
    const parsed = RequestSchema.safeParse(body);
    if (!parsed.success) return zodValidationError(parsed.error, 'Invalid Lead Finder search');

    const { scheduledFor, ...input } = parsed.data;
    const idempotencyKey = extractIdempotencyKey(req, body);
    if (scheduledFor) {
      if (!isSupabaseAdminConfigured) return apiErrorResponse(503, 'QUEUE_UNAVAILABLE', 'Scheduled searches are unavailable.');
      const { data: pending, error: pendingError } = await supabaseAdmin.from('receptionist_jobs').select('id')
        .eq('organization_id', auth.organizationId).eq('job_type', 'lead_discovery')
        .in('status', ['pending', 'processing']).limit(1).maybeSingle();
      if (pendingError) throw pendingError;
      if (pending) return apiErrorResponse(409, 'SEARCH_ALREADY_QUEUED', 'This workspace already has a queued search.');
      if (Date.parse(scheduledFor) < Date.now() - 60_000) {
        return apiErrorResponse(400, 'INVALID_SCHEDULE', 'Choose a future time to schedule a search.');
      }
      const scheduled = await ReceptionistJobScheduler.scheduleJob({
        organizationId: auth.organizationId, jobType: 'lead_discovery', targetId: auth.userId,
        channel: 'web', recipient: auth.userId, payload: { ...input, requestedBy: auth.userId },
        scheduledFor, idempotencyKey: `finder-job:${idempotencyKey || randomUUID()}`,
      });
      if (!scheduled.success) return apiErrorResponse(409, 'QUEUE_UNAVAILABLE', 'A search is already queued for this workspace, or scheduling is unavailable.');
      return NextResponse.json({ success: true, job: { id: scheduled.job.id, status: scheduled.job.status } }, { status: 202 });
    }

    const result = await executeFinderSearch(input, auth.organizationId, auth.userId, idempotencyKey ? `finder:${idempotencyKey}` : undefined);
    return NextResponse.json({ success: true, ...result });
  } catch (err) {
    if (err instanceof FinderSearchError) return apiErrorResponse(err.status, err.code, err.message);
    if (err instanceof Error && err.message.startsWith('PROSPECT_PROVIDER_UNAVAILABLE:')) {
      return apiErrorResponse(503, 'PROSPECT_PROVIDER_UNAVAILABLE', 'The public business directory is temporarily unavailable. Please retry later.');
    }
    return internalErrorResponse(err, 'Lead Finder search failed');
  }
}
