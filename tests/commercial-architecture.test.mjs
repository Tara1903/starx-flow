import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CANONICAL_PLANS,
  calculateCreditsFromCostUsd,
  calculateModelCredits,
  getPlanBillingSpec,
} from '../src/lib/plans.ts';
import {
  resolveEffectiveEntitlements,
  isPlatformAllowed,
  evaluateUsageThreshold,
  PROTECTED_REVIEWER_ORG_IDS,
} from '../src/lib/entitlements/entitlementEngine.ts';
import { InMemoryCreditLedger } from '../src/lib/entitlements/aiCreditService.ts';
import { DistributedRateLimiter } from '../src/lib/entitlements/rateLimiter.ts';
import { shouldAllowWorkload } from '../src/lib/entitlements/globalCapacityManager.ts';

test('Canonical pricing & annual 2-months-free savings match v1.0 spec', () => {
  assert.equal(CANONICAL_PLANS.single_platform.price, 19);
  assert.equal(CANONICAL_PLANS.single_platform.annualPrice, 190);
  assert.equal(CANONICAL_PLANS.starter.price, 29);
  assert.equal(CANONICAL_PLANS.starter.annualPrice, 290);
  assert.equal(CANONICAL_PLANS.growth.price, 59);
  assert.equal(CANONICAL_PLANS.growth.annualPrice, 590);
  assert.equal(CANONICAL_PLANS.pro.price, 99);
  assert.equal(CANONICAL_PLANS.pro.annualPrice, 990);
  assert.equal(getPlanBillingSpec('single_platform', 'annual')?.priceInCents, 19000);
});

test('Single Platform enforces exactly one selected channel', () => {
  const ent = resolveEffectiveEntitlements({
    organizationId: 'org-1',
    planId: 'single_platform',
    selectedPlatform: 'whatsapp',
    status: 'active',
  });
  assert.equal(isPlatformAllowed(ent, 'whatsapp'), true);
  assert.equal(isPlatformAllowed(ent, 'instagram'), false);
  assert.equal(isPlatformAllowed(ent, 'email'), false);
});

test('7-day trial expires to read-only and blocks add-ons', () => {
  const past = new Date(Date.now() - 86400_000).toISOString();
  const ent = resolveEffectiveEntitlements({
    organizationId: 'org-trial',
    planId: 'trial',
    status: 'trialing',
    trialEndsAt: past,
  });
  assert.equal(ent.lifecycleState, 'read_only');
  assert.equal(ent.isReadOnly, true);
  assert.equal(ent.canPurchaseAddons, false);
  assert.equal(ent.limits.ai_credits_per_month, 100);
});

test('Meta Reviewer workspace is explicitly protected from trial/read-only locks', () => {
  const [reviewerOrg] = [...PROTECTED_REVIEWER_ORG_IDS];
  const ent = resolveEffectiveEntitlements({
    organizationId: reviewerOrg,
    planId: 'trial',
    status: 'expired',
  });
  assert.equal(ent.isReviewerProtected, true);
  assert.equal(ent.isReadOnly, false);
});

test('Cost-weighted AI credit accounting & idempotency', () => {
  assert.equal(calculateCreditsFromCostUsd(0.001), 1);
  assert.equal(calculateCreditsFromCostUsd(0.0042), 5);
  const res = calculateModelCredits('gemini-2.5-flash', 10000, 2000);
  assert.ok(res.credits >= 1);

  const ledger = new InMemoryCreditLedger();
  const wallet = {
    includedRemaining: 2,
    purchasedPacks: [
      { id: 'p2', remaining: 100, expiresAt: '2027-06-01T00:00:00Z' },
      { id: 'p1', remaining: 10, expiresAt: '2027-01-01T00:00:00Z' },
    ],
  };

  const r1 = ledger.reserve(wallet, 'org-1', 'req-1', 'gemini-2.5-pro', 5);
  assert.equal(r1.ok, true);
  const s1 = ledger.settle(wallet, 'req-1', 5000, 1000);
  assert.equal(s1.ok, true);
  // Idempotent retry must not double-deduct
  const s1Retry = ledger.settle(wallet, 'req-1', 5000, 1000);
  assert.equal(s1Retry.creditsDeducted, s1.creditsDeducted);
  // Included consumed first (2 -> 0), then earliest-expiry pack p1
  assert.equal(wallet.includedRemaining, 0);
  assert.ok(wallet.purchasedPacks[1].remaining < 10);
});

test('Distributed token-bucket rate limiter enforces burst and Retry-After', () => {
  const limiter = new DistributedRateLimiter();
  const spec = { bucketKey: 'org:1:ai', capacityPerWindow: 2, windowSeconds: 60, burstMultiplier: 2 };
  const now = 1000000;
  // 2x burst = 4 tokens
  for (let i = 0; i < 4; i++) {
    assert.equal(limiter.consumeMemory(spec, 1, now).allowed, true);
  }
  const blocked = limiter.consumeMemory(spec, 1, now);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds >= 1);
});

test('Global capacity manager protects P0/P1 even at emergency utilization', () => {
  assert.equal(shouldAllowWorkload('P0', 99).allowed, true);
  assert.equal(shouldAllowWorkload('P1', 99).allowed, true);
  assert.equal(shouldAllowWorkload('P4', 99).allowed, false);
});

test('Add-on eligibility & usage thresholds', () => {
  assert.deepEqual(ADDON_PRODUCTS_BY_ID.workspace_1.eligiblePlans, ['growth', 'pro']);
  assert.equal(evaluateUsageThreshold(80, 100), 'warning_80');
  assert.equal(evaluateUsageThreshold(90, 100), 'warning_90');
  assert.equal(evaluateUsageThreshold(100, 100), 'exhausted_100');
});

import {
  ADDON_PRODUCTS,
  ADDON_PRODUCTS_BY_ID,
  BYTES_PER_MB,
  MB_PER_GB,
  GB_PER_TB,
} from '../src/lib/addonsCatalog.ts';
import {
  checkAddonEligibility,
  quoteAddonCart,
} from '../src/lib/entitlements/upgradeRecommender.ts';

test('Add-ons v1.0 catalog has exact 55 consumption packs and 27 recurring products', () => {
  const packs = ADDON_PRODUCTS.filter((p) => p.kind === 'consumption_pack');
  const recurring = ADDON_PRODUCTS.filter((p) => p.kind === 'recurring_capacity');
  assert.equal(packs.length, 55);
  assert.equal(recurring.length, 37);
  assert.equal(BYTES_PER_MB, 1_000_000);
  assert.equal(MB_PER_GB, 1_000);
  assert.equal(GB_PER_TB, 1_000);
});

test('Add-ons v1.0 AI credit pack prices match exact spec', () => {
  assert.equal(ADDON_PRODUCTS_BY_ID.ai_credits_1000.priceUsd, 5);
  assert.equal(ADDON_PRODUCTS_BY_ID.ai_credits_2000.priceUsd, 8);
  assert.equal(ADDON_PRODUCTS_BY_ID.ai_credits_5000.priceUsd, 18);
  assert.equal(ADDON_PRODUCTS_BY_ID.ai_credits_10000.priceUsd, 34);
  assert.equal(ADDON_PRODUCTS_BY_ID.ai_credits_25000.priceUsd, 79);
  assert.equal(ADDON_PRODUCTS_BY_ID.ai_credits_50000.priceUsd, 149);
  assert.equal(ADDON_PRODUCTS_BY_ID.ai_credits_100000.priceUsd, 279);
});

test('Add-ons v1.0 eligibility, split checkout & Section 19 upgrade recommendations', () => {
  const trialCheck = checkAddonEligibility(ADDON_PRODUCTS_BY_ID.ai_credits_1000, 'trial', null, false, 1);
  assert.equal(trialCheck.eligible, false);

  const quote = quoteAddonCart(
    [
      { productId: 'ai_credits_1000', quantity: 1 },
      { productId: 'team_members_2', quantity: 2 }, // $18/mo recurring >= $10/mo diff
    ],
    'single_platform',
    'whatsapp',
    false,
  );
  assert.equal(quote.valid, true);
  assert.equal(quote.oneTimeCents, 500);
  assert.equal(quote.recurringMonthlyCents, 1800);
  assert.equal(quote.requiresSplitCheckout, true);
  assert.equal(quote.recommendation?.recommendedPlanId, 'starter');
  assert.equal(quote.recommendation?.monthlyPriceDifferenceUsd, 10);
});

test('Add-on quotes reject fractional quantities, duplicate SKUs and unselected Single Platform channels', () => {
  const sku = 'ai_credits_1000';
  assert.equal(quoteAddonCart([{ productId: sku, quantity: 1.5 }], 'starter', null, false).valid, false);
  assert.equal(quoteAddonCart([{ productId: sku, quantity: 10 }, { productId: sku, quantity: 1 }], 'starter', null, false).valid, false);
  assert.equal(checkAddonEligibility(ADDON_PRODUCTS_BY_ID.connected_account_1, 'single_platform', null, false).eligible, false);
});
