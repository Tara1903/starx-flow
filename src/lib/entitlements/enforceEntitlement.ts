import { NextResponse } from 'next/server';
import { supabaseAdmin, isSupabaseAdminConfigured } from '../supabaseAdmin';
import { PlatformChannel } from '../plans';
import {
  EffectiveEntitlements,
  isPlatformAllowed,
  resolveEffectiveEntitlements,
} from './entitlementEngine';
import { sharedRateLimiter, TokenBucketSpec } from './rateLimiter';
import { shouldAllowWorkload, WorkloadPriority } from './globalCapacityManager';

export type RateLimitCategory =
  | 'api_requests_per_min'
  | 'db_writes_per_min'
  | 'ai_requests_per_min'
  | 'search_requests_per_min'
  | 'outbound_sends_per_min'
  | 'file_uploads_per_min'
  | 'calendar_ops_per_min';

export interface EnforcementOptions {
  organizationId: string;
  userId?: string;
  category?: RateLimitCategory;
  channel?: PlatformChannel;
  requireWriteAccess?: boolean;
  priority?: WorkloadPriority;
  globalUtilizationPct?: number;
}

export interface EnforcementSuccess {
  allowed: true;
  entitlements: EffectiveEntitlements;
}

export interface EnforcementFailure {
  allowed: false;
  response: NextResponse;
}

export async function loadOrganizationEntitlements(
  organizationId: string,
  options?: { requireConfirmedRead?: boolean },
): Promise<EffectiveEntitlements> {
  if (!isSupabaseAdminConfigured) {
    return resolveEffectiveEntitlements({ organizationId, planId: 'trial', status: 'trialing' });
  }

  const [{ data: sub, error: subError }, { data: addons, error: addonError }, { data: overrides, error: overrideError }] = await Promise.all([
    supabaseAdmin
      .from('subscriptions')
      .select('plan_id, selected_platform, status, trial_ends_at, grace_period_ends_at, current_period_end, is_reviewer_exempt')
      .eq('organization_id', organizationId)
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabaseAdmin
      .from('subscription_addons')
      .select('addon_id, kind, resource, remaining_quantity, expires_at, status')
      .eq('organization_id', organizationId)
      .eq('status', 'active'),
    supabaseAdmin
      .from('entitlement_overrides')
      .select('resource, override_value, expires_at, revoked_at')
      .eq('organization_id', organizationId)
      .is('revoked_at', null),
  ]);
  if (options?.requireConfirmedRead && (subError || addonError || overrideError)) {
    throw new Error('Workspace entitlement could not be verified.');
  }

  const overrideMap: Record<string, number> = {};
  const now = new Date();
  for (const ov of overrides || []) {
    if (ov.expires_at && new Date(ov.expires_at) <= now) continue;
    if (typeof ov.override_value === 'number') {
      overrideMap[ov.resource] = ov.override_value;
    }
  }

  return resolveEffectiveEntitlements({
    organizationId,
    planId: sub?.plan_id ?? 'trial',
    selectedPlatform: sub?.selected_platform ?? null,
    status: sub?.status ?? 'trialing',
    trialEndsAt: sub?.trial_ends_at ?? null,
    gracePeriodEndsAt: sub?.grace_period_ends_at ?? null,
    currentPeriodEnd: sub?.current_period_end ?? null,
    isReviewerExempt: Boolean(sub?.is_reviewer_exempt),
    addons: (addons || []).map((a: any) => ({
      addonId: a.addon_id,
      kind: a.kind,
      resource: a.resource,
      remainingQuantity: a.remaining_quantity,
      expiresAt: a.expires_at,
      status: a.status,
    })),
    overrides: overrideMap,
  });
}

export async function enforceEntitlement(
  opts: EnforcementOptions,
): Promise<EnforcementSuccess | EnforcementFailure> {
  const entitlements = await loadOrganizationEntitlements(opts.organizationId);

  if (opts.requireWriteAccess && entitlements.isReadOnly) {
    return {
      allowed: false,
      response: NextResponse.json(
        {
          error: 'Subscription or trial has expired. Workspace is in read-only mode; data export and billing remain available.',
          code: 'READ_ONLY_MODE',
          lifecycleState: entitlements.lifecycleState,
        },
        { status: 403 },
      ),
    };
  }

  if (opts.channel && !isPlatformAllowed(entitlements, opts.channel)) {
    return {
      allowed: false,
      response: NextResponse.json(
        {
          error: `Channel "${opts.channel}" is not enabled on your Single Platform subscription. Upgrade to Starter or higher for all 5 platforms.`,
          code: 'PLATFORM_NOT_ENTITLED',
          selectedPlatform: entitlements.selectedPlatform,
        },
        { status: 403 },
      ),
    };
  }

  const priority = opts.priority ?? (entitlements.planId === 'trial' ? 'P4' : 'P2');
  const infraCheck = shouldAllowWorkload(priority, opts.globalUtilizationPct ?? 25);
  if (!infraCheck.allowed) {
    return {
      allowed: false,
      response: NextResponse.json(
        {
          error: 'Global infrastructure capacity protection is active for non-critical workloads. Please retry shortly.',
          code: 'GLOBAL_CAPACITY_THROTTLED',
        },
        { status: 503, headers: { 'Retry-After': '30' } },
      ),
    };
  }

  const buckets: TokenBucketSpec[] = [
    {
      bucketKey: `sub:${opts.organizationId}:api`,
      capacityPerWindow: entitlements.limits.api_requests_per_min,
      windowSeconds: 60,
    },
  ];
  if (opts.category) {
    buckets.push({
      bucketKey: `sub:${opts.organizationId}:${opts.category}`,
      capacityPerWindow: entitlements.limits[opts.category],
      windowSeconds: 60,
    });
  }
  if (opts.userId) {
    buckets.push({
      bucketKey: `user:${opts.userId}:api`,
      capacityPerWindow: entitlements.limits.api_requests_per_user_per_min,
      windowSeconds: 60,
    });
  }

  const rl = sharedRateLimiter.checkSimultaneous(buckets);
  if (!rl.allowed) {
    return {
      allowed: false,
      response: NextResponse.json(
        {
          error: 'Rate limit exceeded for your subscription tier.',
          code: 'RATE_LIMIT_EXCEEDED',
          retryAfterSeconds: rl.retryAfterSeconds,
        },
        { status: 429, headers: { 'Retry-After': String(rl.retryAfterSeconds) } },
      ),
    };
  }

  return { allowed: true, entitlements };
}
