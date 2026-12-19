/**
 * StarX Flow Entitlement Engine (v1.0.0)
 * Computes effective subscription-wide entitlements, feature flags,
 * single-platform locks, trial/grace/read-only lifecycle states, and 80/90/100% thresholds.
 */

import {
  ADDON_PRODUCTS_BY_ID,
  CANONICAL_PLANS,
  PlanFeatureFlags,
  PlanLimits,
  PlanTier,
  PlatformChannel,
  getPlanById,
  normalizePlanId,
} from '../plans';

export const PROTECTED_REVIEWER_ORG_IDS = new Set<string>([
  '16d2ff94-4ff4-4909-a93b-25ffcb12df29', // StarX Flow Meta Review
]);

export type SubscriptionLifecycleState =
  | 'active'
  | 'trialing'
  | 'grace_period'
  | 'read_only'
  | 'expired_recovery'
  | 'cancelled';

export interface ActiveAddonRecord {
  addonId: string;
  kind: 'consumption_pack' | 'recurring_capacity';
  resource: string;
  remainingQuantity: number;
  expiresAt?: string | null;
  status: string;
}

export interface EntitlementContextInput {
  organizationId: string;
  planId?: string | null;
  selectedPlatform?: PlatformChannel | null;
  status?: string | null;
  trialEndsAt?: string | null;
  gracePeriodEndsAt?: string | null;
  currentPeriodEnd?: string | null;
  isReviewerExempt?: boolean;
  addons?: ActiveAddonRecord[];
  overrides?: Partial<PlanLimits>;
  now?: Date;
}

export interface EffectiveEntitlements {
  organizationId: string;
  planId: PlanTier;
  planName: string;
  selectedPlatform: PlatformChannel | null;
  lifecycleState: SubscriptionLifecycleState;
  isReadOnly: boolean;
  canPurchaseAddons: boolean;
  isReviewerProtected: boolean;
  limits: PlanLimits;
  featureFlags: PlanFeatureFlags;
  consumptionPacks: Record<string, number>;
}

export type ThresholdLevel = 'normal' | 'warning_80' | 'warning_90' | 'exhausted_100';

export function evaluateUsageThreshold(used: number, limit: number): ThresholdLevel {
  if (limit <= 0) return used > 0 ? 'exhausted_100' : 'normal';
  const pct = (used / limit) * 100;
  if (pct >= 100) return 'exhausted_100';
  if (pct >= 90) return 'warning_90';
  if (pct >= 80) return 'warning_80';
  return 'normal';
}

export function resolveEffectiveEntitlements(input: EntitlementContextInput): EffectiveEntitlements {
  const now = input.now ?? new Date();
  const planId = normalizePlanId(input.planId);
  const plan = getPlanById(planId);
  const isReviewerProtected =
    Boolean(input.isReviewerExempt) || PROTECTED_REVIEWER_ORG_IDS.has(input.organizationId);

  let lifecycleState: SubscriptionLifecycleState = planId === 'trial' ? 'trialing' : 'active';
  let isReadOnly = false;

  if (!isReviewerProtected) {
    const rawStatus = (input.status || '').toLowerCase();
    if (rawStatus === 'past_due' || rawStatus === 'grace_period') {
      const graceEnd = input.gracePeriodEndsAt ? new Date(input.gracePeriodEndsAt) : null;
      if (!graceEnd || !Number.isFinite(graceEnd.getTime()) || now >= graceEnd) {
        lifecycleState = 'read_only';
        isReadOnly = true;
      } else {
        lifecycleState = 'grace_period';
      }
    } else if (['expired', 'read_only', 'cancelled', 'canceled', 'paused', 'unpaid', 'revoked', 'incomplete'].includes(rawStatus)) {
      lifecycleState = 'read_only';
      isReadOnly = true;
    } else if (planId === 'trial' && input.trialEndsAt) {
      const trialEnd = new Date(input.trialEndsAt);
      if (now >= trialEnd) {
        lifecycleState = 'read_only';
        isReadOnly = true;
      }
    }
  }

  const limits: PlanLimits = { ...plan.limits };
  const consumptionPacks: Record<string, number> = {};

  for (const addon of input.addons ?? []) {
    if (addon.status !== 'active' || addon.remainingQuantity <= 0) continue;
    if (addon.expiresAt && new Date(addon.expiresAt) <= now) continue;

    if (addon.kind === 'recurring_capacity') {
      const def = ADDON_PRODUCTS_BY_ID[addon.addonId];
      if (def?.eligiblePlans.includes(planId as any)) {
        const key = addon.resource as keyof PlanLimits;
        if (typeof limits[key] === 'number') {
          (limits[key] as number) += addon.remainingQuantity;
        }
      }
    } else if (addon.kind === 'consumption_pack') {
      consumptionPacks[addon.resource] =
        (consumptionPacks[addon.resource] ?? 0) + addon.remainingQuantity;
    }
  }

  if (input.overrides) {
    for (const [k, v] of Object.entries(input.overrides)) {
      if (typeof v === 'number') {
        (limits as any)[k] = v;
      }
    }
  }

  return {
    organizationId: input.organizationId,
    planId,
    planName: plan.name,
    selectedPlatform: planId === 'single_platform' ? (input.selectedPlatform ?? null) : null,
    lifecycleState,
    isReadOnly,
    canPurchaseAddons: planId !== 'trial' && !isReadOnly,
    isReviewerProtected,
    limits,
    featureFlags: { ...plan.featureFlags },
    consumptionPacks,
  };
}

export function isPlatformAllowed(
  entitlements: EffectiveEntitlements,
  channel: PlatformChannel,
): boolean {
  if (entitlements.planId !== 'single_platform') return true;
  if (!entitlements.selectedPlatform) return false;
  return entitlements.selectedPlatform === channel;
}
