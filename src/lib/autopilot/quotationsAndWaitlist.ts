/**
 * StarX Autopilot — Deterministic Quotations & Appointment Waiting-List Recovery
 * Zero LLM arithmetic authority: all subtotals, discounts, taxes, and totals
 * are calculated strictly in integer cents by deterministic TypeScript code.
 */

import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';

export interface QuotationLineItem {
  description: string;
  quantity: number;
  unit: string;
  unitPriceCents: number;
}

export interface CalculatedQuotation {
  lineItems: Array<QuotationLineItem & { lineTotalCents: number }>;
  subtotalCents: number;
  discountPct: number;
  discountCents: number;
  taxPct: number;
  taxCents: number;
  totalCents: number;
}

export function calculateQuotationTotals(input: {
  lineItems: QuotationLineItem[];
  discountPct?: number;
  taxPct?: number;
}): CalculatedQuotation {
  if (!Array.isArray(input.lineItems) || input.lineItems.length === 0) {
    throw new Error('At least one line item is required.');
  }
  const discountPct = Math.min(100, Math.max(0, Number(input.discountPct ?? 0)));
  const taxPct = Math.min(50, Math.max(0, Number(input.taxPct ?? 0)));

  let subtotalCents = 0;
  const lineItems = input.lineItems.map((item) => {
    const quantity = Number(item.quantity);
    const unitPriceCents = Math.round(Number(item.unitPriceCents));
    if (!Number.isFinite(quantity) || quantity <= 0) throw new Error('Line item quantity must be positive.');
    if (!Number.isFinite(unitPriceCents) || unitPriceCents < 0) throw new Error('Line item price cannot be negative.');
    const lineTotalCents = Math.round(quantity * unitPriceCents);
    subtotalCents += lineTotalCents;
    return {
      description: String(item.description || '').trim().slice(0, 200),
      quantity,
      unit: String(item.unit || 'unit').trim().slice(0, 32),
      unitPriceCents,
      lineTotalCents,
    };
  });

  const discountCents = Math.round(subtotalCents * (discountPct / 100));
  const taxableBase = Math.max(0, subtotalCents - discountCents);
  const taxCents = Math.round(taxableBase * (taxPct / 100));
  const totalCents = taxableBase + taxCents;

  return {
    lineItems,
    subtotalCents,
    discountPct,
    discountCents,
    taxPct,
    taxCents,
    totalCents,
  };
}

export async function createDeterministicQuotation(input: {
  organizationId: string;
  leadId?: string | null;
  title: string;
  customerName: string;
  customerContact?: string | null;
  currency?: string;
  lineItems: QuotationLineItem[];
  discountPct?: number;
  taxPct?: number;
  notes?: string | null;
  missingRequirements?: string[];
  validDays?: number;
  createdBy?: string | null;
}): Promise<{ ok: boolean; quotation?: Record<string, unknown>; error?: string }> {
  const calc = calculateQuotationTotals({
    lineItems: input.lineItems,
    discountPct: input.discountPct,
    taxPct: input.taxPct,
  });

  const quoteNumber = `Q-${new Date().getUTCFullYear()}-${Math.floor(100000 + Math.random() * 899999)}`;
  const validUntil = new Date(Date.now() + Math.max(1, Math.min(input.validDays ?? 14, 180)) * 86_400_000).toISOString();
  const status = (input.missingRequirements?.length ?? 0) > 0 ? 'draft' : calc.discountPct > 10 ? 'awaiting_approval' : 'draft';

  if (!isSupabaseAdminConfigured) {
    return {
      ok: true,
      quotation: {
        quote_number: quoteNumber,
        title: input.title,
        customer_name: input.customerName,
        currency: (input.currency || 'USD').toUpperCase(),
        ...calc,
        status,
        valid_until: validUntil,
      },
    };
  }

  const { data, error } = await supabaseAdmin
    .from('autopilot_quotations')
    .insert({
      organization_id: input.organizationId,
      lead_id: input.leadId ?? null,
      quote_number: quoteNumber,
      title: input.title.trim().slice(0, 160),
      customer_name: input.customerName.trim().slice(0, 120),
      customer_contact: input.customerContact ?? null,
      currency: (input.currency || 'USD').toUpperCase().slice(0, 3),
      line_items_json: calc.lineItems,
      subtotal_cents: calc.subtotalCents,
      discount_pct: calc.discountPct,
      discount_cents: calc.discountCents,
      tax_pct: calc.taxPct,
      tax_cents: calc.taxCents,
      total_cents: calc.totalCents,
      notes: input.notes ?? null,
      missing_requirements_json: input.missingRequirements ?? [],
      valid_until: validUntil,
      status,
      created_by: input.createdBy ?? null,
    })
    .select('*')
    .single();

  if (error || !data) return { ok: false, error: error?.message || 'Failed to save quotation.' };
  return { ok: true, quotation: data };
}

/**
 * Matches eligible waiting-list customers fairly (consent_granted=true, priority ASC, FIFO)
 * when an appointment slot is cancelled.
 */
export async function findEligibleWaitlistMatches(input: {
  organizationId: string;
  serviceName: string;
  slotStartIso: string;
  limit?: number;
}): Promise<Array<Record<string, unknown>>> {
  if (!isSupabaseAdminConfigured) return [];
  const slotDate = input.slotStartIso.slice(0, 10);
  const { data, error } = await supabaseAdmin
    .from('autopilot_waitlist_entries')
    .select('*')
    .eq('organization_id', input.organizationId)
    .eq('status', 'waiting')
    .eq('consent_granted', true)
    .ilike('service_name', input.serviceName)
    .or(`preferred_date.is.null,preferred_date.eq.${slotDate}`)
    .order('priority', { ascending: true })
    .order('created_at', { ascending: true })
    .limit(Math.min(10, Math.max(1, input.limit ?? 3)));

  if (error || !data) return [];
  return data as Array<Record<string, unknown>>;
}

export async function offerWaitlistSlotAtomically(input: {
  organizationId: string;
  waitlistEntryId: string;
  slotStartIso: string;
  slotEndIso: string;
  offerTtlMinutes?: number;
}): Promise<{ ok: boolean; entry?: Record<string, unknown>; error?: string }> {
  if (!isSupabaseAdminConfigured) return { ok: false, error: 'Database unavailable.' };
  const offerExpiresAt = new Date(Date.now() + Math.max(15, Math.min(input.offerTtlMinutes ?? 120, 1440)) * 60_000).toISOString();

  // Optimistic atomic claim prevents double-offering the same waitlist record concurrently
  const { data, error } = await supabaseAdmin
    .from('autopilot_waitlist_entries')
    .update({
      status: 'offered',
      offered_slot_start: input.slotStartIso,
      offered_slot_end: input.slotEndIso,
      offer_expires_at: offerExpiresAt,
      updated_at: new Date().toISOString(),
    })
    .eq('id', input.waitlistEntryId)
    .eq('organization_id', input.organizationId)
    .eq('status', 'waiting')
    .eq('consent_granted', true)
    .select('*')
    .maybeSingle();

  if (error || !data) return { ok: false, error: 'Waitlist entry no longer eligible or already offered.' };
  return { ok: true, entry: data as Record<string, unknown> };
}
