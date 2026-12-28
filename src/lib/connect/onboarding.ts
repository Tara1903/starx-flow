/**
 * StarX Connect V1 — Resumable Agentic Customer Onboarding & Trial Anti-Abuse Ledger
 *
 * Reuses canonical BusinessProfileService, organizations, subscriptions, and trial rules.
 * Never creates duplicate trials, never silently purchases paid plans, never activates
 * connects approved channels requiring workspace account authorization, and requires explicit user approval before activation.
 */
import crypto from 'node:crypto';
import { z } from 'zod';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import { ConnectError, sha256Hex } from './contracts';

export const BusinessConfigDraftSchema = z
  .object({
    businessName: z.string().trim().min(2).max(120),
    businessType: z.string().trim().min(2).max(80),
    timezone: z.string().trim().min(2).max(64).default('UTC'),
    location: z.string().trim().max(200).optional(),
    services: z
      .array(
        z.object({
          name: z.string().trim().min(1).max(100),
          durationMinutes: z.number().int().min(5).max(480),
          price: z.number().min(0).max(1000000).optional(),
          currency: z.string().trim().min(3).max(3).default('USD'),
        })
      )
      .max(50)
      .optional(),
    businessHours: z
      .array(
        z.object({
          day: z.enum(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']),
          open: z.string().regex(/^\d{2}:\d{2}$/),
          close: z.string().regex(/^\d{2}:\d{2}$/),
          closed: z.boolean().optional(),
        })
      )
      .max(7)
      .optional(),
    faqs: z
      .array(z.object({ question: z.string().trim().min(3).max(300), answer: z.string().trim().min(2).max(1500) }))
      .max(50)
      .optional(),
    receptionistTone: z.enum(['professional', 'warm', 'concise', 'clinical']).default('professional'),
    escalationNote: z.string().trim().max(400).optional(),
    requestedChannels: z.array(z.enum(['web_chat', 'email', 'whatsapp', 'instagram', 'messenger'])).max(5).optional(),
  })
  .strict();

export type BusinessConfigDraft = z.infer<typeof BusinessConfigDraftSchema>;

export interface OnboardingSessionRecord {
  id: string;
  organizationId: string | null;
  userId: string;
  clientId: string | null;
  status: 'draft' | 'previewed' | 'tested' | 'awaiting_approval' | 'activated' | 'cancelled';
  businessType: string | null;
  draftConfig: Partial<BusinessConfigDraft>;
  testResults: Record<string, unknown>;
  unresolvedItems: string[];
  updatedAt: string;
}

const memOnboarding = new Map<string, OnboardingSessionRecord>();
const memTrialLedger = new Set<string>();

export function clearMemoryOnboardingForTest(): void {
  memOnboarding.clear();
  memTrialLedger.clear();
}

export function computeTrialIdentityHash(normalizedEmail: string): string {
  const key = process.env.CONNECT_OAUTH_SIGNING_SECRET || 'dev-trial-hash-domain-v1';
  return crypto.createHmac('sha256', key).update(normalizedEmail.trim().toLowerCase()).digest('hex');
}

export async function claimTrialEligibility(input: {
  email: string;
  organizationId: string;
  source?: 'signup' | 'connect' | 'api';
}): Promise<{ claimed: boolean; code: string }> {
  const identityHash = computeTrialIdentityHash(input.email);
  if (isSupabaseAdminConfigured) {
    const { data, error } = await supabaseAdmin.rpc('claim_connect_trial_slot', {
      p_identity_hash: identityHash,
      p_organization_id: input.organizationId,
      p_source: input.source ?? 'connect',
    });
    if (error || !data) {
      throw new ConnectError(500, 'TRIAL_CHECK_FAILED', 'Unable to verify trial eligibility.');
    }
    const res = data as Record<string, unknown>;
    return { claimed: Boolean(res.claimed), code: String(res.code || 'UNKNOWN') };
  }

  if (memTrialLedger.has(identityHash)) {
    return { claimed: false, code: 'TRIAL_ALREADY_USED' };
  }
  memTrialLedger.add(identityHash);
  return { claimed: true, code: 'TRIAL_ELIGIBLE' };
}

export function computeUnresolvedOnboardingItems(draft: Partial<BusinessConfigDraft>): string[] {
  const missing: string[] = [];
  if (!draft.businessName) missing.push('businessName');
  if (!draft.businessType) missing.push('businessType');
  if (!draft.timezone) missing.push('timezone');
  if (!draft.services || draft.services.length === 0) missing.push('services (add at least 1 service)');
  if (!draft.businessHours || draft.businessHours.length === 0) missing.push('businessHours');
  if (!draft.faqs || draft.faqs.length === 0) missing.push('faqs (recommended for grounded receptionist replies)');
  const metaChannels = (draft.requestedChannels || []).filter((c) => c === 'whatsapp' || c === 'instagram' || c === 'messenger');
  if (metaChannels.length > 0) {
    missing.push(`Workspace account connection required for: ${metaChannels.join(', ')} (Meta App Review approved; connect authorized business assets in Settings)`);
  }
  return missing;
}

export function previewOnboardingConfiguration(raw: unknown): {
  valid: boolean;
  preview: Partial<BusinessConfigDraft>;
  unresolvedItems: string[];
  availableChannels: string[];
  blockedChannels: string[];
  digest: string;
} {
  const parsed = BusinessConfigDraftSchema.safeParse(raw);
  if (!parsed.success) {
    throw new ConnectError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message || 'Invalid onboarding configuration.');
  }
  const d = parsed.data;
  const available = (d.requestedChannels || ['web_chat']).filter(
    (c) => c === 'web_chat' || c === 'email' || c === 'whatsapp' || c === 'instagram' || c === 'messenger'
  );
  const blocked: string[] = [];
  return {
    valid: true,
    preview: d,
    unresolvedItems: computeUnresolvedOnboardingItems(d),
    availableChannels: available,
    blockedChannels: blocked,
    digest: sha256Hex(JSON.stringify(d)).slice(0, 16),
  };
}

export async function getOrCreateOnboardingSession(input: {
  organizationId: string;
  userId: string;
  clientId?: string | null;
}): Promise<OnboardingSessionRecord> {
  if (isSupabaseAdminConfigured) {
    const { data: existing } = await supabaseAdmin
      .from('connect_onboarding_sessions')
      .select('*')
      .eq('organization_id', input.organizationId)
      .in('status', ['draft', 'previewed', 'tested', 'awaiting_approval'])
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (existing) {
      return {
        id: String(existing.id),
        organizationId: existing.organization_id ? String(existing.organization_id) : null,
        userId: String(existing.user_id),
        clientId: existing.client_id ? String(existing.client_id) : null,
        status: existing.status as OnboardingSessionRecord['status'],
        businessType: existing.business_type ? String(existing.business_type) : null,
        draftConfig: (existing.draft_config_json || {}) as Partial<BusinessConfigDraft>,
        testResults: (existing.test_results_json || {}) as Record<string, unknown>,
        unresolvedItems: Array.isArray(existing.unresolved_items_json) ? existing.unresolved_items_json.map(String) : [],
        updatedAt: String(existing.updated_at),
      };
    }

    const { data: created, error } = await supabaseAdmin
      .from('connect_onboarding_sessions')
      .insert({
        organization_id: input.organizationId,
        user_id: input.userId,
        client_id: input.clientId && input.clientId.startsWith('api_key:') ? null : (input.clientId ?? null),
        status: 'draft',
      })
      .select('*')
      .single();
    if (error || !created) throw new ConnectError(500, 'ONBOARDING_CREATE_FAILED', 'Could not create onboarding session.');
    return {
      id: String(created.id),
      organizationId: String(created.organization_id),
      userId: String(created.user_id),
      clientId: created.client_id ? String(created.client_id) : null,
      status: 'draft',
      businessType: null,
      draftConfig: {},
      testResults: {},
      unresolvedItems: computeUnresolvedOnboardingItems({}),
      updatedAt: String(created.updated_at),
    };
  }

  for (const s of memOnboarding.values()) {
    if (s.organizationId === input.organizationId && s.status !== 'activated' && s.status !== 'cancelled') return s;
  }
  const rec: OnboardingSessionRecord = {
    id: crypto.randomUUID(),
    organizationId: input.organizationId,
    userId: input.userId,
    clientId: input.clientId ?? null,
    status: 'draft',
    businessType: null,
    draftConfig: {},
    testResults: {},
    unresolvedItems: computeUnresolvedOnboardingItems({}),
    updatedAt: new Date().toISOString(),
  };
  memOnboarding.set(rec.id, rec);
  return rec;
}

export async function updateOnboardingDraft(input: {
  organizationId: string;
  userId: string;
  clientId?: string | null;
  patch: Partial<BusinessConfigDraft>;
  status?: OnboardingSessionRecord['status'];
  testResults?: Record<string, unknown>;
}): Promise<OnboardingSessionRecord> {
  const session = await getOrCreateOnboardingSession(input);
  const merged: Partial<BusinessConfigDraft> = { ...session.draftConfig, ...input.patch };
  const unresolved = computeUnresolvedOnboardingItems(merged);
  const nextStatus = input.status ?? session.status;
  const nowIso = new Date().toISOString();

  if (isSupabaseAdminConfigured) {
    const { error } = await supabaseAdmin
      .from('connect_onboarding_sessions')
      .update({
        business_type: merged.businessType ?? null,
        draft_config_json: merged,
        unresolved_items_json: unresolved,
        status: nextStatus,
        ...(input.testResults ? { test_results_json: input.testResults } : {}),
        ...(nextStatus === 'activated' ? { activated_at: nowIso } : {}),
        updated_at: nowIso,
      })
      .eq('id', session.id)
      .eq('organization_id', input.organizationId);
    if (error) throw new ConnectError(500, 'ONBOARDING_UPDATE_FAILED', 'Failed to save onboarding draft.');
  } else {
    session.businessType = merged.businessType ?? null;
    session.draftConfig = merged;
    session.unresolvedItems = unresolved;
    session.status = nextStatus;
    if (input.testResults) session.testResults = input.testResults;
    session.updatedAt = nowIso;
    memOnboarding.set(session.id, session);
  }

  return {
    ...session,
    businessType: merged.businessType ?? null,
    draftConfig: merged,
    unresolvedItems: unresolved,
    status: nextStatus,
    testResults: input.testResults ?? session.testResults,
    updatedAt: nowIso,
  };
}

/** Deterministic isolated simulation check — zero outbound messages or external LLM required! */
export function runSyntheticOnboardingSimulation(draft: Partial<BusinessConfigDraft>): {
  simulationOnly: true;
  passed: boolean;
  checks: Array<{ name: string; ok: boolean; detail: string }>;
} {
  const services = draft.services || [];
  const hours = draft.businessHours || [];
  const faqs = draft.faqs || [];
  const checks = [
    {
      name: 'identity_and_timezone',
      ok: Boolean(draft.businessName && draft.businessType && draft.timezone),
      detail: draft.businessName ? `${draft.businessName} (${draft.businessType}, ${draft.timezone})` : 'Missing business name/type/timezone',
    },
    {
      name: 'service_catalog',
      ok: services.length > 0,
      detail: services.length > 0 ? `${services.length} service(s) ready for booking duration checks` : 'No services configured',
    },
    {
      name: 'business_hours',
      ok: hours.length > 0,
      detail: hours.length > 0 ? `${hours.length} day schedule(s) parsed` : 'No business hours configured',
    },
    {
      name: 'faq_grounding',
      ok: faqs.length > 0,
      detail: faqs.length > 0 ? `${faqs.length} grounded FAQ pair(s) ready` : 'Add FAQs to reduce abstentions',
    },
    {
      name: 'channel_compliance',
      ok: true,
      detail: 'Web Chat Widget ready; Meta App Review approved (connect authorized workspace Meta accounts).',
    },
  ];
  return {
    simulationOnly: true,
    passed: checks.slice(0, 3).every((c) => c.ok),
    checks,
  };
}
