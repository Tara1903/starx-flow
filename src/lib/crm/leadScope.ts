import { supabaseAdmin } from '@/lib/supabaseAdmin';

/** Keep legacy personal contacts visible only inside their creator's personal workspace. */
export function leadWorkspaceFilter(organizationId: string, userId: string): string {
  return organizationId === userId
    ? `organization_id.eq.${organizationId},and(organization_id.is.null,user_id.eq.${userId})`
    : `organization_id.eq.${organizationId}`;
}

export async function isAssignableCrmOwner(
  organizationId: string,
  actingUserId: string,
  ownerId: string | null | undefined
): Promise<boolean> {
  if (!ownerId || ownerId === actingUserId) return true;
  if (organizationId === actingUserId) return false;

  const { data, error } = await supabaseAdmin
    .from('organization_members')
    .select('user_id')
    .eq('organization_id', organizationId)
    .eq('user_id', ownerId)
    .maybeSingle();
  if (error) throw error;
  return Boolean(data);
}
