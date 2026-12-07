import crypto from 'node:crypto';
import {
  getPlanBillingSpec,
  type BillingCycle,
  type PaidPlanTier,
  type PlatformChannel,
} from '@/lib/plans';
import {
  creemRequest,
  ensureCreemProduct,
  getCreemCheckout,
  getCreemTransaction,
  isCreemHostedUrl,
  verifyCreemWebhookSignature,
} from '@/lib/billing/creemClient';

export interface Founding100DiscountInput {
  offerId: string;
  environment: 'staging' | 'production';
  planId: PaidPlanTier;
  billingCycle: BillingCycle;
  discountBps: number;
  expiresAtIso: string;
}

export interface Founding100DiscountResult {
  code: string;
  productId: string;
  percentage: number; // Exact percent e.g. 7.5 (never rounded)
  duration: 'repeating' | 'once';
  durationInMonths?: number;
  maxRedemptions: number;
  providerMode: 'test' | 'test_simulated';
}

export interface Founding100CheckoutInput {
  offerId: string;
  attemptId: string;
  requestId: string;
  organizationId: string;
  userId: string;
  businessId: string;
  customerEmail: string;
  planId: PaidPlanTier;
  billingCycle: BillingCycle;
  selectedPlatform?: PlatformChannel | null;
  discountCode: string;
  policyVersion: string;
  environment: 'staging' | 'production';
  expiresAtIso: string;
  originUrl?: string;
  successUrl?: string;
}

export interface Founding100CheckoutResult {
  checkoutId: string;
  checkoutUrl: string;
  productId: string;
  requestId: string;
  providerMode: 'test' | 'test_simulated';
}

const simulatedTestCheckouts = new Map<
  string,
  { id: string; status: 'open' | 'completed' | 'expired'; offerId: string; paidAmountMinor?: number; currency: string; orderId?: string }
>();

export function clearSimulatedFounding100Provider(): void {
  simulatedTestCheckouts.clear();
}

export function setSimulatedFounding100CheckoutState(
  checkoutId: string,
  patch: Partial<{ status: 'open' | 'completed' | 'expired'; paidAmountMinor: number; orderId: string }>
): void {
  const existing = simulatedTestCheckouts.get(checkoutId);
  if (existing) {
    simulatedTestCheckouts.set(checkoutId, { ...existing, ...patch });
  }
}

export function resolveStagingTestMode(): { useLiveCreemTestApi: boolean; reason?: string } {
  const apiKey = (process.env.CREEM_API_KEY || '').trim();
  const explicitMode = (process.env.CREEM_MODE || '').trim().toLowerCase();
  const liveEnabled = process.env.CREEM_LIVE_ENABLED === 'true';

  if (apiKey.startsWith('creem_live_') || explicitMode === 'live' || liveEnabled) {
    if (process.env.FOUNDING100_LIVE !== 'true' || process.env.SALES_CHECKOUT_LIVE !== 'true') {
      return { useLiveCreemTestApi: false, reason: 'LIVE_CHECKOUT_DISABLED_BY_STAGING_POLICY' };
    }
  }

  if (apiKey.startsWith('creem_test_') && process.env.VERCEL_ENV !== 'production') {
    return { useLiveCreemTestApi: true };
  }

  return { useLiveCreemTestApi: false, reason: 'USING_CREEM_TEST_SANDBOX_SIMULATOR' };
}

export function validateSuccessUrl(urlStr: string | undefined): string | undefined {
  if (!urlStr) return undefined;
  const parsed = new URL(urlStr);
  const isLocal = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
  if (parsed.protocol !== 'https:' && !isLocal) {
    throw new Error('Checkout success_url must use HTTPS.');
  }
  const allowedHosts = new Set([
    'starx-flow.runs-on.dev',
    'localhost',
    '127.0.0.1',
  ]);
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || process.env.APP_URL || '').trim();
  if (appUrl) {
    try {
      allowedHosts.add(new URL(appUrl).hostname);
    } catch {
      // Ignore malformed env
    }
  }
  if (!allowedHosts.has(parsed.hostname) && !parsed.hostname.endsWith('.vercel.app')) {
    throw new Error('Checkout success_url host is not in the allowlist.');
  }
  return parsed.toString();
}

export const Founding100CreemAdapter = {
  /**
   * Provisions a product-scoped single-use Founding 100 percentage coupon in Creem Test Mode.
   * Preserves exact decimal percentages (e.g., 750 bps -> 7.5%) without silent rounding.
   */
  async createOfferDiscount(input: Founding100DiscountInput): Promise<Founding100DiscountResult> {
    if (input.environment === 'production' && process.env.FOUNDING100_LIVE !== 'true') {
      throw new Error('Live Founding 100 discount issuance is blocked.');
    }
    const spec = getPlanBillingSpec(input.planId, input.billingCycle);
    if (!spec) {
      throw new Error(`Unsupported tier/interval combination: ${input.planId}/${input.billingCycle}`);
    }

    const exactPercentage = input.discountBps / 100; // e.g., 750 bps => 7.5
    const code = `F100_${input.offerId.replace(/-/g, '').slice(0, 12).toUpperCase()}`;
    const duration: 'repeating' | 'once' = input.billingCycle === 'monthly' ? 'repeating' : 'once';
    const durationInMonths = input.billingCycle === 'monthly' ? 6 : undefined;
    const mode = resolveStagingTestMode();

    if (mode.useLiveCreemTestApi && process.env.NODE_ENV !== 'test') {
      const product = await ensureCreemProduct(input.planId, input.billingCycle);
      const created = await creemRequest<{ id?: string; code?: string; percentage?: number }>('/v1/discounts', {
        method: 'POST',
        body: {
          name: `Founding 100 (${input.planId} ${input.billingCycle})`,
          code,
          type: 'percentage',
          percentage: exactPercentage,
          applies_to_products: [product.id],
          duration,
          ...(durationInMonths ? { duration_in_months: durationInMonths } : {}),
          max_redemptions: 1,
          expiry_date: new Date(input.expiresAtIso).getTime(),
        },
      });
      if (typeof created?.percentage === 'number' && Math.abs(created.percentage - exactPercentage) > 0.001) {
        throw new Error(`Provider rounded discount percentage (${created.percentage} != ${exactPercentage}); lane blocked.`);
      }
      return {
        code: created.code || code,
        productId: product.id,
        percentage: exactPercentage,
        duration,
        durationInMonths,
        maxRedemptions: 1,
        providerMode: 'test',
      };
    }

    return {
      code,
      productId: spec.configuredProductId || spec.externalProductId,
      percentage: exactPercentage,
      duration,
      durationInMonths,
      maxRedemptions: 1,
      providerMode: 'test_simulated',
    };
  },

  /**
   * Creates a server-controlled Creem test checkout session without exposing codes or caller prices.
   */
  async createCheckoutSession(input: Founding100CheckoutInput): Promise<Founding100CheckoutResult> {
    if (process.env.FOUNDING100_LIVE !== 'true' && input.environment === 'production') {
      throw new Error('Production checkout is locked.');
    }

    const spec = getPlanBillingSpec(input.planId, input.billingCycle);
    if (!spec) throw new Error('Invalid subscription specification.');
    const safeSuccessUrl = validateSuccessUrl(input.successUrl) || (input.originUrl ? `${input.originUrl.replace(/\/$/, '')}/dashboard/sales?checkout=test_return` : undefined);
    const mode = resolveStagingTestMode();

    if (mode.useLiveCreemTestApi && process.env.NODE_ENV !== 'test') {
      const product = await ensureCreemProduct(input.planId, input.billingCycle);
      const payload: Record<string, unknown> = {
        product_id: product.id,
        request_id: input.requestId,
        discount_code: input.discountCode,
        customer: { email: input.customerEmail },
        metadata: {
          offer_id: input.offerId,
          attempt_id: input.attemptId,
          organization_id: input.organizationId,
          tenant_id: input.organizationId,
          user_id: input.userId,
          business_id: input.businessId,
          plan_id: input.planId,
          billing_cycle: input.billingCycle,
          selected_platform: input.selectedPlatform ?? null,
          policy_version: input.policyVersion,
          environment: 'staging',
          campaign: 'founding_100',
        },
        ...(safeSuccessUrl ? { success_url: safeSuccessUrl } : {}),
      };
      const checkout = await creemRequest<{ id?: string; checkout_url?: string }>('/v1/checkouts', {
        method: 'POST',
        body: payload,
        retries: 1,
      });
      if (!checkout?.id || !isCreemHostedUrl(checkout.checkout_url)) {
        throw new Error('Creem test checkout did not return a hosted Creem HTTPS URL.');
      }
      return {
        checkoutId: checkout.id,
        checkoutUrl: checkout.checkout_url,
        productId: product.id,
        requestId: input.requestId,
        providerMode: 'test',
      };
    }

    const checkoutId = `chk_test_${crypto.randomUUID().slice(0, 16)}`;
    const checkoutUrl = `https://creem.io/test/checkout/${checkoutId}`;
    simulatedTestCheckouts.set(checkoutId, {
      id: checkoutId,
      status: 'open',
      offerId: input.offerId,
      currency: 'USD',
    });

    return {
      checkoutId,
      checkoutUrl,
      productId: spec.configuredProductId || spec.externalProductId,
      requestId: input.requestId,
      providerMode: 'test_simulated',
    };
  },

  async inspectRemoteCheckout(checkoutId: string): Promise<{ status: string; paidAmountMinor?: number; orderId?: string } | null> {
    const sim = simulatedTestCheckouts.get(checkoutId);
    if (sim) return sim;
    const mode = resolveStagingTestMode();
    if (mode.useLiveCreemTestApi) {
      const remote = await getCreemCheckout(checkoutId);
      return { status: remote.status };
    }
    return null;
  },

  async verifyAndFetchTransaction(transactionId: string) {
    return getCreemTransaction(transactionId);
  },

  verifyWebhookSignature(rawBody: string, signatureHeader: string | null | undefined, secret: string | null | undefined): boolean {
    return verifyCreemWebhookSignature(rawBody, signatureHeader, secret);
  },
};
