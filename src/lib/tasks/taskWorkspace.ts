import { lookupExistingOrganizationId, isValidUuid } from '@/lib/crm/organizationHelper';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

/** Resolve a task workspace only when the task creator is still a member. */
export async function resolveTaskWorkspace(userId: string, preferredOrganizationId?: string | null): Promise<string | null> {
  if (!isValidUuid(userId)) return null;
  const organizationId = await lookupExistingOrganizationId(userId, preferredOrganizationId);
  if (!organizationId) return null;
  const { data, error } = await supabaseAdmin.from('organization_members')
    .select('user_id')
    .eq('organization_id', organizationId)
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw new Error('Could not verify task workspace membership.');
  return data ? organizationId : null;
}
