import crypto from 'node:crypto';
import {
  getPlanBillingSpec,
  PLATFORM_CHANNELS,
  type BillingCycle,
  type PaidPlanTier,
  type PlatformChannel,
} from '@/lib/plans';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import {
  loadWorkspaceSalesPolicy,
  recordSalesAudit,
  type ResolvedSalesActor,
} from './capabilityProfile';
import { Founding100CreemAdapter } from './founding100CreemAdapter';

export const F100_POLICY_VERSION = 'f100-policy-v1';
export const F100_TOTAL_SLOTS = 100;
export const F100_MONTHLY_DURATION_MONTHS = 6;

export const F100_MONTHLY_DISCOUNT_CAPS_BPS: Record<PaidPlanTier, number> = {
  single_platform: 1000, // 10.0%
  starter: 1000,         // 10.0%
  growth: 1500,          // 15.0%
  pro: 2000,             // 20.0%
};

export const F100_ANNUAL_DISCOUNT_BPS: Record<PaidPlanTier, number> = {
  single_platform: 500,  // 5.0%
  starter: 500,          // 5.0%
  growth: 750,           // 7.5% exact (never silently rounded)
  pro: 1000,             // 10.0%
};

export type Founding100CampaignState = 'draft' | 'active' | 'paused' | 'ended';
export type Founding100OfferState =
  | 'reserved'
  | 'checkout_created'
  | 'redeemed'
  | 'expired'
  | 'revoked'
  | 'failed'
  | 'reconciliation_required';

export interface Founding100CampaignRecord {
  id: string;
  environment: 'staging' | 'production';
  state: Founding100CampaignState;
  campaignZone: string;
  startsAt: string;
  endsAt: string;
  totalSlots: number;
  committedCount: number;
  reservedCount: number;
  policyVersion: string;
  killSwitchEngaged: boolean;
}

export interface Founding100ApprovalRecord {
  id: string;
  campaignId: string;
  organizationId: string;
  businessId: string;
  leadId: string;
  tier: PaidPlanTier;
  interval: BillingCycle;
  selectedPlatform?: PlatformChannel | null;
  discountBps: number;
  policyVersion: string;
  termsHash: string;
  expiresAt: string;
  approvedBy: string;
  consumedAt?: string | null;
  revokedAt?: string | null;
}

export interface Founding100OfferRecord {
  id: string;
  campaignId: string;
  organizationId: string;
  environment: 'staging' | 'production';
  businessId: string;
  leadId: string | null;
  approvalId: string;
  termsHash: string;
  tier: PaidPlanTier;
  interval: BillingCycle;
  selectedPlatform?: PlatformChannel | null;
  discountBps: number;
  durationType: 'repeating' | 'once';
  durationMonths: number | null;
  policyVersion: string;
  state: Founding100OfferState;
  holdActive: boolean;
  expiresAt: string;
  expectedBaseCents: number;
  expectedDiscountCents: number;
  expectedNetCents: number;
  creemDiscountCode?: string | null;
  creemCheckoutId?: string | null;
  creemOrderId?: string | null;
  creemSubscriptionId?: string | null;
  paidAmountMinor?: number | null;
  currency: 'USD';
  paidAt?: string | null;
  reconciliationNote?: string | null;
  createdBy: string;
  createdAt: string;
}

// -----------------------------------------------------------------------------
// In-Memory Mutex + Store for Hermetic & Concurrency Simulation Testing
// -----------------------------------------------------------------------------
const memoryCampaigns = new Map<string, Founding100CampaignRecord>();
const memoryApprovals = new Map<string, Founding100ApprovalRecord>();
const memoryOffers = new Map<string, Founding100OfferRecord>();
const memoryOutbox = new Map<string, { id: string; offerId: string; status: string; jobType: string }>();
const memoryWebhooks = new Map<string, { status: string; eventType: string }>();
let reservationMutex: Promise<void> = Promise.resolve();

function withReservationLock<T>(work: () => Promise<T>): Promise<T> {
  const next = reservationMutex.then(work, work);
  reservationMutex = next.then(() => undefined, () => undefined);
  return next;
}

export function clearFounding100InMemory(): void {
  memoryCampaigns.clear();
  memoryApprovals.clear();
  memoryOffers.clear();
  memoryOutbox.clear();
  memoryWebhooks.clear();
}

export function seedInMemoryCampaign(campaign: Partial<Founding100CampaignRecord> & { id?: string; environment?: 'staging' | 'production' } = {}): Founding100CampaignRecord {
  const env = campaign.environment || 'staging';
  const now = Date.now();
  const rec: Founding100CampaignRecord = {
    id: campaign.id || '00000000-0000-4000-8000-00000000f100',
    environment: env,
    state: campaign.state || 'draft',
    campaignZone: campaign.campaignZone || 'UTC',
    startsAt: campaign.startsAt || new Date(now - 3600_000).toISOString(),
    endsAt: campaign.endsAt || new Date(now + 90 * 86400_000).toISOString(),
    totalSlots: campaign.totalSlots ?? F100_TOTAL_SLOTS,
    committedCount: campaign.committedCount ?? 0,
    reservedCount: campaign.reservedCount ?? 0,
    policyVersion: campaign.policyVersion || F100_POLICY_VERSION,
    killSwitchEngaged: campaign.killSwitchEngaged ?? false,
  };
  memoryCampaigns.set(env, rec);
  return rec;
}

export function getInMemoryOffer(offerId: string): Founding100OfferRecord | undefined {
  return memoryOffers.get(offerId);
}

export function listInMemoryOffers(organizationId?: string): Founding100OfferRecord[] {
  const all = Array.from(memoryOffers.values());
  return organizationId ? all.filter((o) => o.organizationId === organizationId) : all;
}

function hydrateOfferFromDb(row: Record<string, unknown>): Founding100OfferRecord {
  const tier = row.tier as PaidPlanTier;
  const interval = row.billing_cycle as BillingCycle;
  const pricing = computeFounding100Pricing({
    tier,
    interval,
    requestedMonthlyBps: interval === 'monthly' ? Number(row.discount_bps) : undefined,
  });
  const rec: Founding100OfferRecord = {
    id: String(row.id),
    campaignId: String(row.campaign_id),
    organizationId: String(row.organization_id),
    environment: (row.environment === 'production' ? 'production' : 'staging'),
    businessId: String(row.business_id),
    leadId: typeof row.lead_id === 'string' ? row.lead_id : null,
    approvalId: String(row.approval_id),
    termsHash: String(row.terms_hash),
    tier,
    interval,
    selectedPlatform: (row.selected_platform as PlatformChannel | null) ?? null,
    discountBps: Number(row.discount_bps),
    durationType: row.duration_type === 'repeating' ? 'repeating' : 'once',
    durationMonths: row.duration_months !== null && row.duration_months !== undefined ? Number(row.duration_months) : null,
    policyVersion: String(row.policy_version),
    state: row.state as Founding100OfferState,
    holdActive: Boolean(row.hold_active),
    expiresAt: String(row.expires_at),
    expectedBaseCents: pricing.baseCents,
    expectedDiscountCents: pricing.discountCents,
    expectedNetCents: pricing.netCents,
    creemDiscountCode: typeof row.creem_discount_code === 'string' ? row.creem_discount_code : null,
    creemCheckoutId: typeof row.creem_checkout_id === 'string' ? row.creem_checkout_id : null,
    creemOrderId: typeof row.creem_order_id === 'string' ? row.creem_order_id : null,
    creemSubscriptionId: typeof row.creem_subscription_id === 'string' ? row.creem_subscription_id : null,
    paidAmountMinor: row.paid_amount_minor !== null && row.paid_amount_minor !== undefined ? Number(row.paid_amount_minor) : null,
    currency: 'USD',
    paidAt: typeof row.paid_at === 'string' ? row.paid_at : null,
    reconciliationNote: typeof row.reconciliation_note === 'string' ? row.reconciliation_note : null,
    createdBy: String(row.created_by),
    createdAt: String(row.created_at),
  };
  memoryOffers.set(rec.id, rec);
  return rec;
}

export async function getOfferForOrganization(organizationId: string, offerId: string): Promise<Founding100OfferRecord | null> {
  const mem = memoryOffers.get(offerId);
  if (mem && mem.organizationId === organizationId) return mem;
  if (isSupabaseAdminConfigured) {
    try {
      const { data } = await supabaseAdmin
        .from('founding100_offers')
        .select('*')
        .eq('id', offerId)
        .eq('organization_id', organizationId)
        .maybeSingle();
      if (data) return hydrateOfferFromDb(data as Record<string, unknown>);
    } catch {
      // Fallback cleanly
    }
  }
  return null;
}

export async function listFounding100Offers(organizationId: string): Promise<Founding100OfferRecord[]> {
  if (isSupabaseAdminConfigured) {
    try {
      const { data } = await supabaseAdmin
        .from('founding100_offers')
        .select('*')
        .eq('organization_id', organizationId)
        .order('created_at', { ascending: false })
        .limit(100);
      if (data && data.length > 0) {
        return data.map((row) => hydrateOfferFromDb(row as Record<string, unknown>));
      }
    } catch {
      // Fallback to in-memory offers
    }
  }
  return listInMemoryOffers(organizationId);
}

export class Founding100Error extends Error {
  readonly status: number;
  readonly code: string;
  readonly retryable: boolean;

  constructor(status: number, code: string, message: string, retryable = false) {
    super(message);
    this.name = 'Founding100Error';
    this.status = status;
    this.code = code;
    this.retryable = retryable;
  }
}

export function computeFounding100Pricing(params: {
  tier: PaidPlanTier;
  interval: BillingCycle;
  requestedMonthlyBps?: number;
}): {
  tier: PaidPlanTier;
  interval: BillingCycle;
  discountBps: number;
  discountPercent: number;
  baseCents: number;
  discountCents: number;
  netCents: number;
  durationLabel: string;
} {
  const spec = getPlanBillingSpec(params.tier, params.interval);
  if (!spec) {
    throw new Founding100Error(422, 'INVALID_TIER', `Unsupported tier ${params.tier}.`);
  }

  let discountBps: number;
  if (params.interval === 'annual') {
    if (params.requestedMonthlyBps !== undefined) {
      throw new Founding100Error(
        422,
        'ANNUAL_DISCOUNT_FIXED',
        'Annual Founding 100 discount is computed server-side and cannot be overridden.'
      );
    }
    discountBps = F100_ANNUAL_DISCOUNT_BPS[params.tier];
  } else {
    const cap = F100_MONTHLY_DISCOUNT_CAPS_BPS[params.tier];
    discountBps = params.requestedMonthlyBps !== undefined ? params.requestedMonthlyBps : cap;
    if (!Number.isInteger(discountBps) || discountBps < 0 || discountBps > cap) {
      throw new Founding100Error(
        422,
        'DISCOUNT_EXCEEDS_CAP',
        `Monthly discount ${discountBps} bps exceeds cap of ${cap} bps for ${params.tier}.`
      );
    }
  }

  const baseCents = spec.priceInCents;
  const exactNumerator = baseCents * discountBps;
  const discountCents = Math.round(exactNumerator / 10000);
  const netCents = Math.max(0, baseCents - discountCents);

  return {
    tier: params.tier,
    interval: params.interval,
    discountBps,
    discountPercent: discountBps / 100,
    baseCents,
    discountCents,
    netCents,
    durationLabel: params.interval === 'monthly' ? '6_months_repeating' : 'first_annual_invoice_only',
  };
}

export function computeOfferTermsHash(params: {
  organizationId: string;
  environment: 'staging' | 'production';
  businessId: string;
  leadId: string;
  tier: PaidPlanTier;
  interval: BillingCycle;
  selectedPlatform?: PlatformChannel | null;
  discountBps: number;
  netCents: number;
  policyVersion: string;
}): string {
  const canonical = JSON.stringify({
    organizationId: params.organizationId,
    environment: params.environment,
    businessId: params.businessId,
    leadId: params.leadId,
    tier: params.tier,
    interval: params.interval,
    selectedPlatform: params.selectedPlatform ?? null,
    discountBps: params.discountBps,
    netCents: params.netCents,
    policyVersion: params.policyVersion,
  });
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

export async function getCampaignState(
  environment: 'staging' | 'production' = 'staging'
): Promise<Founding100CampaignRecord> {
  const mem = memoryCampaigns.get(environment);
  if (mem) return mem;

  if (isSupabaseAdminConfigured) {
    try {
      const { data } = await supabaseAdmin
        .from('founding100_campaigns')
        .select('*')
        .eq('environment', environment)
        .maybeSingle();

      if (data) {
        return {
          id: data.id,
          environment: data.environment,
          state: data.state,
          campaignZone: data.campaign_zone,
          startsAt: data.starts_at,
          endsAt: data.ends_at,
          totalSlots: Number(data.total_slots),
          committedCount: Number(data.committed_count),
          reservedCount: Number(data.reserved_count),
          policyVersion: data.policy_version,
          killSwitchEngaged: Boolean(data.kill_switch_engaged),
        };
      }
    } catch {
      // Safe fallback when staging campaign not yet inserted
    }
  }

  return seedInMemoryCampaign({ environment, state: 'draft' });
}

export function remainingSlots(campaign: Founding100CampaignRecord): number {
  return Math.max(0, campaign.totalSlots - campaign.committedCount - campaign.reservedCount);
}

export function isWithinHalfOpenWindow(campaign: Founding100CampaignRecord, instant: Date = new Date()): boolean {
  const ts = instant.getTime();
  return ts >= Date.parse(campaign.startsAt) && ts < Date.parse(campaign.endsAt);
}

export async function getBusinessClaimState(
  campaignId: string,
  businessId: string
): Promise<{ hasActiveHold: boolean; isRedeemed: boolean }> {
  let hasActiveHold = false;
  let isRedeemed = false;
  for (const offer of memoryOffers.values()) {
    if (offer.campaignId === campaignId && offer.businessId === businessId) {
      if (offer.holdActive) hasActiveHold = true;
      if (offer.state === 'redeemed') isRedeemed = true;
    }
  }
  if ((hasActiveHold || isRedeemed) && !isSupabaseAdminConfigured) {
    return { hasActiveHold, isRedeemed };
  }
  if (isSupabaseAdminConfigured) {
    try {
      const { data } = await supabaseAdmin
        .from('founding100_offers')
        .select('hold_active, state')
        .eq('campaign_id', campaignId)
        .eq('business_id', businessId);
      for (const row of data || []) {
        if (row.hold_active) hasActiveHold = true;
        if (row.state === 'redeemed') isRedeemed = true;
      }
    } catch {
      // Preserve checked values
    }
  }
  return { hasActiveHold, isRedeemed };
}

export async function previewFounding100Offer(params: {
  actor: ResolvedSalesActor;
  businessId: string;
  leadId: string;
  tier: PaidPlanTier;
  interval: BillingCycle;
  selectedPlatform?: PlatformChannel;
  monthlyDiscountBps?: number;
  addonIds?: string[];
  couponCode?: string;
  contactability?: string;
  now?: Date;
}) {
  const now = params.now || new Date();
  const campaign = await getCampaignState(params.actor.policy.environment);
  const blockers: string[] = [];

  if (params.addonIds && params.addonIds.length > 0) {
    blockers.push('ADDONS_NOT_ELIGIBLE: Founding 100 discounts apply to base subscription plans only, not add-ons.');
  }
  if (params.couponCode) {
    blockers.push('STACKING_PROHIBITED: Founding 100 offers cannot be stacked with other coupon codes.');
  }
  if (params.tier === 'single_platform' && (!params.selectedPlatform || !PLATFORM_CHANNELS.includes(params.selectedPlatform))) {
    blockers.push('SINGLE_PLATFORM_CHANNEL_REQUIRED');
  }
  if (params.contactability && params.contactability !== 'contactable') {
    blockers.push(`SUPPRESSED:${params.contactability}`);
  }
  if (campaign.killSwitchEngaged || params.actor.policy.emergencyKillSwitch) {
    blockers.push('KILL_SWITCH_ACTIVE');
  }
  if (campaign.state !== 'active') {
    blockers.push(`PHASE_LOCKED:campaign_state=${campaign.state}`);
  }
  if (!isWithinHalfOpenWindow(campaign, now)) {
    blockers.push('OUTSIDE_CAMPAIGN_WINDOW');
  }
  if (remainingSlots(campaign) <= 0) {
    blockers.push('CAPACITY_FULL');
  }

  const claim = await getBusinessClaimState(campaign.id, params.businessId);
  if (claim.isRedeemed) blockers.push('BUSINESS_ALREADY_REDEEMED');
  if (claim.hasActiveHold) blockers.push('BUSINESS_HOLD_ACTIVE');

  if (
    params.monthlyDiscountBps !== undefined &&
    params.actor.restrictedProfile &&
    params.monthlyDiscountBps > params.actor.restrictedProfile.maxDiscountBps
  ) {
    blockers.push('DISCOUNT_EXCEEDS_AGENT_AUTHORITY');
  }

  const pricing = computeFounding100Pricing({
    tier: params.tier,
    interval: params.interval,
    requestedMonthlyBps: params.monthlyDiscountBps,
  });

  const termsHash = computeOfferTermsHash({
    organizationId: params.actor.organizationId,
    environment: campaign.environment,
    businessId: params.businessId,
    leadId: params.leadId,
    tier: params.tier,
    interval: params.interval,
    selectedPlatform: params.tier === 'single_platform' ? params.selectedPlatform ?? null : null,
    discountBps: pricing.discountBps,
    netCents: pricing.netCents,
    policyVersion: campaign.policyVersion,
  });

  return {
    eligible: blockers.length === 0,
    blockers,
    tier: pricing.tier,
    interval: pricing.interval,
    selected_platform: params.tier === 'single_platform' ? params.selectedPlatform ?? null : null,
    discount_bps: pricing.discountBps,
    discount_percent: pricing.discountPercent,
    base_cents: pricing.baseCents,
    discount_cents: pricing.discountCents,
    net_cents: pricing.netCents,
    duration: pricing.durationLabel,
    purchase_by: campaign.endsAt,
    policy_version: campaign.policyVersion,
    terms_hash: termsHash,
    campaign_remaining: remainingSlots(campaign),
  };
}

export async function createFounderOfferApproval(params: {
  actor: ResolvedSalesActor;
  businessId: string;
  leadId: string;
  tier: PaidPlanTier;
  interval: BillingCycle;
  selectedPlatform?: PlatformChannel;
  monthlyDiscountBps?: number;
  expiresInHours?: number;
  now?: Date;
}): Promise<Founding100ApprovalRecord> {
  if (!params.actor.capabilities.offer_approval) {
    throw new Founding100Error(403, 'FORBIDDEN', 'Only a founder approver can authorize Founding 100 offer terms.');
  }

  const now = params.now || new Date();
  const campaign = await getCampaignState(params.actor.policy.environment);
  if (campaign.killSwitchEngaged || params.actor.policy.emergencyKillSwitch) {
    throw new Founding100Error(403, 'KILL_SWITCH_ACTIVE', 'Emergency kill switch is active.');
  }
  if (params.tier === 'single_platform' && !params.selectedPlatform) {
    throw new Founding100Error(422, 'VALIDATION_ERROR', 'selected_platform is required for single_platform tier.');
  }

  const pricing = computeFounding100Pricing({
    tier: params.tier,
    interval: params.interval,
    requestedMonthlyBps: params.monthlyDiscountBps,
  });

  const maxExpiryMs = Math.min(
    now.getTime() + (params.expiresInHours ?? 72) * 3600_000,
    Date.parse(campaign.endsAt)
  );
  if (maxExpiryMs <= now.getTime()) {
    throw new Founding100Error(422, 'PHASE_LOCKED', 'Cannot approve an offer after the campaign window ends.');
  }

  const termsHash = computeOfferTermsHash({
    organizationId: params.actor.organizationId,
    environment: campaign.environment,
    businessId: params.businessId,
    leadId: params.leadId,
    tier: params.tier,
    interval: params.interval,
    selectedPlatform: params.tier === 'single_platform' ? params.selectedPlatform ?? null : null,
    discountBps: pricing.discountBps,
    netCents: pricing.netCents,
    policyVersion: campaign.policyVersion,
  });

  const record: Founding100ApprovalRecord = {
    id: crypto.randomUUID(),
    campaignId: campaign.id,
    organizationId: params.actor.organizationId,
    businessId: params.businessId,
    leadId: params.leadId,
    tier: params.tier,
    interval: params.interval,
    selectedPlatform: params.tier === 'single_platform' ? params.selectedPlatform ?? null : null,
    discountBps: pricing.discountBps,
    policyVersion: campaign.policyVersion,
    termsHash,
    expiresAt: new Date(maxExpiryMs).toISOString(),
    approvedBy: params.actor.userId,
    consumedAt: null,
    revokedAt: null,
  };

  memoryApprovals.set(record.id, record);
  if (isSupabaseAdminConfigured) {
    try {
      await supabaseAdmin.from('founding100_offer_approvals').insert({
        id: record.id,
        campaign_id: record.campaignId,
        organization_id: record.organizationId,
        business_id: record.businessId,
        lead_id: record.leadId,
        tier: record.tier,
        billing_cycle: record.interval,
        selected_platform: record.selectedPlatform ?? null,
        discount_bps: record.discountBps,
        policy_version: record.policyVersion,
        terms_hash: record.termsHash,
        expires_at: record.expiresAt,
        approved_by: record.approvedBy,
      });
    } catch {
      // Preserved in memory during offline tests
    }
  }

  await recordSalesAudit({
    organizationId: params.actor.organizationId,
    actorId: params.actor.userId,
    actorProfile: params.actor.actorProfile,
    action: 'founding100.approval.create',
    resourceType: 'founding100_approval',
    resourceId: record.id,
    requestId: params.actor.requestId,
    permissionChecked: 'offers.approve',
    outcome: 'allowed',
    details: { businessId: record.businessId, tier: record.tier, interval: record.interval, discountBps: record.discountBps },
  });

  return record;
}

export async function issueFounding100OfferHold(params: {
  actor: ResolvedSalesActor;
  approvalId: string;
  termsHash: string;
  addonIds?: string[];
  couponCode?: string;
  now?: Date;
}): Promise<Founding100OfferRecord> {
  if (!params.actor.capabilities.offer_issuance) {
    throw new Founding100Error(
      403,
      'PHASE_LOCKED',
      'Founding 100 offer issuance is restricted to authorized founder accounts in active staging/live mode.'
    );
  }
  if (params.addonIds && params.addonIds.length > 0) {
    throw new Founding100Error(422, 'ADDONS_NOT_ELIGIBLE', 'Add-ons cannot be included in Founding 100 offers.');
  }
  if (params.couponCode) {
    throw new Founding100Error(422, 'STACKING_PROHIBITED', 'Promotional codes cannot be stacked on Founding 100 offers.');
  }

  const now = params.now || new Date();

  const reservedOffer = await withReservationLock(async () => {
    const campaign = await getCampaignState(params.actor.policy.environment);
    if (campaign.killSwitchEngaged || params.actor.policy.emergencyKillSwitch) {
      throw new Founding100Error(403, 'KILL_SWITCH_ACTIVE', 'Emergency kill switch is engaged.');
    }
    if (campaign.state !== 'active' || !isWithinHalfOpenWindow(campaign, now)) {
      throw new Founding100Error(422, 'PHASE_LOCKED', 'Founding 100 campaign window is not active.');
    }

    let approval = memoryApprovals.get(params.approvalId) || null;
    if (!approval && isSupabaseAdminConfigured) {
      const { data } = await supabaseAdmin
        .from('founding100_offer_approvals')
        .select('*')
        .eq('id', params.approvalId)
        .eq('organization_id', params.actor.organizationId)
        .maybeSingle();
      if (data) {
        approval = {
          id: data.id,
          campaignId: data.campaign_id,
          organizationId: data.organization_id,
          businessId: data.business_id,
          leadId: data.lead_id,
          tier: data.tier,
          interval: data.billing_cycle,
          selectedPlatform: data.selected_platform,
          discountBps: Number(data.discount_bps),
          policyVersion: data.policy_version,
          termsHash: data.terms_hash,
          expiresAt: data.expires_at,
          approvedBy: data.approved_by,
          consumedAt: data.consumed_at,
          revokedAt: data.revoked_at,
        };
      }
    }

    if (!approval || approval.organizationId !== params.actor.organizationId) {
      throw new Founding100Error(404, 'APPROVAL_NOT_FOUND', 'Offer approval not found in this workspace.');
    }
    if (approval.termsHash !== params.termsHash) {
      throw new Founding100Error(409, 'TERMS_HASH_MISMATCH', 'Quote terms changed since approval; re-approval is required.');
    }
    if (approval.consumedAt) {
      throw new Founding100Error(409, 'APPROVAL_ALREADY_USED', 'One-time offer approval has already been consumed.');
    }
    if (approval.revokedAt || now.getTime() >= Date.parse(approval.expiresAt)) {
      throw new Founding100Error(409, 'APPROVAL_EXPIRED_OR_REVOKED', 'Offer approval has expired or been revoked.');
    }
    if (approval.policyVersion !== campaign.policyVersion) {
      throw new Founding100Error(409, 'POLICY_VERSION_MISMATCH', 'Campaign policy version has changed.');
    }

    const claim = await getBusinessClaimState(campaign.id, approval.businessId);
    if (claim.hasActiveHold || claim.isRedeemed) {
      throw new Founding100Error(409, 'CAPACITY_CLAIM_EXISTS', 'Business already holds an active reservation or redeemed slot.');
    }
    if (remainingSlots(campaign) <= 0) {
      throw new Founding100Error(409, 'CAPACITY_FULL', 'All 100 Founding 100 capacity slots are committed or held.');
    }

    const pricing = computeFounding100Pricing({
      tier: approval.tier,
      interval: approval.interval,
      requestedMonthlyBps: approval.interval === 'monthly' ? approval.discountBps : undefined,
    });

    const offerId = crypto.randomUUID();
    if (isSupabaseAdminConfigured) {
      const { data: rpcRes, error: rpcErr } = await supabaseAdmin.rpc('reserve_founding100_offer', {
        p_campaign_id: campaign.id,
        p_organization_id: params.actor.organizationId,
        p_approval_id: approval.id,
        p_actor_id: params.actor.userId,
        p_now: now.toISOString(),
      });
      if (rpcErr) {
        throw new Founding100Error(409, 'RESERVATION_CONFLICT', rpcErr.message);
      }
      const row = Array.isArray(rpcRes) ? rpcRes[0] : rpcRes;
      if (!row || row.outcome !== 'reserved') {
        throw new Founding100Error(409, row?.code || 'RESERVATION_REJECTED', 'Could not reserve Founding 100 slot.');
      }
      const persistedId = String(row.offer_id || offerId);
      approval.consumedAt = now.toISOString();
      const rec: Founding100OfferRecord = {
        id: persistedId,
        campaignId: campaign.id,
        organizationId: params.actor.organizationId,
        environment: campaign.environment,
        businessId: approval.businessId,
        leadId: approval.leadId,
        approvalId: approval.id,
        termsHash: approval.termsHash,
        tier: approval.tier,
        interval: approval.interval,
        selectedPlatform: approval.selectedPlatform ?? null,
        discountBps: approval.discountBps,
        durationType: approval.interval === 'monthly' ? 'repeating' : 'once',
        durationMonths: approval.interval === 'monthly' ? 6 : null,
        policyVersion: approval.policyVersion,
        state: 'reserved',
        holdActive: true,
        expiresAt: approval.expiresAt,
        expectedBaseCents: pricing.baseCents,
        expectedDiscountCents: pricing.discountCents,
        expectedNetCents: pricing.netCents,
        currency: 'USD',
        createdBy: params.actor.userId,
        createdAt: now.toISOString(),
      };
      memoryOffers.set(rec.id, rec);
      return rec;
    }

    // Hermetic transactional lock path: persist hold + outbox BEFORE external provider I/O
    approval.consumedAt = now.toISOString();
    campaign.reservedCount += 1;

    const offer: Founding100OfferRecord = {
      id: offerId,
      campaignId: campaign.id,
      organizationId: params.actor.organizationId,
      environment: campaign.environment,
      businessId: approval.businessId,
      leadId: approval.leadId,
      approvalId: approval.id,
      termsHash: approval.termsHash,
      tier: approval.tier,
      interval: approval.interval,
      selectedPlatform: approval.selectedPlatform ?? null,
      discountBps: approval.discountBps,
      durationType: approval.interval === 'monthly' ? 'repeating' : 'once',
      durationMonths: approval.interval === 'monthly' ? 6 : null,
      policyVersion: approval.policyVersion,
      state: 'reserved',
      holdActive: true,
      expiresAt: approval.expiresAt,
      expectedBaseCents: pricing.baseCents,
      expectedDiscountCents: pricing.discountCents,
      expectedNetCents: pricing.netCents,
      currency: 'USD',
      createdBy: params.actor.userId,
      createdAt: now.toISOString(),
    };
    memoryOffers.set(offer.id, offer);
    const outboxId = crypto.randomUUID();
    memoryOutbox.set(outboxId, { id: outboxId, offerId: offer.id, status: 'queued', jobType: 'create_creem_discount' });
    return offer;
  });

  // Perform provider coupon creation outside DB lock cleanly
  try {
    const discountRes = await Founding100CreemAdapter.createOfferDiscount({
      offerId: reservedOffer.id,
      environment: reservedOffer.environment,
      planId: reservedOffer.tier,
      billingCycle: reservedOffer.interval,
      discountBps: reservedOffer.discountBps,
      expiresAtIso: reservedOffer.expiresAt,
    });
    reservedOffer.creemDiscountCode = discountRes.code;
    if (isSupabaseAdminConfigured) {
      await supabaseAdmin
        .from('founding100_offers')
        .update({ creem_discount_code: discountRes.code })
        .eq('id', reservedOffer.id);
    }
  } catch (err: unknown) {
    reservedOffer.state = 'reconciliation_required';
    reservedOffer.reconciliationNote = err instanceof Error ? err.message : 'Discount creation requires reconciliation';
  }

  await recordSalesAudit({
    organizationId: params.actor.organizationId,
    actorId: params.actor.userId,
    actorProfile: params.actor.actorProfile,
    action: 'founding100.offer.issue',
    resourceType: 'founding100_offer',
    resourceId: reservedOffer.id,
    requestId: params.actor.requestId,
    permissionChecked: 'offers.issue',
    outcome: 'allowed',
    details: { businessId: reservedOffer.businessId, tier: reservedOffer.tier, interval: reservedOffer.interval },
  });

  return reservedOffer;
}

export async function createFounding100CheckoutForOffer(params: {
  actor: ResolvedSalesActor;
  offerId: string;
  originUrl?: string;
  successUrl?: string;
  now?: Date;
}) {
  if (!params.actor.capabilities.billing_checkout) {
    throw new Founding100Error(
      403,
      'PHASE_LOCKED',
      'Offer checkout initiation requires founder authority and eligible staging/checkout flags.'
    );
  }
  const now = params.now || new Date();
  const offer = await getOfferForOrganization(params.actor.organizationId, params.offerId);
  if (!offer || offer.organizationId !== params.actor.organizationId) {
    throw new Founding100Error(404, 'NOT_FOUND', 'Offer not found in this workspace.');
  }
  if (offer.state !== 'reserved' && offer.state !== 'checkout_created') {
    throw new Founding100Error(409, 'INVALID_OFFER_STATE', `Cannot initiate checkout when offer is ${offer.state}.`);
  }
  if (now.getTime() >= Date.parse(offer.expiresAt)) {
    throw new Founding100Error(409, 'OFFER_EXPIRED', 'Offer purchase cutoff has elapsed.');
  }
  const campaign = await getCampaignState(offer.environment);
  if (now.getTime() >= Date.parse(campaign.endsAt)) {
    throw new Founding100Error(409, 'PHASE_LOCKED', 'Campaign purchase window has closed.');
  }
  if (!offer.creemDiscountCode) {
    throw new Founding100Error(409, 'PROVIDER_RECONCILIATION_REQUIRED', 'Provider discount code is not yet synchronized.');
  }

  const attemptId = crypto.randomUUID();
  const requestId = `f100_${offer.id}_${attemptId.slice(0, 8)}`;

  let checkoutRes;
  try {
    checkoutRes = await Founding100CreemAdapter.createCheckoutSession({
      offerId: offer.id,
      attemptId,
      requestId,
      organizationId: offer.organizationId,
      userId: params.actor.userId,
      businessId: offer.businessId,
      customerEmail: params.actor.userEmail || 'founder-staging@starxflow.test',
      planId: offer.tier,
      billingCycle: offer.interval,
      selectedPlatform: offer.selectedPlatform,
      discountCode: offer.creemDiscountCode,
      policyVersion: offer.policyVersion,
      environment: offer.environment,
      expiresAtIso: offer.expiresAt,
      originUrl: params.originUrl,
      successUrl: params.successUrl,
    });
  } catch (err: unknown) {
    // Ambiguous provider I/O error -> quarantine hold rather than prematurely releasing!
    offer.state = 'reconciliation_required';
    offer.reconciliationNote = err instanceof Error ? err.message : 'Checkout provider timeout; verify before release';
    throw new Founding100Error(502, 'PROVIDER_RECONCILIATION_REQUIRED', offer.reconciliationNote, true);
  }

  offer.state = 'checkout_created';
  offer.creemCheckoutId = checkoutRes.checkoutId;

  if (isSupabaseAdminConfigured) {
    await supabaseAdmin
      .from('founding100_offers')
      .update({ state: 'checkout_created', creem_checkout_id: checkoutRes.checkoutId })
      .eq('id', offer.id);
  }

  return {
    offer_id: offer.id,
    checkout_id: checkoutRes.checkoutId,
    checkout_url: checkoutRes.checkoutUrl,
    mode: checkoutRes.providerMode,
    expires_at: offer.expiresAt,
  };
}

export async function revokeFounding100Offer(params: {
  actor: ResolvedSalesActor;
  offerId: string;
  reason: string;
}) {
  if (!params.actor.capabilities.offer_revoke) {
    throw new Founding100Error(403, 'FORBIDDEN', 'Only a founder approver can revoke Founding 100 offers.');
  }
  return withReservationLock(async () => {
    const offer = await getOfferForOrganization(params.actor.organizationId, params.offerId);
    if (!offer || offer.organizationId !== params.actor.organizationId) {
      throw new Founding100Error(404, 'NOT_FOUND', 'Offer not found in this workspace.');
    }
    if (offer.state === 'redeemed') {
      throw new Founding100Error(409, 'ALREADY_REDEEMED', 'Redeemed offers cannot be revoked or recycled.');
    }

    // Check in-flight checkout before releasing slot capacity!
    if (offer.creemCheckoutId) {
      const remote = await Founding100CreemAdapter.inspectRemoteCheckout(offer.creemCheckoutId);
      if (remote?.status === 'completed') {
        offer.state = 'reconciliation_required';
        offer.reconciliationNote = 'Provider checkout already completed remotely during revocation attempt';
        return { offer_id: offer.id, state: offer.state, hold_active: offer.holdActive, reconciliation_required: true };
      }
    }

    if (offer.holdActive) {
      const campaign = await getCampaignState(offer.environment);
      campaign.reservedCount = Math.max(0, campaign.reservedCount - 1);
      offer.holdActive = false;
    }
    offer.state = 'revoked';
    offer.reconciliationNote = params.reason;

    if (isSupabaseAdminConfigured) {
      await supabaseAdmin.rpc('release_founding100_offer', {
        p_offer_id: offer.id,
        p_target_state: 'revoked',
        p_note: params.reason,
      });
    }

    await recordSalesAudit({
      organizationId: params.actor.organizationId,
      actorId: params.actor.userId,
      actorProfile: params.actor.actorProfile,
      action: 'founding100.offer.revoke',
      resourceType: 'founding100_offer',
      resourceId: offer.id,
      requestId: params.actor.requestId,
      permissionChecked: 'offers.revoke',
      outcome: 'allowed',
      details: { reason: params.reason },
    });

    return { offer_id: offer.id, state: offer.state, hold_active: offer.holdActive, reconciliation_required: false };
  });
}

export async function processFounding100Webhook(params: {
  rawBody: string;
  signatureHeader: string | null | undefined;
  webhookSecret: string;
  expectedEnvironment?: 'staging' | 'production';
}): Promise<{ status: number; body: Record<string, unknown> }> {
  if (!Founding100CreemAdapter.verifyWebhookSignature(params.rawBody, params.signatureHeader, params.webhookSecret)) {
    return { status: 403, body: { ok: false, error: 'INVALID_WEBHOOK_SIGNATURE' } };
  }

  let payload: any;
  try {
    payload = JSON.parse(params.rawBody);
  } catch {
    return { status: 400, body: { ok: false, error: 'MALFORMED_JSON' } };
  }

  const eventId = String(payload?.id || '');
  const eventType = String(payload?.eventType || payload?.type || '');
  const obj = payload?.object;
  if (!eventId || !eventType || !obj || typeof obj !== 'object') {
    return { status: 400, body: { ok: false, error: 'MISSING_WEBHOOK_FIELDS' } };
  }

  const expectedEnv = params.expectedEnvironment || 'staging';
  const eventKey = `${expectedEnv}:${eventId}`;
  const seen = memoryWebhooks.get(eventKey);
  if (seen) {
    return { status: 200, body: { ok: true, duplicate: true, event_id: eventId } };
  }
  memoryWebhooks.set(eventKey, { status: 'processing', eventType });

  const meta = obj.metadata || obj.subscription?.metadata || {};
  const offerId = String(meta.offer_id || '');
  const paidAtIso = typeof payload.created_at === 'number'
    ? new Date(payload.created_at < 10_000_000_000 ? payload.created_at * 1000 : payload.created_at).toISOString()
    : typeof payload.created_at === 'string'
      ? new Date(payload.created_at).toISOString()
      : new Date().toISOString();

  // Refund / dispute webhook handling: preserve committed slot count (no automatic slot recycling)
  if (eventType === 'refund.created' || eventType === 'dispute.created') {
    const orderId = String(obj.order_id || obj.order?.id || obj.transaction?.order || '');
    for (const offer of memoryOffers.values()) {
      if ((offerId && offer.id === offerId) || (orderId && offer.creemOrderId === orderId)) {
        offer.reconciliationNote = `${eventType} recorded; committed slot retained pending owner refund policy`;
      }
    }
    memoryWebhooks.set(eventKey, { status: 'processed', eventType });
    return { status: 200, body: { ok: true, event_type: eventType, slot_recycled: false } };
  }

  // Out-of-order subscription updates that aren't paid checkouts/invoices
  if (eventType !== 'checkout.completed' && eventType !== 'subscription.paid') {
    memoryWebhooks.set(eventKey, { status: 'processed', eventType });
    return { status: 200, body: { ok: true, ignored: true, event_type: eventType } };
  }

  return withReservationLock(async () => {
    const offer = memoryOffers.get(offerId);
    if (!offer) {
      memoryWebhooks.set(eventKey, { status: 'quarantined', eventType });
      return { status: 202, body: { ok: true, status: 'quarantined_unknown_offer' } };
    }

    // Duplicate order idempotency
    const orderId = String(obj.order?.id || obj.last_transaction?.order || obj.last_transaction?.id || `ord_${eventId}`);
    if (offer.state === 'redeemed' && offer.creemOrderId === orderId) {
      memoryWebhooks.set(eventKey, { status: 'processed', eventType });
      return { status: 200, body: { ok: true, duplicate: true, offer_id: offer.id } };
    }

    const campaign = await getCampaignState(offer.environment);
    const metaEnv = String(meta.environment || 'staging');
    const currency = String(obj.last_transaction?.currency || obj.order?.currency || 'USD').toUpperCase();
    const paidMinor = Number(obj.last_transaction?.amount_paid ?? obj.order?.amount_paid ?? obj.order?.amount ?? -1);
    const metaOrgId = String(meta.organization_id || '');
    const metaBusinessId = String(meta.business_id || '');
    const metaTier = String(meta.plan_id || offer.tier);

    const mismatches: string[] = [];
    if (metaEnv !== offer.environment) mismatches.push('environment_mismatch');
    if (metaOrgId && metaOrgId !== offer.organizationId) mismatches.push('workspace_mismatch');
    if (metaBusinessId && metaBusinessId !== offer.businessId) mismatches.push('business_mismatch');
    if (metaTier !== offer.tier) mismatches.push('product_tier_mismatch');
    if (currency !== offer.currency) mismatches.push('currency_mismatch');
    if (!Number.isSafeInteger(paidMinor) || paidMinor !== offer.expectedNetCents) mismatches.push('amount_mismatch');
    if (offer.state === 'revoked' || offer.state === 'expired') mismatches.push(`late_payment_state=${offer.state}`);
    if (!isWithinHalfOpenWindow(campaign, new Date(paidAtIso))) mismatches.push('outside_campaign_window');

    if (mismatches.length > 0) {
      offer.state = 'reconciliation_required';
      offer.reconciliationNote = mismatches.join('; ');
      offer.paidAmountMinor = paidMinor;
      offer.paidAt = paidAtIso;
      offer.creemOrderId = orderId;
      memoryWebhooks.set(eventKey, { status: 'quarantined', eventType });
      return {
        status: 200,
        body: { ok: true, status: 'reconciliation_required', reasons: mismatches, offer_id: offer.id },
      };
    }

    // Atomic hold -> redeemed transition
    if (offer.holdActive) {
      campaign.reservedCount = Math.max(0, campaign.reservedCount - 1);
      campaign.committedCount += 1;
      offer.holdActive = false;
    } else if (offer.state !== 'redeemed') {
      if (remainingSlots(campaign) <= 0) {
        offer.state = 'reconciliation_required';
        offer.reconciliationNote = 'Capacity exceeded upon delayed payment';
        return { status: 200, body: { ok: true, status: 'reconciliation_required', reasons: ['CAPACITY_FULL'] } };
      }
      campaign.committedCount += 1;
    }

    offer.state = 'redeemed';
    offer.creemOrderId = orderId;
    offer.creemSubscriptionId = String(obj.subscription?.id || obj.subscription_id || offer.creemSubscriptionId || '');
    offer.paidAmountMinor = paidMinor;
    offer.paidAt = paidAtIso;

    memoryWebhooks.set(eventKey, { status: 'processed', eventType });
    return {
      status: 200,
      body: { ok: true, status: 'redeemed', offer_id: offer.id, committed_count: campaign.committedCount },
    };
  });
}

export async function reconcilePendingFounding100Offers(organizationId: string, environment: 'staging' | 'production' = 'staging') {
  return withReservationLock(async () => {
    const campaign = await getCampaignState(environment);
    const now = Date.now();
    let expiredCount = 0;
    let quarantinedCount = 0;

    for (const offer of memoryOffers.values()) {
      if (offer.organizationId !== organizationId) continue;
      if (offer.holdActive && now >= Date.parse(offer.expiresAt) && offer.state !== 'redeemed') {
        if (offer.creemCheckoutId) {
          const remote = await Founding100CreemAdapter.inspectRemoteCheckout(offer.creemCheckoutId);
          if (remote?.status === 'completed') {
            offer.state = 'reconciliation_required';
            offer.reconciliationNote = 'Provider checkout completed near expiry';
            quarantinedCount++;
            continue;
          }
          if (remote?.status === 'open') {
            // Do NOT free slot while external checkout session may still settle payment!
            offer.state = 'reconciliation_required';
            offer.reconciliationNote = 'Hold kept counted while external checkout status remains open after expiry';
            quarantinedCount++;
            continue;
          }
        }
        campaign.reservedCount = Math.max(0, campaign.reservedCount - 1);
        offer.holdActive = false;
        offer.state = 'expired';
        expiredCount++;
      }
    }

    return {
      expired_holds_released: expiredCount,
      quarantined_reconciliation_required: quarantinedCount,
      campaign: {
        committed: campaign.committedCount,
        reserved: campaign.reservedCount,
        remaining: remainingSlots(campaign),
      },
    };
  });
}

export function sanitizeOfferSummaryForActor(offer: Founding100OfferRecord, includeCheckoutDetails = false) {
  return {
    offer_id: offer.id,
    business_id: offer.businessId,
    lead_id: offer.leadId,
    tier: offer.tier,
    interval: offer.interval,
    selected_platform: offer.selectedPlatform ?? null,
    discount_bps: offer.discountBps,
    duration_type: offer.durationType,
    duration_months: offer.durationMonths,
    policy_version: offer.policyVersion,
    state: offer.state,
    hold_active: offer.holdActive,
    expires_at: offer.expiresAt,
    expected_net_cents: offer.expectedNetCents,
    currency: offer.currency,
    paid_at: offer.paidAt ?? null,
    reconciliation_note: offer.reconciliationNote ?? null,
    ...(includeCheckoutDetails && offer.creemCheckoutId ? { has_checkout_session: true } : {}),
  };
}
