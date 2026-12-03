import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { LeadFinderService } from '@/lib/crm/leadFinder';
import { UsageService } from '@/lib/usage';
import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import { isValidUuid } from '@/lib/crm/organizationHelper';
import { extractIdempotencyKey } from '@/lib/idempotency';
import { apiErrorResponse, internalErrorResponse, zodValidationError } from '@/lib/security/apiError';

const FinderSearchSchema = z.object({
  niche: z.string().trim().min(2).max(120),
  city: z.string().trim().min(2).max(120),
  country: z.string().trim().max(120).optional().default(''),
  limit: z.number().int().min(1).max(25).optional().default(12),
  enrichWebsites: z.boolean().optional().default(true),
});

export async function POST(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, 'UNAUTHORIZED', auth.error);
    }

    const body = await req.json().catch(() => null);
    const parsed = FinderSearchSchema.safeParse(body);
    if (!parsed.success) {
      return zodValidationError(parsed.error, 'Invalid lead finder search payload');
    }

    const input = parsed.data;
    const orgId = auth.session.organizationId;

    if (isSupabaseAdminConfigured && isValidUuid(orgId) && isValidUuid(auth.session.user.id)) {
      const plan = await UsageService.resolveUserPlan(auth.session.user.id, orgId);
      const searchLimit = plan.limits.lead_finder_searches ?? 10;
      const idempotencyKey = extractIdempotencyKey(req, body);

      const { data: admission, error: admissionErr } = await supabaseAdmin.rpc('admit_lead_finder_search', {
        p_organization_id: orgId,
        p_owner_id: auth.session.user.id,
        p_expected_plan: plan.id,
        p_monthly_limit: searchLimit,
        p_idempotency_key: idempotencyKey ? `finder:${idempotencyKey}` : null,
      });

      if (!admissionErr) {
        if (admission === 'limit_reached') {
          return apiErrorResponse(
            402,
            'PLAN_LIMIT_REACHED',
            'Monthly Automated Lead Finder search allowance reached for this workspace plan.'
          );
        }
        if (admission === 'plan_changed') {
          return apiErrorResponse(409, 'PLAN_CHANGED', 'Workspace plan changed. Retry the search.');
        }
      }
    }

    const result = await LeadFinderService.searchProspects({
      organizationId: orgId,
      niche: input.niche,
      city: input.city,
      country: input.country,
      limit: input.limit,
      enrichWebsites: input.enrichWebsites,
    });

    return NextResponse.json({
      success: true,
      ...result,
    });
  } catch (err: any) {
    const message = String(err?.message || '');
    if (message.startsWith('PROSPECT_PROVIDER_UNAVAILABLE:')) {
      return apiErrorResponse(503, 'PROSPECT_PROVIDER_UNAVAILABLE', 'The public business directory is temporarily unavailable. Please retry later.');
    }
    if (message.includes('Location lookup unavailable')) {
      return apiErrorResponse(503, 'PROSPECT_PROVIDER_UNAVAILABLE', message);
    }
    return internalErrorResponse(err, 'Lead finder search failed');
  }
}
