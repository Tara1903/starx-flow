import crypto from 'crypto';
import { supabaseAdmin, isSupabaseAdminConfigured } from '../supabaseAdmin';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ORG_CACHE_TTL_MS = 5 * 60 * 1000;
const ORG_CACHE_MAX_ENTRIES = 500;
const resolvedOrgCache = new Map<string, { id: string; expiresAt: number }>();

function getCachedOrg(key: string): string | null {
  const entry = resolvedOrgCache.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    resolvedOrgCache.delete(key);
    return null;
  }
  return entry.id;
}

function setCachedOrg(key: string, id: string): void {
  if (resolvedOrgCache.size >= ORG_CACHE_MAX_ENTRIES) {
    const oldestKey = resolvedOrgCache.keys().next().value;
    if (oldestKey) resolvedOrgCache.delete(oldestKey);
  }
  resolvedOrgCache.set(key, { id, expiresAt: Date.now() + ORG_CACHE_TTL_MS });
}

/** Checks whether a string is a valid UUID v1-v5 identifier. */
export function isValidUuid(value?: string | null): value is string {
  return Boolean(value && UUID_REGEX.test(value.trim()));
}

/** Generates a valid UUID v4 for persistent database records. */
export function newUuid(): string {
  return crypto.randomUUID();
}

/**
 * Read-only lookup for an existing `organizations.id` associated with the user or preferredOrgId.
 * Never mutates `organizations` or `organization_members` during GET/read paths.
 */
export async function lookupExistingOrganizationId(
  userId: string,
  preferredOrgId?: string | null
): Promise<string | null> {
  if (typeof window !== 'undefined' || !isSupabaseAdminConfigured || !isValidUuid(userId)) {
    return null;
  }

  const cacheKey = `${userId}:${preferredOrgId || ''}`;
  // An authenticated workspace selection must survive membership revocation.
  // Cache only public widget resolution, which has no membership assertion.
  if (preferredOrgId === userId) {
    const cached = getCachedOrg(cacheKey);
    if (cached) return cached;
  }

  try {
    if (isValidUuid(preferredOrgId)) {
      if (preferredOrgId === userId) {
        // Anonymous public widget callers (chat/config, chat GET/POST) pass (orgId, orgId).
        const { data: org } = await supabaseAdmin
          .from('organizations')
          .select('id')
          .eq('id', preferredOrgId)
          .maybeSingle();
        if (org?.id) {
          setCachedOrg(cacheKey, org.id);
          return org.id;
        }
      } else {
        // Authenticated callers must hold membership in preferredOrgId (defense-in-depth).
        const { data: verifiedMembership } = await supabaseAdmin
          .from('organization_members')
          .select('organization_id')
          .eq('organization_id', preferredOrgId)
          .eq('user_id', userId)
          .maybeSingle();
        if (verifiedMembership?.organization_id) {
          return verifiedMembership.organization_id;
        }
        return null;
      }
    }

    const { data: membership } = await supabaseAdmin
      .from('organization_members')
      .select('organization_id')
      .eq('user_id', userId)
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle();

    if (membership?.organization_id) {
      // Do not cache fallback own org under an unauthorized preferredOrgId key.
      if (!preferredOrgId || preferredOrgId === userId || membership.organization_id === preferredOrgId) {
        setCachedOrg(cacheKey, membership.organization_id);
      }
      return membership.organization_id;
    }
  } catch {
    // Non-blocking read-only lookup
  }

  return null;
}

/**
 * Resolves a valid `organizations.id` foreign key for a user/workspace.
 * Returns null for synthetic non-UUID test IDs so hermetic in-memory tests never hit DB FK errors.
 */
export async function resolveValidOrganizationId(
  userId: string,
  preferredOrgId?: string | null
): Promise<string | null> {
  if (typeof window !== 'undefined' || !isSupabaseAdminConfigured || !isValidUuid(userId)) {
    return null;
  }

  const cacheKey = `${userId}:${preferredOrgId || ''}`;
  const existing = await lookupExistingOrganizationId(userId, preferredOrgId);
  if (existing) return existing;
  if (preferredOrgId && preferredOrgId !== userId) return null;

  try {

    // Auto-provision an organization row if the user has a real profile without membership yet
    const { data: profile } = await supabaseAdmin
      .from('profiles')
      .select('id, business_name')
      .eq('id', userId)
      .maybeSingle();

    if (!profile?.id) {
      return null;
    }

    // Provision a brand-new organization using the full user UUID slug (never a truncated prefix
    // that could collide, and never grant owner membership to an existing unowned org row).
    const orgSlug = `ws-${userId.toLowerCase()}`;
    const createdId = newUuid();
    const { data: createdOrg, error: orgErr } = await supabaseAdmin
      .from('organizations')
      .insert({
        id: createdId,
        name: profile.business_name || 'StarX Flow Workspace',
        slug: orgSlug,
        plan: 'free',
        monthly_ai_messages_used: 0,
        monthly_voice_minutes_used: 0,
      })
      .select('id')
      .single();

    if (orgErr) {
      // On concurrent provisioning conflict, only return an organization the user is already a member of.
      const { data: memberRow } = await supabaseAdmin
        .from('organization_members')
        .select('organization_id')
        .eq('user_id', userId)
        .order('created_at', { ascending: true })
        .limit(1)
        .maybeSingle();
      if (memberRow?.organization_id) {
        setCachedOrg(cacheKey, memberRow.organization_id);
        return memberRow.organization_id;
      }
      console.warn('[organizationHelper] Failed to provision organization:', orgErr.message);
      return null;
    }

    const orgId = createdOrg?.id;
    if (orgId) {
      await supabaseAdmin
        .from('organization_members')
        .insert({ organization_id: orgId, user_id: userId, role: 'owner' });
      setCachedOrg(cacheKey, orgId);
      return orgId;
    }
  } catch (err: any) {
    console.warn('[organizationHelper] Organization resolution error:', err?.message);
  }

  return null;
}
