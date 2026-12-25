import { NextResponse } from 'next/server';
import { supabaseAdmin, isSupabaseAdminConfigured } from '../supabaseAdmin';
import { isValidUuid } from '../crm/organizationHelper';
import type { PlanFeatureFlags, PlanLimits, PlatformChannel } from '../plans';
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

export interface ResourceLimitCheck {
  resource: keyof PlanLimits;
  currentCount: number | (() => Promise<number>);
  entityLabel?: string;
}

export interface EnforcementOptions {
  organizationId: string;
  userId?: string;
  category?: RateLimitCategory;
  channel?: PlatformChannel;
  requiredFeature?: keyof PlanFeatureFlags | Array<keyof PlanFeatureFlags>;
  resourceLimit?: ResourceLimitCheck;
  requireWriteAccess?: boolean;
  requireConfirmedRead?: boolean;
  priority?: WorkloadPriority;
  globalUtilizationPct?: number;
}

export function getRequiredPlanLabelForFeature(feature: keyof PlanFeatureFlags): string {
  switch (feature) {
    case 'custom_reporting':
    case 'highest_queue_priority':
      return 'Pro';
    case 'multiple_workspaces':
    case 'advanced_analytics':
    case 'advanced_permission_policies':
    case 'extended_audit_history':
    case 'priority_support_queue':
      return 'Growth';
    default:
      return 'Starter';
  }
}

export interface EnforcementSuccess {
  allowed: true;
  entitlements: EffectiveEntitlements;
}

export interface EnforcementFailure {
  allowed: false;
  response: NextResponse;
}

export async function enforceStaffAiAdmission(organizationId: string, userId: string, operationId: string): Promise<NextResponse | null> {
  const { UsageService } = await import('../usage/usageService');
  const result = await UsageService.admitStaffAiTurn(organizationId, userId, operationId);
  if (result === 'admitted') return null;
  const exhausted = result === 'limit_reached';
  return NextResponse.json({
    success: false,
    code: exhausted ? 'PLAN_LIMIT_REACHED' : 'AI_ADMISSION_UNAVAILABLE',
    error: exhausted ? 'Workspace AI allowance reached.' : 'Workspace AI admission could not be verified.',
  }, { status: exhausted ? 402 : 503 });
}

export async function resolveBillingOrganizationId(
  organizationId: string,
  options?: { requireConfirmedRead?: boolean },
): Promise<{ billingOrgId: string; isArchived: boolean }> {
  if (!isSupabaseAdminConfigured || !isValidUuid(organizationId)) {
    if (options?.requireConfirmedRead) throw new Error('Workspace entitlement could not be verified.');
    return { billingOrgId: organizationId, isArchived: false };
  }

  const { data: orgRow, error: orgError } = await supabaseAdmin
    .from('organizations')
    .select('settings')
    .eq('id', organizationId)
    .maybeSingle();
  if (options?.requireConfirmedRead && (orgError || !orgRow)) {
    throw new Error('Workspace entitlement could not be verified.');
  }

  const settings = (orgRow?.settings || {}) as Record<string, unknown>;
  const isArchived = typeof settings.archivedAt === 'string' && settings.archivedAt.trim().length > 0;
  const candidateParent =
    typeof settings.billingOrganizationId === 'string' ? settings.billingOrganizationId.trim() : '';

  if (!isValidUuid(candidateParent) || candidateParent === organizationId) {
    if (candidateParent && !isValidUuid(candidateParent) && options?.requireConfirmedRead) {
      throw new Error('Workspace billing ownership could not be verified.');
    }
    return { billingOrgId: organizationId, isArchived };
  }

  const [{ data: childOwners, error: childError }, { data: parentOwners, error: parentError }] = await Promise.all([
    supabaseAdmin
      .from('organization_members')
      .select('user_id')
      .eq('organization_id', organizationId)
      .eq('role', 'owner'),
    supabaseAdmin
      .from('organization_members')
      .select('user_id')
      .eq('organization_id', candidateParent)
      .eq('role', 'owner'),
  ]);
  if (options?.requireConfirmedRead && (childError || parentError)) {
    throw new Error('Workspace entitlement could not be verified.');
  }

  const childSet = new Set((childOwners || []).map((r: any) => String(r.user_id)));
  const sharedOwner = (parentOwners || []).some((r: any) => childSet.has(String(r.user_id)));
  if (!sharedOwner && options?.requireConfirmedRead) {
    throw new Error('Workspace billing ownership could not be verified.');
  }
  return {
    billingOrgId: sharedOwner ? candidateParent : organizationId,
    isArchived,
  };
}

export interface EntitlementsSnapshotPayload {
  orgFound?: boolean;
  orgStatus?: string | null;
  orgPlan?: string | null;
  billingOrgId?: string;
  billingParentInvalid?: boolean;
  billingParentUnshared?: boolean;
  isArchived?: boolean;
  subscription?: Record<string, unknown> | null;
  addons?: Array<Record<string, unknown>> | null;
  overrides?: Array<Record<string, unknown>> | null;
  internalPolicy?: Record<string, unknown> | null;
}

export function resolveEntitlementsFromSnapshot(
  organizationId: string,
  snapshot: EntitlementsSnapshotPayload,
  options?: { requireConfirmedRead?: boolean },
): EffectiveEntitlements {
  if (!snapshot.orgFound) {
    if (options?.requireConfirmedRead) throw new Error('Workspace entitlement could not be verified.');
    return resolveEffectiveEntitlements({ organizationId, planId: 'trial', status: 'trialing' });
  }
  if (snapshot.billingParentInvalid && options?.requireConfirmedRead) {
    throw new Error('Workspace billing ownership could not be verified.');
  }
  if (snapshot.billingParentUnshared && options?.requireConfirmedRead) {
    throw new Error('Workspace billing ownership could not be verified.');
  }

  const billingOrgId = typeof snapshot.billingOrgId === 'string' && isValidUuid(snapshot.billingOrgId)
    ? snapshot.billingOrgId
    : organizationId;
  const isArchived = Boolean(snapshot.isArchived);
  const sub = snapshot.subscription ?? null;
  const internalData = snapshot.internalPolicy ?? null;
  const activeInternalPolicy =
    internalData &&
    internalData.is_non_revenue === true &&
    internalData.status === 'active'
      ? internalData
      : null;

  const overrideMap: Record<string, number> = {};
  const now = new Date();
  for (const ov of snapshot.overrides || []) {
    if (ov.expires_at && new Date(String(ov.expires_at)) <= now) continue;
    if (typeof ov.override_value === 'number') {
      overrideMap[String(ov.resource)] = ov.override_value;
    }
  }

  const effective = resolveEffectiveEntitlements({
    organizationId,
    planId: activeInternalPolicy ? String(activeInternalPolicy.plan_equivalent) : String(sub?.plan_id ?? 'trial'),
    selectedPlatform: activeInternalPolicy ? null : ((sub?.selected_platform as PlatformChannel | null | undefined) ?? null),
    status: isArchived ? 'read_only' : (activeInternalPolicy ? 'active' : String(sub?.status ?? 'trialing')),
    trialEndsAt: activeInternalPolicy ? null : ((sub?.trial_ends_at as string | null | undefined) ?? null),
    gracePeriodEndsAt: activeInternalPolicy ? null : ((sub?.grace_period_ends_at as string | null | undefined) ?? null),
    currentPeriodEnd: activeInternalPolicy ? null : ((sub?.current_period_end as string | null | undefined) ?? null),
    isReviewerExempt: Boolean(sub?.is_reviewer_exempt),
    addons: (snapshot.addons || []).map((a) => ({
      addonId: String(a.addon_id),
      kind: String(a.kind) as 'consumption_pack' | 'recurring_capacity',
      resource: String(a.resource),
      remainingQuantity: Number(a.remaining_quantity ?? 0),
      expiresAt: (a.expires_at as string | null | undefined) ?? null,
      status: String(a.status) as 'active' | 'exhausted' | 'expired' | 'cancelled',
    })),
    overrides: overrideMap,
  });

  if (billingOrgId !== organizationId && !effective.featureFlags.multiple_workspaces && !effective.isReviewerProtected) {
    return {
      ...effective,
      isReadOnly: true,
      lifecycleState: 'read_only',
      canPurchaseAddons: false,
    };
  }

  return effective;
}

export async function loadOrganizationEntitlements(
  organizationId: string,
  options?: { requireConfirmedRead?: boolean },
): Promise<EffectiveEntitlements> {
  if (!isSupabaseAdminConfigured || !isValidUuid(organizationId)) {
    if (options?.requireConfirmedRead) throw new Error('Workspace entitlement could not be verified.');
    return resolveEffectiveEntitlements({ organizationId, planId: 'trial', status: 'trialing' });
  }

  // MEDIUM-6 fix: Fail closed in production by default unless caller explicitly opts out (false)
  const effectiveRequireConfirmed =
    options?.requireConfirmedRead ?? (isSupabaseAdminConfigured && process.env.NODE_ENV === 'production');
  const effectiveOpts = { ...options, requireConfirmedRead: effectiveRequireConfirmed };

  // Fast single-round-trip RPC (collapses 2 sequential hops / 6 PostgREST queries into 1!)
  const snapRpc = await supabaseAdmin.rpc('get_organization_entitlements_snapshot', {
    p_organization_id: organizationId,
  });
  if (!snapRpc.error && snapRpc.data && typeof snapRpc.data === 'object') {
    return resolveEntitlementsFromSnapshot(
      organizationId,
      snapRpc.data as EntitlementsSnapshotPayload,
      effectiveOpts,
    );
  }
  const rpcMissing = snapRpc.error && (snapRpc.error.code === 'PGRST202' || snapRpc.error.code === '42883');
  if (snapRpc.error && !rpcMissing && effectiveRequireConfirmed) {
    throw new Error('Workspace entitlement could not be verified.');
  }

  // Rolling pre-migration fallback
  const { billingOrgId, isArchived } = await resolveBillingOrganizationId(organizationId, effectiveOpts);

  const [
    { data: sub, error: subError },
    { data: addons, error: addonError },
    { data: overrides, error: overrideError },
    internalEntRes,
  ] = await Promise.all([
    supabaseAdmin
      .from('subscriptions')
      .select('plan_id, selected_platform, status, trial_ends_at, grace_period_ends_at, current_period_end, is_reviewer_exempt')
      .eq('organization_id', billingOrgId)
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabaseAdmin
      .from('subscription_addons')
      .select('addon_id, kind, resource, remaining_quantity, expires_at, status')
      .eq('organization_id', billingOrgId)
      .eq('status', 'active'),
    supabaseAdmin
      .from('entitlement_overrides')
      .select('resource, override_value, expires_at, revoked_at')
      .eq('organization_id', billingOrgId)
      .is('revoked_at', null),
    supabaseAdmin
      .from('internal_business_entitlements')
      .select('plan_equivalent, is_non_revenue, status, track_internal_usage')
      .eq('organization_id', billingOrgId)
      .eq('status', 'active')
      .eq('is_non_revenue', true)
      .maybeSingle(),
  ]);
  if (effectiveRequireConfirmed && (subError || addonError || overrideError)) {
    throw new Error('Workspace entitlement could not be verified.');
  }

  // Missing table (42P01 / PGRST205) during pre-migration rolling deploy safely falls through to standard subscription.
  const activeInternalPolicy =
    !internalEntRes.error &&
    internalEntRes.data &&
    internalEntRes.data.is_non_revenue === true &&
    internalEntRes.data.status === 'active'
      ? internalEntRes.data
      : null;

  const overrideMap: Record<string, number> = {};
  const now = new Date();
  for (const ov of overrides || []) {
    if (ov.expires_at && new Date(ov.expires_at) <= now) continue;
    if (typeof ov.override_value === 'number') {
      overrideMap[ov.resource] = ov.override_value;
    }
  }

  const effective = resolveEffectiveEntitlements({
    organizationId,
    planId: activeInternalPolicy ? activeInternalPolicy.plan_equivalent : (sub?.plan_id ?? 'trial'),
    selectedPlatform: activeInternalPolicy ? null : (sub?.selected_platform ?? null),
    status: isArchived ? 'read_only' : (activeInternalPolicy ? 'active' : (sub?.status ?? 'trialing')),
    trialEndsAt: activeInternalPolicy ? null : (sub?.trial_ends_at ?? null),
    gracePeriodEndsAt: activeInternalPolicy ? null : (sub?.grace_period_ends_at ?? null),
    currentPeriodEnd: activeInternalPolicy ? null : (sub?.current_period_end ?? null),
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

  // Downgrade safety: if this secondary workspace has a billing parent that downgraded away from multiple_workspaces,
  // place secondary workspace into read-only preservation mode without deleting customer data.
  if (billingOrgId !== organizationId && !effective.featureFlags.multiple_workspaces && !effective.isReviewerProtected) {
    return {
      ...effective,
      isReadOnly: true,
      lifecycleState: 'read_only',
      canPurchaseAddons: false,
    };
  }

  return effective;
}

export async function enforceEntitlement(
  opts: EnforcementOptions,
): Promise<EnforcementSuccess | EnforcementFailure> {
  let entitlements: EffectiveEntitlements;
  try {
    entitlements = await loadOrganizationEntitlements(opts.organizationId, {
      requireConfirmedRead: opts.requireConfirmedRead,
    });
  } catch (error) {
    const failClosed = opts.requireConfirmedRead ?? (isSupabaseAdminConfigured && process.env.NODE_ENV === 'production');
    if (!failClosed) throw error;
    return { allowed: false, response: NextResponse.json(
      { code: 'ENTITLEMENT_UNAVAILABLE', error: 'Workspace entitlement could not be verified.' },
      { status: 503 },
    ) };
  }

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

  if (opts.requiredFeature) {
    const features = Array.isArray(opts.requiredFeature) ? opts.requiredFeature : [opts.requiredFeature];
    const missing = features.find((feat) => !entitlements.featureFlags[feat]);
    if (missing) {
      const requiredPlan = getRequiredPlanLabelForFeature(missing);
      return {
        allowed: false,
        response: NextResponse.json(
          {
            error: `Feature "${missing}" requires the ${requiredPlan} plan or higher.`,
            code: 'PLAN_FEATURE_LOCKED',
            feature: missing,
            planId: entitlements.planId,
            requiredPlan,
          },
          { status: 403 },
        ),
      };
    }
  }

  if (opts.resourceLimit) {
    const limit = Number(entitlements.limits[opts.resourceLimit.resource] ?? 0);
    if (limit !== -1) {
      const currentCount =
        typeof opts.resourceLimit.currentCount === 'function'
          ? await opts.resourceLimit.currentCount()
          : opts.resourceLimit.currentCount;
      if (limit <= 0 || currentCount >= limit) {
        const label = opts.resourceLimit.entityLabel || opts.resourceLimit.resource.replace(/_/g, ' ');
        return {
          allowed: false,
          response: NextResponse.json(
            {
              error: `Plan limit reached for ${label} (${currentCount}/${Math.max(0, limit)}). Upgrade your plan or purchase an add-on to increase capacity.`,
              code: 'PLAN_LIMIT_REACHED',
              resource: opts.resourceLimit.resource,
              limit,
              currentCount,
              planId: entitlements.planId,
            },
            { status: 402 },
          ),
        };
      }
    }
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
