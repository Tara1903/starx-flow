import { z } from 'zod';
import { getPlanById } from '@/lib/plans';
import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import { isValidUuid } from './organizationHelper';
import { LeadFinderService } from './leadFinder';

export const FinderSearchSchema = z.object({
  niche: z.string().trim().min(2).max(120),
  city: z.string().trim().min(2).max(120),
  country: z.string().trim().max(120).optional().default(''),
  limit: z.number().int().min(1).max(25).optional().default(12),
  enrichWebsites: z.boolean().optional().default(true),
});

export class FinderSearchError extends Error {
  constructor(message: string, readonly status: 402 | 403 | 409 | 503, readonly code: string) {
    super(message);
  }
}

export async function executeFinderSearch(
  input: z.infer<typeof FinderSearchSchema>,
  organizationId: string,
  userId: string,
  key?: string,
  allowJobRetry = false,
) {
  if (!isSupabaseAdminConfigured || !isValidUuid(organizationId) || !isValidUuid(userId)) {
    throw new FinderSearchError('Lead Finder quota verification is unavailable.', 503, 'QUOTA_UNAVAILABLE');
  }
  const workspace = await supabaseAdmin.from('organizations').select('plan').eq('id', organizationId).maybeSingle();
  if (workspace.error || !workspace.data) {
    throw new FinderSearchError('The selected workspace could not be verified.', 503, 'QUOTA_UNAVAILABLE');
  }
  const plan = getPlanById(workspace.data.plan);
  const { data, error } = await supabaseAdmin.rpc('admit_lead_finder_search', {
    p_organization_id: organizationId,
    p_owner_id: userId,
    p_expected_plan: workspace.data.plan ?? null,
    p_monthly_limit: plan.limits.lead_finder_searches ?? 10,
    p_idempotency_key: key || null,
  });
  if (data === 'limit_reached') throw new FinderSearchError('Monthly Lead Finder search allowance reached for this workspace.', 402, 'PLAN_LIMIT_REACHED');
  if (data === 'plan_changed') throw new FinderSearchError('Workspace plan changed. Retry the search.', 409, 'PLAN_CHANGED');
  if (data === 'forbidden') throw new FinderSearchError('You no longer belong to this workspace.', 403, 'WORKSPACE_REQUIRED');
  if (data === 'duplicate' && !allowJobRetry) throw new FinderSearchError('This discovery request has already been submitted.', 409, 'DUPLICATE_REQUEST');
  if (error || (data !== 'admitted' && !(data === 'duplicate' && allowJobRetry))) {
    throw new FinderSearchError('Lead Finder quota verification is unavailable.', 503, 'QUOTA_UNAVAILABLE');
  }
  return LeadFinderService.searchProspects({ ...input, organizationId });
}
