/**
 * StarX-Flow Canonical Billing Plans & Entitlements Registry
 * Single authoritative source of truth for all StarX-Flow subscription plans,
 * public pricing, billing cycles, provider catalog mappings, feature flags, and quota limits.
 */

export type PlanTier = 'free' | 'starter' | 'growth' | 'pro';
export type PaidPlanTier = Exclude<PlanTier, 'free'>;
export type BillingCycle = 'monthly' | 'annual';
export type CreemBillingPeriod = 'every-month' | 'every-year';

export interface PlanLimits {
  // Application / CRM quotas
  ai_conversations: number;
  contacts: number;
  team_members: number;
  calendars: number;
  workflows: number; // -1 for unlimited
  sms_messages: number;
  voice_minutes: number;

  // Ingestion & Event bus quotas
  ai_requests: number;
  ai_tokens: number;
  whatsapp_messages: number;
  email_messages: number;
  instagram_messages: number;
  messenger_messages: number;
  web_chat_messages: number;
  receptionist_jobs: number;
  knowledge_ingestion_mb: number;
  workflow_executions: number;
  lead_finder_searches?: number;
}

export interface CanonicalPlan {
  id: PlanTier;
  name: string;
  price: number; // Monthly price in USD dollars (integer)
  priceInCents: number; // Monthly minor units for safe financial accounting
  annualPrice: number; // Annual price in USD dollars (2 months free)
  annualPriceInCents: number; // Annual minor units for safe financial accounting
  interval: 'month';
  currency: 'USD';
  description: string;
  popular?: boolean;
  externalProductIds: {
    monthly: string;
    annual: string;
  };
  features: string[];
  limits: PlanLimits;
}

export interface PlanBillingSpec {
  plan: CanonicalPlan;
  planId: PaidPlanTier;
  billingCycle: BillingCycle;
  billingPeriod: CreemBillingPeriod;
  price: number;
  priceInCents: number;
  currency: 'USD';
  externalProductId: string;
  configuredProductId?: string;
}

export const CREEM_EXTERNAL_PRODUCT_IDS: Record<PaidPlanTier, Record<BillingCycle, string>> = {
  starter: {
    monthly: 'starx-flow-starter-monthly',
    annual: 'starx-flow-starter-annual',
  },
  growth: {
    monthly: 'starx-flow-growth-monthly',
    annual: 'starx-flow-growth-annual',
  },
  pro: {
    monthly: 'starx-flow-pro-monthly',
    annual: 'starx-flow-pro-annual',
  },
};

export const CANONICAL_PLANS: Record<PlanTier, CanonicalPlan> = {
  free: {
    id: 'free',
    name: 'Free Trial',
    price: 0,
    priceInCents: 0,
    annualPrice: 0,
    annualPriceInCents: 0,
    interval: 'month',
    currency: 'USD',
    description: '14-day evaluation with essential receptionist and booking features.',
    externalProductIds: {
      monthly: '',
      annual: '',
    },
    features: [
      '1 WhatsApp AI Receptionist (Trial)',
      'Up to 50 bookings/month',
      'Google Calendar Sync',
      'Basic CRM contact capture',
      'Standard email support',
    ],
    limits: {
      ai_conversations: 50,
      contacts: 100,
      team_members: 1,
      calendars: 1,
      workflows: 2,
      sms_messages: 10,
      voice_minutes: 5,
      ai_requests: 50,
      ai_tokens: 100000,
      whatsapp_messages: 20,
      email_messages: 50,
      instagram_messages: 50,
      messenger_messages: 50,
      web_chat_messages: 100,
      receptionist_jobs: 20,
      knowledge_ingestion_mb: 5,
      workflow_executions: 20,
      lead_finder_searches: 10,
    },
  },
  starter: {
    id: 'starter',
    name: 'Starter',
    price: 29,
    priceInCents: 2900,
    annualPrice: 290,
    annualPriceInCents: 29000,
    interval: 'month',
    currency: 'USD',
    description: 'Ideal for solo wellness, coaching, or beauty practitioners.',
    externalProductIds: CREEM_EXTERNAL_PRODUCT_IDS.starter,
    features: [
      '1 WhatsApp AI Receptionist',
      'Up to 150 bookings/month',
      'Google Calendar & Outlook Sync',
      'Digital waivers & intake forms',
      'Basic CRM dashboards',
      'Email support',
    ],
    limits: {
      ai_conversations: 500,
      contacts: 1000,
      team_members: 3,
      calendars: 3,
      workflows: 10,
      sms_messages: 200,
      voice_minutes: 60,
      ai_requests: 1000,
      ai_tokens: 2000000,
      whatsapp_messages: 500,
      email_messages: 1000,
      instagram_messages: 1000,
      messenger_messages: 1000,
      web_chat_messages: 2000,
      receptionist_jobs: 500,
      knowledge_ingestion_mb: 25,
      workflow_executions: 200,
      lead_finder_searches: 50,
    },
  },
  growth: {
    id: 'growth',
    name: 'Growth',
    price: 59,
    priceInCents: 5900,
    annualPrice: 590,
    annualPriceInCents: 59000,
    interval: 'month',
    currency: 'USD',
    popular: true,
    description: 'Best for established gyms, clinics, and multi-staff salons/spas.',
    externalProductIds: CREEM_EXTERNAL_PRODUCT_IDS.growth,
    features: [
      '3 WhatsApp AI Receptionists',
      'Unlimited bookings/month',
      'Google Review Booster & CRM sequences',
      'Automated no-show recovery',
      'Staff calendar utilization logs',
      'Priority email support',
    ],
    limits: {
      ai_conversations: 5000,
      contacts: 5000,
      team_members: 10,
      calendars: 10,
      workflows: 50,
      sms_messages: 1000,
      voice_minutes: 120,
      ai_requests: 5000,
      ai_tokens: 10000000,
      whatsapp_messages: 2500,
      email_messages: 5000,
      instagram_messages: 5000,
      messenger_messages: 5000,
      web_chat_messages: 10000,
      receptionist_jobs: 2500,
      knowledge_ingestion_mb: 100,
      workflow_executions: 1000,
      lead_finder_searches: 250,
    },
  },
  pro: {
    id: 'pro',
    name: 'Pro',
    price: 99,
    priceInCents: 9900,
    annualPrice: 990,
    annualPriceInCents: 99000,
    interval: 'month',
    currency: 'USD',
    description: 'Best for local franchises and multi-location service groups.',
    externalProductIds: CREEM_EXTERNAL_PRODUCT_IDS.pro,
    features: [
      'Unlimited AI Receptionists',
      'Multi-location routing rules',
      'Dedicated WhatsApp numbers',
      'Custom database CRM integrations',
      'White-label calendar widgets',
      '24/7 dedicated manager support',
    ],
    limits: {
      ai_conversations: 25000,
      contacts: 25000,
      team_members: 25,
      calendars: 25,
      workflows: -1, // Unlimited
      sms_messages: 5000,
      voice_minutes: 600,
      ai_requests: 25000,
      ai_tokens: 50000000,
      whatsapp_messages: 15000,
      email_messages: 25000,
      instagram_messages: 25000,
      messenger_messages: 25000,
      web_chat_messages: 50000,
      receptionist_jobs: 15000,
      knowledge_ingestion_mb: 500,
      workflow_executions: 10000,
      lead_finder_searches: 1000,
    },
  },
};

/**
 * Normalizes any plan key or legacy alias into a validated PlanTier.
 * Gracefully handles legacy 'enterprise' and case differences.
 */
export function normalizePlanId(rawPlanId?: string | null): PlanTier {
  if (!rawPlanId) return 'free';
  const cleaned = rawPlanId.trim().toLowerCase();
  if (cleaned === 'starter') return 'starter';
  if (cleaned === 'growth') return 'growth';
  if (cleaned === 'pro' || cleaned === 'professional') return 'pro';
  if (cleaned === 'enterprise') return 'pro'; // Legacy alias mapped to Pro tier ($99)
  if (
    cleaned === 'free' ||
    cleaned === 'trial' ||
    cleaned === 'trialing' ||
    cleaned === 'free trial' ||
    cleaned === 'free-trial'
  ) return 'free';
  return 'free';
}

/**
 * Resolves a CanonicalPlan by its internal PlanTier.
 */
export function getPlanById(planId?: string | null): CanonicalPlan {
  const normalized = normalizePlanId(planId);
  return CANONICAL_PLANS[normalized];
}

/**
 * Normalizes a requested billing cycle string to 'monthly' or 'annual'.
 */
export function normalizeBillingCycle(cycle?: string | null): BillingCycle {
  const cleaned = String(cycle || '').trim().toLowerCase();
  if (cleaned === 'annual' || cleaned === 'yearly' || cleaned === 'year' || cleaned === 'every-year') {
    return 'annual';
  }
  return 'monthly';
}

/**
 * Resolves any explicitly configured Creem product ID from environment variables.
 * Evaluates dynamically from process.env so tests and runtime rotations apply cleanly.
 */
export function getConfiguredCreemProductId(
  planId: PaidPlanTier,
  billingCycle: BillingCycle = 'monthly',
): string | undefined {
  const upperPlan = planId.toUpperCase();
  const upperCycle = billingCycle.toUpperCase();
  const specific = process.env[`CREEM_PRODUCT_${upperPlan}_${upperCycle}`]?.trim();
  if (specific) return specific;
  if (billingCycle === 'monthly') {
    const legacySingle = process.env[`CREEM_PRODUCT_${upperPlan}`]?.trim();
    if (legacySingle) return legacySingle;
  }
  return undefined;
}

/**
 * Returns the billing specification for a paid plan and cycle.
 */
export function getPlanBillingSpec(
  planId?: string | null,
  billingCycleInput?: string | null,
): PlanBillingSpec | undefined {
  const normalized = normalizePlanId(planId);
  if (normalized === 'free') return undefined;
  const billingCycle = normalizeBillingCycle(billingCycleInput);
  const plan = CANONICAL_PLANS[normalized];
  const price = billingCycle === 'annual' ? plan.annualPrice : plan.price;
  const priceInCents = billingCycle === 'annual' ? plan.annualPriceInCents : plan.priceInCents;
  return {
    plan,
    planId: normalized,
    billingCycle,
    billingPeriod: billingCycle === 'annual' ? 'every-year' : 'every-month',
    price,
    priceInCents,
    currency: 'USD',
    externalProductId: plan.externalProductIds[billingCycle],
    configuredProductId: getConfiguredCreemProductId(normalized, billingCycle),
  };
}

/**
 * Reverse-lookup from a deterministic Creem external_id (e.g. starx-flow-growth-annual).
 */
export function getPlanByExternalId(
  externalId?: string | null,
): { plan: CanonicalPlan; billingCycle: BillingCycle } | undefined {
  if (!externalId) return undefined;
  const cleaned = externalId.trim().toLowerCase();
  for (const tier of ['starter', 'growth', 'pro'] as const) {
    for (const cycle of ['monthly', 'annual'] as const) {
      if (CREEM_EXTERNAL_PRODUCT_IDS[tier][cycle] === cleaned) {
        return { plan: CANONICAL_PLANS[tier], billingCycle: cycle };
      }
    }
  }
  return undefined;
}

/**
 * Reverse-lookup from a Creem Product ID or external_id to the canonical plan and cycle.
 */
export function getPlanByCreemProductId(
  productId?: string | null,
  externalId?: string | null,
): { plan: CanonicalPlan; billingCycle: BillingCycle } | undefined {
  const byExternal = getPlanByExternalId(externalId);
  if (byExternal) return byExternal;

  if (!productId) return undefined;
  const cleanedProductId = productId.trim();
  for (const tier of ['starter', 'growth', 'pro'] as const) {
    for (const cycle of ['monthly', 'annual'] as const) {
      const configured = getConfiguredCreemProductId(tier, cycle);
      if (configured && configured === cleanedProductId) {
        return { plan: CANONICAL_PLANS[tier], billingCycle: cycle };
      }
    }
  }
  return undefined;
}

/**
 * Determines whether a given plan ID represents an active paid subscription.
 */
export function isPaidPlan(planId?: string | null): boolean {
  const normalized = normalizePlanId(planId);
  return normalized !== 'free';
}

/**
 * Formats a plan's price for display (e.g. "$29/month" or "$290/year").
 */
export function formatPlanPrice(planId?: string | null, billingCycle: BillingCycle = 'monthly'): string {
  const plan = getPlanById(planId);
  if (billingCycle === 'annual' && plan.id !== 'free') {
    return `$${plan.annualPrice}/year`;
  }
  return `$${plan.price}/month`;
}
