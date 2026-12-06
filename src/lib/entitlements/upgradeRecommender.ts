/**
 * Add-on Eligibility & Intelligent Upgrade Recommender (v1.0.0)
 * Enforces Section 13 eligibility, $5 minimum standalone purchase,
 * and Section 19 customer-friendly upgrade recommendations.
 */

import {
  ADDON_PRODUCTS_BY_ID,
  AddonProduct,
  MIN_STANDALONE_PURCHASE_CENTS,
} from '../addonsCatalog';
import {
  CANONICAL_PLANS,
  PaidPlanTier,
  PlanTier,
  PlatformChannel,
  normalizePlanId,
} from '../plans';

export interface EligibilityResult {
  eligible: boolean;
  reason?: string;
}

export function checkAddonEligibility(
  product: AddonProduct,
  planId: PlanTier,
  selectedPlatform: PlatformChannel | null,
  isReadOnly: boolean,
  quantity = 1,
): EligibilityResult {
  const normalized = normalizePlanId(planId);
  if (normalized === 'trial' || normalized === 'free') {
    return { eligible: false, reason: 'Trial accounts cannot purchase add-ons. Upgrade to a paid plan first.' };
  }
  if (isReadOnly) {
    return { eligible: false, reason: 'Workspace is read-only. Reactivate your subscription to purchase add-ons.' };
  }
  if (!product.enabled || !product.creemProductId ||
      (product.kind === 'recurring_capacity' && !product.creemAnnualProductId)) {
    return { eligible: false, reason: 'This add-on is currently gated pending infrastructure capacity validation.' };
  }
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > product.maxPurchaseQuantity) {
    return { eligible: false, reason: `Quantity must be between 1 and ${product.maxPurchaseQuantity}.` };
  }
  if (product.samePlatformOnlyOnSingle && normalized === 'single_platform' && !selectedPlatform) {
    return { eligible: false, reason: 'Select a workspace channel before adding a connected account.' };
  }
  if (!product.eligiblePlans.includes(normalized as PaidPlanTier)) {
    return { eligible: false, reason: `Not available on ${CANONICAL_PLANS[normalized].name}.` };
  }
  if (product.eligibleChannels && normalized === 'single_platform') {
    if (!selectedPlatform || !product.eligibleChannels.includes(selectedPlatform)) {
      return {
        eligible: false,
        reason: `Requires ${product.eligibleChannels.join(' or ')} channel to be enabled.`,
      };
    }
  }
  if (product.requiredFeature) {
    const flags = CANONICAL_PLANS[normalized].featureFlags;
    if (!flags[product.requiredFeature]) {
      return { eligible: false, reason: `Requires ${product.requiredFeature} feature entitlement.` };
    }
  }
  return { eligible: true };
}

export interface CartLineInput {
  productId: string;
  quantity: number;
}

export interface UpgradeRecommendation {
  recommendedPlanId: PaidPlanTier;
  recommendedPlanName: string;
  monthlyPriceDifferenceUsd: number;
  recurringAddonsMonthlyUsd: number;
  reason: string;
}

export function evaluateUpgradeRecommendation(
  currentPlanId: PlanTier,
  recurringAddonsMonthlyCents: number,
): UpgradeRecommendation | null {
  const normalized = normalizePlanId(currentPlanId);
  const recurringUsd = recurringAddonsMonthlyCents / 100;

  if (normalized === 'single_platform' && recurringUsd >= 10) {
    return {
      recommendedPlanId: 'starter',
      recommendedPlanName: 'Starter',
      monthlyPriceDifferenceUsd: 10,
      recurringAddonsMonthlyUsd: recurringUsd,
      reason: `Upgrading to Starter (+$10/mo) unlocks all 5 platforms, 4,000 AI credits, and higher limits for less than or equal to your $${recurringUsd.toFixed(2)}/mo recurring add-ons.`,
    };
  }
  if (normalized === 'starter' && recurringUsd >= 30) {
    return {
      recommendedPlanId: 'growth',
      recommendedPlanName: 'Growth',
      monthlyPriceDifferenceUsd: 30,
      recurringAddonsMonthlyUsd: recurringUsd,
      reason: `Upgrading to Growth (+$30/mo) includes 3 workspaces, 10,000 AI credits, and 25,000 contacts compared to $${recurringUsd.toFixed(2)}/mo in recurring add-ons.`,
    };
  }
  if (normalized === 'growth' && recurringUsd >= 40) {
    return {
      recommendedPlanId: 'pro',
      recommendedPlanName: 'Pro',
      monthlyPriceDifferenceUsd: 40,
      recurringAddonsMonthlyUsd: recurringUsd,
      reason: `Upgrading to Pro (+$40/mo) includes 5 workspaces, 20,000 AI credits, and 100,000 contacts compared to $${recurringUsd.toFixed(2)}/mo in recurring add-ons.`,
    };
  }
  return null;
}

export function quoteAddonCart(
  lines: CartLineInput[],
  planId: PlanTier,
  selectedPlatform: PlatformChannel | null,
  isReadOnly: boolean,
) {
  let oneTimeCents = 0;
  let recurringMonthlyCents = 0;
  const errors: string[] = [];
  const seenProducts = new Set<string>();

  for (const line of lines) {
    if (seenProducts.has(line.productId)) {
      errors.push(`Duplicate add-on product: ${line.productId}`);
      continue;
    }
    seenProducts.add(line.productId);
    const product = ADDON_PRODUCTS_BY_ID[line.productId];
    if (!product) {
      errors.push(`Unknown add-on product: ${line.productId}`);
      continue;
    }
    const elig = checkAddonEligibility(product, planId, selectedPlatform, isReadOnly, line.quantity);
    if (!elig.eligible) {
      errors.push(`${product.name}: ${elig.reason}`);
      continue;
    }
    const lineCents = product.priceInCents * line.quantity;
    if (product.kind === 'consumption_pack') {
      oneTimeCents += lineCents;
    } else {
      recurringMonthlyCents += lineCents;
    }
  }

  const totalCents = oneTimeCents + recurringMonthlyCents;
  if (lines.length > 0 && totalCents < MIN_STANDALONE_PURCHASE_CENTS) {
    errors.push('Minimum standalone add-on purchase is $5.00 USD.');
  }

  return {
    valid: errors.length === 0,
    errors,
    oneTimeCents,
    recurringMonthlyCents,
    totalCents,
    requiresSplitCheckout: oneTimeCents > 0 && recurringMonthlyCents > 0,
    recommendation: evaluateUpgradeRecommendation(planId, recurringMonthlyCents),
  };
}
