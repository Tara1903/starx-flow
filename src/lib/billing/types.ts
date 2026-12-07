import type { BillingCycle, PaidPlanTier, PlanTier, PlatformChannel } from '@/lib/plans';

export type BillingProviderId = 'creem' | 'legacy_manual' | 'polar' | 'none';

export type SubscriptionStatus =
  | 'trial'
  | 'trialing'
  | 'active'
  | 'past_due'
  | 'paused'
  | 'canceled'
  | 'cancelled'
  | 'expired'
  | 'unpaid'
  | 'revoked'
  | 'incomplete';

export type SubscriptionAction = 'upgrade' | 'downgrade' | 'cancel' | 'pause' | 'resume';

export interface BillingWorkspaceActor {
  userId: string;
  email: string;
  organizationId: string;
  role: string;
  name?: string | null;
}

export interface CheckoutRequestInput {
  planId: PaidPlanTier;
  billingCycle: BillingCycle;
  selectedPlatform?: PlatformChannel;
  actor: BillingWorkspaceActor;
  successUrl?: string;
  originUrl?: string;
  discountCode?: string;
  requestId?: string;
}

export interface CheckoutSessionResult {
  checkoutId: string;
  url: string;
  productId: string;
  planId: PaidPlanTier;
  billingCycle: BillingCycle;
  mode: 'test' | 'live';
}

export interface PortalSessionResult {
  url: string;
  mode: 'test' | 'live';
}

export interface SubscriptionActionInput {
  action: SubscriptionAction;
  actor: BillingWorkspaceActor;
  targetPlanId?: PaidPlanTier;
  billingCycle?: BillingCycle;
  selectedPlatform?: PlatformChannel;
  cancelMode?: 'scheduled' | 'immediate';
}

export interface SubscriptionActionResult {
  action: SubscriptionAction;
  status: SubscriptionStatus;
  planId: PlanTier;
  billingCycle: BillingCycle;
  selectedPlatform?: PlatformChannel | null;
  providerSubscriptionId: string;
  cancelAt?: string | null;
}

export interface BillingInvoiceRecord {
  id: string;
  userId?: string | null;
  organizationId?: string | null;
  subscriptionId?: string | null;
  providerInvoiceId?: string | null;
  providerOrderId?: string | null;
  amount: number;
  currency: string;
  status: string;
  paidAt?: string | null;
  receiptUrl?: string | null;
  billingProvider: BillingProviderId;
  createdAt: string;
}

export interface BillingProviderAdapter {
  readonly providerId: 'creem';
  createCheckout(input: CheckoutRequestInput): Promise<CheckoutSessionResult>;
  createCustomerPortal(customerId: string): Promise<PortalSessionResult>;
  upgradeSubscription(
    subscriptionId: string,
    targetPlanId: PaidPlanTier,
    billingCycle: BillingCycle,
  ): Promise<{ id: string; status: string; productId?: string; currentPeriodEnd?: string | null }>;
  cancelSubscription(
    subscriptionId: string,
    mode: 'scheduled' | 'immediate',
  ): Promise<{ id: string; status: string; cancelAt?: string | null; currentPeriodEnd?: string | null }>;
  pauseSubscription(subscriptionId: string): Promise<{ id: string; status: string }>;
  resumeSubscription(subscriptionId: string): Promise<{ id: string; status: string; currentPeriodEnd?: string | null }>;
}
