import crypto from 'node:crypto';
import {
  CREEM_EXTERNAL_PRODUCT_IDS,
  getConfiguredCreemProductId,
  getPlanBillingSpec,
  getPlanByCreemProductId,
  type BillingCycle,
  type PaidPlanTier,
} from '@/lib/plans';
import type {
  BillingProviderAdapter,
  CheckoutRequestInput,
  CheckoutSessionResult,
  PortalSessionResult,
} from './types';

export type CreemMode = 'test' | 'live';

export interface CreemConfig {
  apiKey: string;
  mode: CreemMode;
  baseUrl: string;
  webhookSecret: string | null;
}

export interface CreemProduct {
  id: string;
  external_id?: string | null;
  name: string;
  description?: string | null;
  price: number;
  currency: string;
  billing_type?: string;
  billing_period?: string;
  status?: string;
}

export interface CreemTransaction {
  id: string;
  amount?: number;
  amount_paid?: number;
  currency?: string;
  status?: string;
  type?: string;
  order?: string | { id: string } | null;
  subscription?: string | { id: string } | null;
  customer?: string | { id: string; email?: string } | null;
  created_at?: number | string;
}

export interface CreemSubscriptionObject {
  id: string;
  status: string;
  customer?: string | { id: string; email?: string | null; name?: string | null } | null;
  product?: string | CreemProduct | null;
  current_period_start_date?: string | null;
  current_period_end_date?: string | null;
  canceled_at?: string | null;
  next_transaction_date?: string | null;
  last_transaction_id?: string | null;
  updated_at?: string | null;
  last_transaction?: CreemTransaction | null;
  metadata?: Record<string, unknown> | null;
}

const TEST_BASE_URL = 'https://test-api.creem.io';
const LIVE_BASE_URL = 'https://api.creem.io';
const PRODUCT_CACHE_TTL_MS = 10 * 60 * 1000;
const DEFAULT_TIMEOUT_MS = 15_000;

const productCache = new Map<string, { product: CreemProduct; expiresAt: number }>();

export class CreemApiError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(message: string, status = 500, code?: string) {
    super(message);
    this.name = 'CreemApiError';
    this.status = status;
    this.code = code;
  }
}

export function clearCreemProductCache(): void {
  productCache.clear();
}

export function inferCreemModeFromKey(apiKey: string): CreemMode {
  return apiKey.startsWith('creem_test_') ? 'test' : 'live';
}

export function resolveCreemConfig(): CreemConfig {
  const apiKey = (process.env.CREEM_API_KEY || '').trim();
  if (!apiKey) {
    throw new CreemApiError('Creem billing is not configured on the server.', 503, 'CREEM_NOT_CONFIGURED');
  }
  if (!apiKey.startsWith('creem_')) {
    throw new CreemApiError('Invalid Creem API key format.', 500, 'CREEM_INVALID_KEY');
  }

  const keyMode = inferCreemModeFromKey(apiKey);
  const explicitMode = (process.env.CREEM_MODE || '').trim().toLowerCase();
  if (explicitMode) {
    if (explicitMode !== 'test' && explicitMode !== 'live' && explicitMode !== 'production') {
      throw new CreemApiError(
        'Invalid CREEM_MODE configuration. Expected "live" or "test".',
        500,
        'CREEM_INVALID_MODE',
      );
    }
    const normalizedExplicit: CreemMode = explicitMode === 'production' ? 'live' : (explicitMode as CreemMode);
    if (normalizedExplicit !== keyMode) {
      throw new CreemApiError(
        `Creem environment mismatch: CREEM_MODE=${normalizedExplicit} conflicts with key mode=${keyMode}.`,
        500,
        'CREEM_MODE_MISMATCH',
      );
    }
  }

  const webhookSecret = (process.env.CREEM_WEBHOOK_SECRET || '').trim() || null;
  if (keyMode === 'live' && (explicitMode !== 'live' || process.env.CREEM_LIVE_ENABLED !== 'true' || !webhookSecret)) {
    throw new CreemApiError('Live Creem billing is disabled.', 503, 'CREEM_LIVE_DISABLED');
  }
  if (keyMode === 'test' && ['production', 'preview'].includes(process.env.VERCEL_ENV || '')) {
    throw new CreemApiError('Creem Test Mode is unavailable on this deployment.', 503, 'CREEM_TEST_ON_PRODUCTION');
  }

  return {
    apiKey,
    mode: keyMode,
    baseUrl: keyMode === 'test' ? TEST_BASE_URL : LIVE_BASE_URL,
    webhookSecret,
  };
}

/**
 * Verifies Creem's `creem-signature` HMAC-SHA256 hex header against the raw request payload.
 */
export function verifyCreemWebhookSignature(
  rawBody: string,
  signatureHeader: string | null | undefined,
  secret: string | null | undefined,
): boolean {
  if (!rawBody || !signatureHeader || !secret) {
    return false;
  }

  const normalizedIncoming = signatureHeader
    .trim()
    .replace(/^sha256=/i, '')
    .toLowerCase();

  if (!/^[a-f0-9]{64}$/.test(normalizedIncoming)) {
    return false;
  }

  const expectedHex = crypto
    .createHmac('sha256', secret)
    .update(rawBody, 'utf8')
    .digest('hex')
    .toLowerCase();

  const expectedBuf = Buffer.from(expectedHex, 'utf8');
  const incomingBuf = Buffer.from(normalizedIncoming, 'utf8');
  if (expectedBuf.length !== incomingBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, incomingBuf);
}

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function creemRequest<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
    body?: Record<string, unknown>;
    retries?: number;
  } = {},
): Promise<T> {
  const { apiKey, baseUrl } = resolveCreemConfig();
  const method = options.method || 'GET';
  const maxRetries = options.retries ?? (method === 'GET' ? 2 : 0);

  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);

    try {
      const response = await fetch(`${baseUrl}${path}`, {
        method,
        headers: {
          'x-api-key': apiKey,
          'Content-Type': 'application/json',
        },
        body: options.body ? JSON.stringify(options.body) : undefined,
        signal: controller.signal,
      });

      clearTimeout(timer);

      const text = await response.text();
      let json: unknown = null;
      if (text) {
        try {
          json = JSON.parse(text);
        } catch {
          json = { message: text };
        }
      }

      if (response.ok) {
        return json as T;
      }

      const message =
        typeof json === 'object' && json !== null && 'message' in json
          ? Array.isArray((json as { message: unknown }).message)
            ? (json as { message: string[] }).message.join('; ')
            : String((json as { message: unknown }).message)
          : `Creem API error (HTTP ${response.status})`;

      const retryable = response.status === 429 || response.status >= 500;
      if (retryable && attempt < maxRetries) {
        await sleep(250 * 2 ** attempt);
        continue;
      }

      throw new CreemApiError(message, response.status);
    } catch (err) {
      clearTimeout(timer);
      lastError = err;
      if (err instanceof CreemApiError) {
        throw err;
      }
      if (attempt < maxRetries) {
        await sleep(250 * 2 ** attempt);
        continue;
      }
    }
  }

  throw lastError instanceof Error
    ? new CreemApiError(lastError.message, 502, 'CREEM_NETWORK_ERROR')
    : new CreemApiError('Creem request failed.', 502, 'CREEM_NETWORK_ERROR');
}

export async function getCreemProduct(productId: string): Promise<CreemProduct> {
  return creemRequest<CreemProduct>(`/v1/products?product_id=${encodeURIComponent(productId)}`);
}

export async function searchCreemProducts(pageNumber = 1, pageSize = 50): Promise<CreemProduct[]> {
  const data = await creemRequest<{ items?: CreemProduct[] }>(
    `/v1/products/search?page_number=${pageNumber}&page_size=${pageSize}`,
  );
  return Array.isArray(data?.items) ? data.items : [];
}

/**
 * Resolves or idempotently provisions a subscription product in Creem via `external_id`.
 * Never creates duplicate catalog products when retried.
 */
export async function ensureCreemProduct(
  planId: PaidPlanTier,
  billingCycle: BillingCycle = 'monthly',
): Promise<CreemProduct> {
  const config = resolveCreemConfig();
  const spec = getPlanBillingSpec(planId, billingCycle);
  if (!spec) {
    throw new CreemApiError(`Unsupported paid plan "${planId}".`, 400);
  }

  const configuredId = config.mode === 'live' ? getConfiguredCreemProductId(planId, billingCycle) : undefined;
  const cacheKey = `${config.mode}:${spec.externalProductId}`;
  const cached = productCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.product;
  }

  const matchesSpec = (item: CreemProduct) =>
    Boolean(item.id) && item.price === spec.priceInCents &&
    item.currency?.toUpperCase() === spec.currency &&
    item.billing_type === 'recurring' && item.billing_period === spec.billingPeriod &&
    item.status !== 'archived';

  const products = configuredId ? [await getCreemProduct(configuredId)] : await searchCreemProducts();
  const existing = products.find((item) =>
    (configuredId ? item.id === configuredId : item.external_id === spec.externalProductId) && matchesSpec(item),
  );
  if (existing) {
    productCache.set(cacheKey, { product: existing, expiresAt: Date.now() + PRODUCT_CACHE_TTL_MS });
    return existing;
  }
  if (configuredId || config.mode === 'live' || products.some((item) => item.external_id === spec.externalProductId)) {
    throw new CreemApiError(`Creem product for ${spec.externalProductId} does not match the approved price and cadence.`, 503);
  }

  const cycleLabel = billingCycle === 'annual' ? 'Annual' : 'Monthly';
  const created = await creemRequest<CreemProduct>('/v1/products', {
    method: 'POST',
    body: {
      external_id: spec.externalProductId,
      name: `StarX Flow ${spec.plan.name} (${cycleLabel})`,
      description: spec.plan.description,
      price: spec.priceInCents,
      currency: spec.currency,
      billing_type: 'recurring',
      billing_period: spec.billingPeriod,
      tax_category: 'saas',
      tax_mode: 'exclusive',
    },
  });

  if (!created || !matchesSpec(created)) {
    throw new CreemApiError(`Creem failed to return product ID for ${spec.externalProductId}.`, 502);
  }

  productCache.set(cacheKey, { product: created, expiresAt: Date.now() + PRODUCT_CACHE_TTL_MS });
  return created;
}

export async function ensureAllCreemCatalogProducts(): Promise<Record<string, CreemProduct>> {
  const results: Record<string, CreemProduct> = {};
  for (const tier of ['single_platform', 'starter', 'growth', 'pro'] as const) {
    for (const cycle of ['monthly', 'annual'] as const) {
      const externalId = CREEM_EXTERNAL_PRODUCT_IDS[tier][cycle];
      results[externalId] = await ensureCreemProduct(tier, cycle);
    }
  }
  return results;
}

/**
 * Resolves an internal StarX Flow plan tier & cycle from a Creem product reference,
 * consulting live product metadata from Creem if not matched locally by env or external_id.
 */
export async function resolvePlanFromCreemProduct(
  productRef: string | Partial<CreemProduct> | null | undefined,
): Promise<{ planId: PaidPlanTier; billingCycle: BillingCycle } | undefined> {
  if (!productRef) return undefined;

  const productId = typeof productRef === 'string' ? productRef : productRef.id;
  const externalId = typeof productRef === 'string' ? undefined : productRef.external_id;
  const direct = getPlanByCreemProductId(productId, externalId);
  if (direct && direct.plan.id !== 'free') {
    return { planId: direct.plan.id as PaidPlanTier, billingCycle: direct.billingCycle };
  }

  if (productId) {
    const remote = await getCreemProduct(productId);
    const fromRemote = getPlanByCreemProductId(remote.id, remote.external_id);
    if (fromRemote && fromRemote.plan.id !== 'free') {
      return { planId: fromRemote.plan.id as PaidPlanTier, billingCycle: fromRemote.billingCycle };
    }
  }

  return undefined;
}

export function isCreemHostedUrl(value: string | undefined): value is string {
  if (!value) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password &&
      (url.hostname === 'creem.io' || url.hostname.endsWith('.creem.io'));
  } catch {
    return false;
  }
}

export async function createCreemCheckoutSession(
  input: CheckoutRequestInput,
): Promise<CheckoutSessionResult> {
  const config = resolveCreemConfig();
  const product = await ensureCreemProduct(input.planId, input.billingCycle);
  const requestId = input.requestId || `sxf:${input.actor.organizationId}:${input.planId}:${input.billingCycle}:${crypto.randomUUID()}`;

  const defaultSuccessUrl = input.originUrl
    ? `${input.originUrl.replace(/\/$/, '')}/dashboard/settings?checkout=success`
    : undefined;
  const successUrl = input.successUrl || defaultSuccessUrl;

  const payload: Record<string, unknown> = {
    product_id: product.id,
    request_id: requestId,
    customer: {
      email: input.actor.email,
    },
    metadata: {
      referenceId: input.actor.organizationId,
      organization_id: input.actor.organizationId,
      tenant_id: input.actor.organizationId,
      user_id: input.actor.userId,
      plan_id: input.planId,
      billing_cycle: input.billingCycle,
      selected_platform: input.selectedPlatform ?? null,
      email: input.actor.email,
    },
  };

  if (successUrl) {
    payload.success_url = successUrl;
  }
  if (input.discountCode?.trim()) {
    payload.discount_code = input.discountCode.trim();
  }

  const checkout = await creemRequest<{ id?: string; checkout_url?: string }>('/v1/checkouts', {
    method: 'POST',
    body: payload,
    retries: 1,
  });

  if (!isCreemHostedUrl(checkout?.checkout_url) || !checkout?.id) {
    throw new CreemApiError('Creem checkout did not return a hosted checkout URL.', 502);
  }

  return {
    checkoutId: checkout.id,
    url: checkout.checkout_url,
    productId: product.id,
    planId: input.planId,
    billingCycle: input.billingCycle,
    mode: config.mode,
  };
}

export function getCreemCheckout(checkoutId: string): Promise<{
  id: string;
  request_id?: string;
  status: string;
  checkout_url?: string;
}> {
  return creemRequest(`/v1/checkouts?checkout_id=${encodeURIComponent(checkoutId)}`);
}

export async function createCreemCustomerPortal(customerId: string): Promise<PortalSessionResult> {
  const config = resolveCreemConfig();
  const cleanId = customerId.trim();
  if (!cleanId) {
    throw new CreemApiError('Customer ID is required to create a billing portal session.', 400);
  }

  const portal = await creemRequest<{ customer_portal_link?: string }>('/v1/customers/billing', {
    method: 'POST',
    body: { customer_id: cleanId },
  });

  if (!isCreemHostedUrl(portal?.customer_portal_link)) {
    throw new CreemApiError('Creem did not return a customer portal link.', 502);
  }

  return {
    url: portal.customer_portal_link,
    mode: config.mode,
  };
}

export async function getCreemSubscription(subscriptionId: string): Promise<CreemSubscriptionObject> {
  return creemRequest<CreemSubscriptionObject>(
    `/v1/subscriptions?subscription_id=${encodeURIComponent(subscriptionId)}`,
  );
}

export async function upgradeCreemSubscription(
  subscriptionId: string,
  targetPlanId: PaidPlanTier,
  billingCycle: BillingCycle,
  updateBehavior: 'proration-charge-immediately' | 'proration-charge' | 'proration-none' = 'proration-charge-immediately',
): Promise<CreemSubscriptionObject> {
  const product = await ensureCreemProduct(targetPlanId, billingCycle);
  return creemRequest<CreemSubscriptionObject>(
    `/v1/subscriptions/${encodeURIComponent(subscriptionId)}/upgrade`,
    {
      method: 'POST',
      body: {
        product_id: product.id,
        update_behavior: updateBehavior,
      },
    },
  );
}

export async function cancelCreemSubscription(
  subscriptionId: string,
  mode: 'scheduled' | 'immediate' = 'scheduled',
): Promise<CreemSubscriptionObject> {
  return creemRequest<CreemSubscriptionObject>(
    `/v1/subscriptions/${encodeURIComponent(subscriptionId)}/cancel`,
    {
      method: 'POST',
      body: {
        mode,
        onExecute: 'cancel',
      },
    },
  );
}

export async function pauseCreemSubscription(subscriptionId: string): Promise<CreemSubscriptionObject> {
  return creemRequest<CreemSubscriptionObject>(
    `/v1/subscriptions/${encodeURIComponent(subscriptionId)}/pause`,
    { method: 'POST' },
  );
}

export async function resumeCreemSubscription(subscriptionId: string): Promise<CreemSubscriptionObject> {
  return creemRequest<CreemSubscriptionObject>(
    `/v1/subscriptions/${encodeURIComponent(subscriptionId)}/resume`,
    { method: 'POST' },
  );
}

export function getCreemTransaction(transactionId: string): Promise<CreemTransaction> {
  return creemRequest<CreemTransaction>(`/v1/transactions?transaction_id=${encodeURIComponent(transactionId)}`);
}

export async function listCreemTransactions(params: {
  customerId?: string;
  orderId?: string;
  productId?: string;
  pageNumber?: number;
  pageSize?: number;
}): Promise<CreemTransaction[]> {
  const qs = new URLSearchParams();
  if (params.customerId) qs.set('customer_id', params.customerId);
  if (params.orderId) qs.set('order_id', params.orderId);
  if (params.productId) qs.set('product_id', params.productId);
  qs.set('page_number', String(params.pageNumber ?? 1));
  qs.set('page_size', String(params.pageSize ?? 25));

  const res = await creemRequest<{ items?: CreemTransaction[] }>(`/v1/transactions/search?${qs.toString()}`);
  return Array.isArray(res?.items) ? res.items : [];
}

export async function createCreemRefund(
  transactionId: string,
): Promise<{ id: string; status: string; amount?: number }> {
  return creemRequest<{ id: string; status: string; amount?: number }>('/v1/refunds', {
    method: 'POST',
    body: { transaction_id: transactionId },
  });
}

export const creemBillingAdapter: BillingProviderAdapter = {
  providerId: 'creem',
  createCheckout: createCreemCheckoutSession,
  createCustomerPortal: createCreemCustomerPortal,
  async upgradeSubscription(subscriptionId, targetPlanId, billingCycle) {
    const sub = await upgradeCreemSubscription(subscriptionId, targetPlanId, billingCycle);
    const productId = typeof sub.product === 'string' ? sub.product : sub.product?.id;
    return {
      id: sub.id,
      status: sub.status,
      productId,
      currentPeriodEnd: sub.current_period_end_date ?? null,
    };
  },
  async cancelSubscription(subscriptionId, mode) {
    const sub = await cancelCreemSubscription(subscriptionId, mode);
    return {
      id: sub.id,
      status: sub.status,
      cancelAt: sub.canceled_at ?? sub.current_period_end_date ?? null,
      currentPeriodEnd: sub.current_period_end_date ?? null,
    };
  },
  async pauseSubscription(subscriptionId) {
    const sub = await pauseCreemSubscription(subscriptionId);
    return { id: sub.id, status: sub.status };
  },
  async resumeSubscription(subscriptionId) {
    const sub = await resumeCreemSubscription(subscriptionId);
    return {
      id: sub.id,
      status: sub.status,
      currentPeriodEnd: sub.current_period_end_date ?? null,
    };
  },
};
