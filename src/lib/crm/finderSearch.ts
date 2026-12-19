import { z } from 'zod';
import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import { UsageService } from '../usage/usageService';
import { loadOrganizationEntitlements } from '../entitlements/enforceEntitlement';
import { isValidUuid } from './organizationHelper';
import { LeadFinderService } from './leadFinder';
import { aiTurnReceipt, executeBilledAiTurn } from '../usage/aiTurnLifecycle';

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
  let expectedPlan: string;
  let monthlyLimit: number;
  try {
    const effective = await loadOrganizationEntitlements(organizationId, { requireConfirmedRead: true });
    if (effective.isReadOnly) throw new FinderSearchError('Workspace subscription is read-only.', 403, 'READ_ONLY_MODE');
    const { plan, expectedPlan: rawPlan } = await UsageService.resolveOrganizationPlanForAdmission(organizationId, true);
    expectedPlan = rawPlan;
    monthlyLimit = plan.limits.lead_finder_searches ?? 10;
  } catch (error) {
    if (error instanceof FinderSearchError) throw error;
    throw new FinderSearchError('The selected workspace could not be verified.', 503, 'QUOTA_UNAVAILABLE');
  }
  const receipt = aiTurnReceipt(organizationId, userId);
  const { data, error } = await supabaseAdmin.rpc('admit_lead_finder_search', {
    p_organization_id: organizationId,
    p_owner_id: userId,
    p_expected_plan: expectedPlan,
    p_monthly_limit: monthlyLimit,
    p_idempotency_key: key || null,
    p_operation_id: receipt.operationId,
  });
  if (data === 'limit_reached') throw new FinderSearchError('Monthly Lead Finder search allowance reached for this workspace.', 402, 'PLAN_LIMIT_REACHED');
  if (data === 'plan_changed') throw new FinderSearchError('Workspace plan changed. Retry the search.', 409, 'PLAN_CHANGED');
  if (data === 'forbidden') throw new FinderSearchError('You no longer belong to this workspace.', 403, 'WORKSPACE_REQUIRED');
  if (data === 'duplicate') throw new FinderSearchError(allowJobRetry ? 'The previous discovery attempt requires reconciliation before retry.' : 'This discovery request has already been submitted.', 409, 'DUPLICATE_REQUEST');
  if (error || data !== 'admitted') {
    throw new FinderSearchError('Lead Finder quota verification is unavailable.', 503, 'QUOTA_UNAVAILABLE');
  }
  return executeBilledAiTurn(receipt, () => LeadFinderService.searchProspects({ ...input, organizationId }),
    () => 'completed', true);
}
