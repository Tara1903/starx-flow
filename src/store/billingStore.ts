import { create } from 'zustand';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { CANONICAL_PLANS, normalizePlanId, PlanTier } from '../lib/plans';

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

export interface Subscription {
  id: string;
  userId: string;
  billingProvider?: 'polar' | 'stripe';
  polarCustomerId?: string | null;
  polarSubscriptionId?: string | null;
  polarProductId?: string | null;
  polarPriceId?: string | null;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
  planId: string;
  status: 'trialing' | 'active' | 'past_due' | 'cancelled' | 'paused';
  billingCycle: string;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  trialEnd: string | null;
  cancelAt: string | null;
  cancelledAt: string | null;
  cancellationReason: string | null;
  amount: number;
  currency: string;
  createdAt: string;
  updatedAt: string;
}

export interface Invoice {
  id: string;
  userId: string;
  subscriptionId: string | null;
  billingProvider?: 'polar' | 'stripe';
  polarOrderId?: string | null;
  polarInvoiceId?: string | null;
  stripeInvoiceId: string | null;
  amount: number;
  currency: string;
  status: 'draft' | 'open' | 'paid' | 'void' | 'uncollectible';
  periodStart: string | null;
  periodEnd: string | null;
  paidAt: string | null;
  hostedInvoiceUrl: string | null;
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
  createPolarCheckout: (planId: string) => Promise<{ url?: string; error: string | null }>;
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
    billingProvider: (row.billing_provider as 'polar' | 'stripe') || 'polar',
    polarCustomerId: (row.polar_customer_id as string) || null,
    polarSubscriptionId: (row.polar_subscription_id as string) || null,
    polarProductId: (row.polar_product_id as string) || null,
    polarPriceId: (row.polar_price_id as string) || null,
    stripeCustomerId: (row.stripe_customer_id as string) || null,
    stripeSubscriptionId: (row.stripe_subscription_id as string) || null,
    planId: normalizePlanId(row.plan_id as string),
    status: (row.status as Subscription['status']) || 'trialing',
    billingCycle: (row.billing_cycle as string) || 'monthly',
    currentPeriodStart: (row.current_period_start as string) || null,
    currentPeriodEnd: (row.current_period_end as string) || null,
    trialEnd: (row.trial_end as string) || null,
    cancelAt: (row.cancel_at as string) || null,
    cancelledAt: (row.cancelled_at as string) || null,
    cancellationReason: (row.cancellation_reason as string) || null,
    amount: Number(row.amount) || 0,
    currency: (row.currency as string) || 'usd',
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  };
}

function dbRowToInvoice(row: Record<string, unknown>): Invoice {
  return {
    id: row.id as string,
    userId: row.user_id as string,
    subscriptionId: (row.subscription_id as string) || null,
    stripeInvoiceId: (row.stripe_invoice_id as string) || null,
    amount: Number(row.amount) || 0,
    currency: (row.currency as string) || 'usd',
    status: (row.status as Invoice['status']) || 'draft',
    periodStart: (row.period_start as string) || null,
    periodEnd: (row.period_end as string) || null,
    paidAt: (row.paid_at as string) || null,
    hostedInvoiceUrl: (row.hosted_invoice_url as string) || null,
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
        .eq('user_id', userId)
        .eq('organization_id', organizationId)
        .in('status', ['trialing', 'active', 'past_due', 'paused'])
        .order('created_at', { ascending: false })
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
    const userId = session?.user?.id;
    if (!userId || !session?.access_token) return;

    try {
      const organizationId = await selectedBillingWorkspace(session.access_token);
      if (!organizationId) { set({ invoices: [] }); return; }
      const { data: subscriptions, error: subscriptionError } = await supabase.from('subscriptions')
        .select('id').eq('user_id', userId).eq('organization_id', organizationId);
      if (subscriptionError) throw subscriptionError;
      const subscriptionIds = (subscriptions ?? []).map(row => row.id);
      if (!subscriptionIds.length) { set({ invoices: [] }); return; }
      const { data, error } = await supabase
        .from('invoices')
        .select('*')
        .eq('user_id', userId)
        .in('subscription_id', subscriptionIds)
        .order('created_at', { ascending: false })
        .limit(50);

      if (error) {
        console.error('[StarX Billing] Fetch invoices error:', error);
        return;
      }

      if (data) {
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
    const userId = session?.user?.id;
    if (!userId) return;

    try {
      // Get usage records for the current billing period
      const now = new Date().toISOString();
      const { data, error } = await supabase
        .from('usage_records')
        .select('resource_type, quantity')
        .eq('user_id', userId)
        .lte('period_start', now)
        .gte('period_end', now);

      if (error) {
        console.error('[StarX Billing] Fetch usage error:', error);
        return;
      }

      if (data) {
        const summary: UsageSummary = { ...DEFAULT_USAGE };
        for (const row of data) {
          const key = row.resource_type as keyof UsageSummary;
          if (key in summary) {
            summary[key] += row.quantity || 0;
          }
        }
        set({ usageSummary: summary });
      }
    } catch (e) {
      console.error('[StarX Billing] Fetch usage exception:', e);
    }
  },

    /* ─── POLAR CHECKOUT ─── */
  createPolarCheckout: async (planId: string) => {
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
        body: JSON.stringify({ planId }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { error: data.error || 'Failed to initiate Polar checkout.' };
      }
      if (data.url) {
        window.location.href = data.url;
        return { url: data.url, error: null };
      }
      return { error: 'No checkout URL returned.' };
    } catch (err: any) {
      return { error: err.message || 'Network error initiating checkout.' };
    }
  },

  /* ─── POLAR CUSTOMER PORTAL ─── */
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
    } catch (err: any) {
      return { error: err.message || 'Network error opening portal.' };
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
