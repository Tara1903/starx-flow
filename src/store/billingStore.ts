import { create } from 'zustand';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { CANONICAL_PLANS, normalizePlanId, PlanTier, type PlatformChannel } from '../lib/plans';

/* ──────────────────────────────────────────────
   PLAN DEFINITIONS (Synchronized with Canonical Plans)
   ────────────────────────────────────────────── */

export interface PlanLimits {
  ai_conversations: number;
  contacts: number;
  team_members: number;
  calendars: number;
  workflows: number;
  sms_messages: number;
  voice_minutes: number;
}

export interface PlanDefinition {
  name: string;
  price: number;
  limits: PlanLimits;
}

export const PLANS: Record<string, PlanDefinition> = {
  free: {
    name: CANONICAL_PLANS.free.name,
    price: CANONICAL_PLANS.free.price,
    limits: {
      ai_conversations: CANONICAL_PLANS.free.limits.ai_conversations,
      contacts: CANONICAL_PLANS.free.limits.contacts,
      team_members: CANONICAL_PLANS.free.limits.team_members,
      calendars: CANONICAL_PLANS.free.limits.calendars,
      workflows: CANONICAL_PLANS.free.limits.workflows,
      sms_messages: CANONICAL_PLANS.free.limits.sms_messages,
      voice_minutes: CANONICAL_PLANS.free.limits.voice_minutes,
    },
  },
  single_platform: {
    name: CANONICAL_PLANS.single_platform.name,
    price: CANONICAL_PLANS.single_platform.price,
    limits: {
      ai_conversations: CANONICAL_PLANS.single_platform.limits.ai_conversations,
      contacts: CANONICAL_PLANS.single_platform.limits.contacts,
      team_members: CANONICAL_PLANS.single_platform.limits.team_members,
      calendars: CANONICAL_PLANS.single_platform.limits.calendars,
      workflows: CANONICAL_PLANS.single_platform.limits.workflows,
      sms_messages: CANONICAL_PLANS.single_platform.limits.sms_messages,
      voice_minutes: CANONICAL_PLANS.single_platform.limits.voice_minutes,
    },
  },
  starter: {
    name: CANONICAL_PLANS.starter.name,
    price: CANONICAL_PLANS.starter.price,
    limits: {
      ai_conversations: CANONICAL_PLANS.starter.limits.ai_conversations,
      contacts: CANONICAL_PLANS.starter.limits.contacts,
      team_members: CANONICAL_PLANS.starter.limits.team_members,
      calendars: CANONICAL_PLANS.starter.limits.calendars,
      workflows: CANONICAL_PLANS.starter.limits.workflows,
      sms_messages: CANONICAL_PLANS.starter.limits.sms_messages,
      voice_minutes: CANONICAL_PLANS.starter.limits.voice_minutes,
    },
  },
  growth: {
    name: CANONICAL_PLANS.growth.name,
    price: CANONICAL_PLANS.growth.price,
    limits: {
      ai_conversations: CANONICAL_PLANS.growth.limits.ai_conversations,
      contacts: CANONICAL_PLANS.growth.limits.contacts,
      team_members: CANONICAL_PLANS.growth.limits.team_members,
      calendars: CANONICAL_PLANS.growth.limits.calendars,
      workflows: CANONICAL_PLANS.growth.limits.workflows,
      sms_messages: CANONICAL_PLANS.growth.limits.sms_messages,
      voice_minutes: CANONICAL_PLANS.growth.limits.voice_minutes,
    },
  },
  pro: {
    name: CANONICAL_PLANS.pro.name,
    price: CANONICAL_PLANS.pro.price,
    limits: {
      ai_conversations: CANONICAL_PLANS.pro.limits.ai_conversations,
      contacts: CANONICAL_PLANS.pro.limits.contacts,
      team_members: CANONICAL_PLANS.pro.limits.team_members,
      calendars: CANONICAL_PLANS.pro.limits.calendars,
      workflows: CANONICAL_PLANS.pro.limits.workflows,
      sms_messages: CANONICAL_PLANS.pro.limits.sms_messages,
      voice_minutes: CANONICAL_PLANS.pro.limits.voice_minutes,
    },
  },
  // Backwards-compatible legacy alias
  enterprise: {
    name: CANONICAL_PLANS.pro.name,
    price: CANONICAL_PLANS.pro.price,
    limits: {
      ai_conversations: CANONICAL_PLANS.pro.limits.ai_conversations,
      contacts: CANONICAL_PLANS.pro.limits.contacts,
      team_members: CANONICAL_PLANS.pro.limits.team_members,
      calendars: CANONICAL_PLANS.pro.limits.calendars,
      workflows: CANONICAL_PLANS.pro.limits.workflows,
      sms_messages: CANONICAL_PLANS.pro.limits.sms_messages,
      voice_minutes: CANONICAL_PLANS.pro.limits.voice_minutes,
    },
  },
} as const;

/* ──────────────────────────────────────────────
   TYPES
   ────────────────────────────────────────────── */

export type BillingProviderType = 'creem' | 'legacy_manual' | 'polar' | 'none';
export type BillingCycleType = 'monthly' | 'annual';

export interface Subscription {
  id: string;
  userId: string;
  billingProvider: BillingProviderType;
  providerCustomerId: string | null;
  providerSubscriptionId: string | null;
  providerProductId: string | null;
  planId: string;
  selectedPlatform: PlatformChannel | null;
  status: 'trial' | 'trialing' | 'active' | 'past_due' | 'cancelled' | 'expired' | 'paused' | 'unpaid' | 'incomplete';
  billingCycle: BillingCycleType;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  trialEnd: string | null;
  cancelAt: string | null;
  cancelledAt: string | null;
  cancelAtPeriodEnd: boolean;
  cancellationReason: string | null;
  amount: number;
  currency: string;
  createdAt: string;
  updatedAt: string;
}

export interface Invoice {
  id: string;
  userId: string | null;
  subscriptionId: string | null;
  billingProvider: BillingProviderType;
  providerOrderId: string | null;
  providerInvoiceId: string | null;
  amount: number;
  currency: string;
  status: 'draft' | 'open' | 'paid' | 'void' | 'uncollectible' | 'refunded' | 'disputed';
  periodStart: string | null;
  periodEnd: string | null;
  paidAt: string | null;
  receiptUrl: string | null;
  createdAt: string;
}

export interface UsageSummary {
  ai_conversations: number;
  contacts: number;
  team_members: number;
  calendars: number;
  workflows: number;
  sms_messages: number;
  voice_minutes: number;
}

interface BillingState {
  subscription: Subscription | null;
  invoices: Invoice[];
  usageSummary: UsageSummary;
  isLoading: boolean;

  fetchSubscription: () => Promise<void>;
  fetchInvoices: () => Promise<void>;
  fetchUsage: () => Promise<void>;
  createCheckout: (
    planId: string,
    billingCycle?: BillingCycleType,
    selectedPlatform?: PlatformChannel,
  ) => Promise<{ url?: string; error: string | null }>;
  manageSubscription: (
    action: 'upgrade' | 'downgrade' | 'cancel' | 'pause' | 'resume',
    options?: {
      planId?: string;
      billingCycle?: BillingCycleType;
      selectedPlatform?: PlatformChannel;
      cancelMode?: 'scheduled' | 'immediate';
    },
  ) => Promise<{ error: string | null; status?: string; planId?: string }>;
  openCustomerPortal: () => Promise<{ url?: string; error: string | null }>;
  resetBillingStore: () => void;
}

/* ──────────────────────────────────────────────
   DB → TS CONVERTERS
   ────────────────────────────────────────────── */

function dbRowToSubscription(row: Record<string, unknown>): Subscription {
  return {
    id: row.id as string,
    userId: row.user_id as string,
    billingProvider: ((row.billing_provider as BillingProviderType) || 'creem'),
    providerCustomerId: ((row.provider_customer_id as string) || (row.polar_customer_id as string) || null),
    providerSubscriptionId: ((row.provider_subscription_id as string) || (row.polar_subscription_id as string) || null),
    providerProductId: ((row.provider_product_id as string) || (row.polar_product_id as string) || null),
    planId: normalizePlanId(row.plan_id as string),
    selectedPlatform: (row.selected_platform as PlatformChannel | null) || null,
    status: (row.status as Subscription['status']) || 'trialing',
    billingCycle: row.billing_cycle === 'annual' ? 'annual' : 'monthly',
    currentPeriodStart: (row.current_period_start as string) || null,
    currentPeriodEnd: (row.current_period_end as string) || null,
    trialEnd: (row.trial_end as string) || null,
    cancelAt: (row.cancel_at as string) || null,
    cancelledAt: (row.cancelled_at as string) || null,
    cancelAtPeriodEnd: Boolean(row.cancel_at_period_end),
    cancellationReason: (row.cancellation_reason as string) || null,
    amount: Number(row.amount) || 0,
    currency: ((row.currency as string) || 'USD').toUpperCase(),
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  };
}

function dbRowToInvoice(row: Record<string, unknown>): Invoice {
  return {
    id: row.id as string,
    userId: (row.user_id as string) || null,
    subscriptionId: (row.subscription_id as string) || null,
    billingProvider: ((row.billing_provider as BillingProviderType) || 'creem'),
    providerOrderId: ((row.provider_order_id as string) || (row.polar_order_id as string) || null),
    providerInvoiceId: ((row.provider_invoice_id as string) || (row.polar_invoice_id as string) || null),
    amount: Number(row.amount) || 0,
    currency: ((row.currency as string) || 'USD').toUpperCase(),
    status: (row.status as Invoice['status']) || 'draft',
    periodStart: (row.period_start as string) || null,
    periodEnd: (row.period_end as string) || null,
    paidAt: (row.paid_at as string) || null,
    receiptUrl: ((row.receipt_url as string) || (row.hosted_invoice_url as string) || null),
    createdAt: row.created_at as string,
  };
}

/* ──────────────────────────────────────────────
   DEFAULT STATE
   ────────────────────────────────────────────── */

const DEFAULT_USAGE: UsageSummary = {
  ai_conversations: 0,
  contacts: 0,
  team_members: 0,
  calendars: 0,
  workflows: 0,
  sms_messages: 0,
  voice_minutes: 0,
};

async function selectedBillingWorkspace(accessToken: string): Promise<string | null> {
  const response = await fetch('/api/team/workspaces', {
    headers: { Authorization: `Bearer ${accessToken}` }, cache: 'no-store',
  });
  if (!response.ok) throw new Error('Could not verify selected billing workspace');
  const data = await response.json() as { organizationId?: string | null };
  return data.organizationId ?? null;
}

/* ──────────────────────────────────────────────
   STORE
   ────────────────────────────────────────────── */

export const useBillingStore = create<BillingState>((set, get) => ({
  subscription: null,
  invoices: [],
  usageSummary: { ...DEFAULT_USAGE },
  isLoading: false,

  /* ─── FETCH SUBSCRIPTION ─── */
  fetchSubscription: async () => {
    if (!isSupabaseConfigured) return;

    const { data: { session } } = await supabase.auth.getSession();
    const userId = session?.user?.id;
    if (!userId || !session?.access_token) return;

    set({ isLoading: true });

    try {
      const organizationId = await selectedBillingWorkspace(session.access_token);
      if (!organizationId) {
        set({ subscription: null, isLoading: false });
        return;
      }
      const { data, error } = await supabase
        .from('subscriptions')
        .select('*')
        .eq('organization_id', organizationId)
        .in('status', ['trial', 'trialing', 'active', 'past_due', 'paused', 'unpaid', 'incomplete'])
        .order('updated_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error) {
        console.error('[StarX Billing] Fetch subscription error:', error);
        set({ isLoading: false });
        return;
      }

      set({
        subscription: data ? dbRowToSubscription(data) : null,
        isLoading: false,
      });
    } catch (e) {
      console.error('[StarX Billing] Fetch subscription exception:', e);
      set({ isLoading: false });
    }
  },

  /* ─── FETCH INVOICES ─── */
  fetchInvoices: async () => {
    if (!isSupabaseConfigured) return;

    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) return;

    try {
      const response = await fetch('/api/billing/invoices', {
        headers: { Authorization: `Bearer ${session.access_token}` },
        cache: 'no-store',
      });
      if (response.ok) {
        const body = await response.json() as { invoices?: Invoice[] };
        if (Array.isArray(body.invoices)) {
          set({ invoices: body.invoices });
          return;
        }
      }

      const organizationId = await selectedBillingWorkspace(session.access_token);
      if (!organizationId) { set({ invoices: [] }); return; }
      const { data, error } = await supabase
        .from('invoices')
        .select('*')
        .eq('organization_id', organizationId)
        .order('created_at', { ascending: false })
        .limit(50);

      if (!error && data) {
        set({ invoices: data.map(dbRowToInvoice) });
      }
    } catch (e) {
      console.error('[StarX Billing] Fetch invoices exception:', e);
    }
  },

  /* ─── FETCH USAGE ─── */
  fetchUsage: async () => {
    if (!isSupabaseConfigured) return;

    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) { set({ usageSummary: { ...DEFAULT_USAGE } }); return; }

    try {
      const response = await fetch('/api/usage/summary', {
        headers: { Authorization: `Bearer ${session.access_token}` }, cache: 'no-store',
      });
      if (!response.ok) throw new Error('Could not load workspace usage');
      const body = await response.json() as {
        summary?: { metrics?: Record<string, { currentUsage: number }> };
      };
      const metrics = body.summary?.metrics;
      if (!metrics) throw new Error('Workspace usage response was incomplete');
      const summary: UsageSummary = { ...DEFAULT_USAGE };
      for (const key of Object.keys(summary) as Array<keyof UsageSummary>) {
        summary[key] = metrics[key]?.currentUsage ?? 0;
      }
      set({ usageSummary: summary });
    } catch (e) {
      console.error('[StarX Billing] Fetch usage exception:', e);
      set({ usageSummary: { ...DEFAULT_USAGE } });
    }
  },

  /* ─── CREEM HOSTED CHECKOUT ─── */
  createCheckout: async (planId: string, billingCycle: BillingCycleType = 'monthly', selectedPlatform?: PlatformChannel) => {
    if (!isSupabaseConfigured) return { error: 'Supabase is not configured.' };
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) return { error: 'Please log in to initiate checkout.' };

    try {
      const res = await fetch('/api/billing/checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ planId, billingCycle, ...(selectedPlatform ? { selectedPlatform } : {}) }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { error: data.error || 'Failed to initiate checkout.' };
      }
      if (data.url) {
        window.location.href = data.url;
        return { url: data.url, error: null };
      }
      return { error: 'No checkout URL returned.' };
    } catch (err: unknown) {
      return { error: err instanceof Error ? err.message : 'Network error initiating checkout.' };
    }
  },

  /* ─── CREEM SUBSCRIPTION MANAGEMENT ─── */
  manageSubscription: async (action, options) => {
    if (!isSupabaseConfigured) return { error: 'Supabase is not configured.' };
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) return { error: 'Please log in to manage subscriptions.' };

    try {
      const res = await fetch('/api/billing/subscription', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ action, ...options }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { error: data.error || 'Failed to update subscription.' };
      }
      await get().fetchSubscription();
      return { error: null, status: data.status, planId: data.planId };
    } catch (err: unknown) {
      return { error: err instanceof Error ? err.message : 'Network error updating subscription.' };
    }
  },

  /* ─── CREEM CUSTOMER PORTAL ─── */
  openCustomerPortal: async () => {
    if (!isSupabaseConfigured) return { error: 'Supabase is not configured.' };
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) return { error: 'Please log in to manage billing.' };

    try {
      const res = await fetch('/api/billing/portal', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
      });
      const data = await res.json();
      if (!res.ok) {
        return { error: data.error || 'Failed to open customer portal.' };
      }
      if (data.url) {
        window.location.href = data.url;
        return { url: data.url, error: null };
      }
      return { error: 'No customer portal URL returned.' };
    } catch (err: unknown) {
      return { error: err instanceof Error ? err.message : 'Network error opening portal.' };
    }
  },

  /* ─── RESET ─── */
  resetBillingStore: () => {
    set({
      subscription: null,
      invoices: [],
      usageSummary: { ...DEFAULT_USAGE },
      isLoading: false,
    });
  },
}));
