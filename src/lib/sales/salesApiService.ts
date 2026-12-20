import crypto from 'node:crypto';
import { CrmService } from '@/lib/crm/crmService';
import { leadWorkspaceFilter } from '@/lib/crm/leadScope';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import {
  clearSalesCapabilityInMemory,
  getInMemoryAuditLogs,
  listInMemorySalesProfiles,
  loadWorkspaceSalesPolicy,
  recordSalesAudit,
  setInMemorySalesProfile,
  setInMemoryWorkspacePolicy,
  type ResolvedSalesActor,
  type SalesProfileRole,
} from './capabilityProfile';
import {
  F100_TOTAL_SLOTS,
  getCampaignState,
  previewFounding100Offer,
  reconcilePendingFounding100Offers,
  remainingSlots,
} from './founding100Engine';
import {
  ApplyReviewBatchSchema,
  AppendActivityV1Schema,
  CreateFollowUpV1Schema,
  DirectCreateLeadV1Schema,
  DirectPatchLeadV1Schema,
  GovernanceMutationSchema,
  ListActivitiesQuerySchema,
  ListLeadsQuerySchema,
  MAX_PROPOSAL_BATCH_ITEMS,
  MAX_PROPOSAL_JSON_BYTES,
  MAX_REPORT_WINDOW_DAYS,
  PatchFollowUpV1Schema,
  ReportSummaryQuerySchema,
  SalesProposalsBatchV1Schema,
} from './schemas';
import { STAGING_SYNTHETIC_LEADS } from './stagingFixtures';

export const FREE_EMAIL_DOMAINS = new Set([
  'gmail.com',
  'googlemail.com',
  'yahoo.com',
  'yahoo.co.uk',
  'outlook.com',
  'hotmail.com',
  'live.com',
  'icloud.com',
  'me.com',
  'proton.me',
  'protonmail.com',
  'aol.com',
]);

export class SalesApiError extends Error {
  status: number;
  code: string;
  retryable: boolean;

  constructor(status: number, code: string, message: string, retryable = false) {
    super(message);
    this.status = status;
    this.code = code;
    this.retryable = retryable;
  }
}

export interface SalesLeadProjection {
  lead_id: string;
  business_id: string | null;
  display_name: string;
  company_name: string | null;
  company_domain: string | null;
  stage: 'new' | 'contacted' | 'qualified' | 'converted' | 'lost';
  version: number;
  contactability: 'contactable' | 'replied_stop' | 'suppressed' | 'bounced' | 'unsubscribed';
  suppression_reason: string | null;
  qualification_score: number;
  qualification_note: string | null;
  source_ref: string | null;
  next_follow_up_at: string | null;
  updated_at: string;
}

export interface SalesActivityProjection {
  activity_id: string;
  lead_id: string;
  kind: string;
  title: string;
  summary: string | null;
  source: string;
  evidence_ref: string | null;
  occurred_at: string;
  is_proposal_draft: boolean;
}

export interface SalesFollowUpProjection {
  task_id: string;
  lead_id: string | null;
  summary: string;
  due_at: string | null;
  status: string;
  priority: string;
  created_at: string;
}

export interface SalesProposalItemRecord {
  proposal_id: string;
  batch_id: string;
  client_ref: string;
  action: 'draft_lead' | 'propose_lead_patch' | 'propose_note' | 'propose_follow_up' | 'offer_preview';
  target_lead_id: string | null;
  base_version: number | null;
  input_payload: Record<string, unknown>;
  diff_summary: Record<string, unknown>;
  status: 'pending_review' | 'approved' | 'applied' | 'conflict' | 'rejected' | 'superseded';
  conflict_reasons: string[];
  resulting_entity_id: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  applied_by: string | null;
  applied_at: string | null;
  created_at: string;
}

export interface SalesReviewBatchRecord {
  batch_id: string;
  organization_id: string;
  snapshot_id: string;
  created_by: string;
  source_mode: 'browser' | 'api' | 'manual_import' | 'mcp';
  import_digest: string;
  status: 'pending_review' | 'partially_applied' | 'applied' | 'discarded';
  version: number;
  created_at: string;
  updated_at: string;
  items: SalesProposalItemRecord[];
}

interface StoredLead extends SalesLeadProjection {
  organization_id: string;
  user_id: string;
  email: string | null;
  phone: string | null;
  has_authoritative_conversion?: boolean;
}

interface StoredSnapshot {
  id: string;
  organizationId: string;
  createdBy: string;
  snapshotHash: string;
  leadCount: number;
  expiresAt: string;
  createdAt: string;
}

// -----------------------------------------------------------------------------
// In-Memory Staging / Verification Stores
// -----------------------------------------------------------------------------
const memoryIdempotency = new Map<string, { requestHash: string; statusCode: number; responseBody: unknown }>();
const memoryLeads = new Map<string, StoredLead>();
const memoryActivities = new Map<string, SalesActivityProjection & { organization_id: string }>();
const memoryFollowUps = new Map<string, SalesFollowUpProjection & { organization_id: string }>();
const memorySnapshots = new Map<string, StoredSnapshot>();
const memoryReviewBatches = new Map<string, SalesReviewBatchRecord>();

export function clearSalesServiceInMemory() {
  memoryIdempotency.clear();
  memoryLeads.clear();
  memoryActivities.clear();
  memoryFollowUps.clear();
  memorySnapshots.clear();
  memoryReviewBatches.clear();
}

export function seedInMemorySalesWorkspace(organizationId: string, ownerUserId: string) {
  const now = new Date().toISOString();
  for (const fixture of STAGING_SYNTHETIC_LEADS) {
    memoryLeads.set(fixture.id, {
      organization_id: organizationId,
      user_id: ownerUserId,
      lead_id: fixture.id,
      business_id: fixture.business_id,
      display_name: fixture.name,
      company_name: fixture.company_name,
      company_domain: fixture.company_domain,
      email: fixture.email,
      phone: fixture.phone,
      stage: fixture.status,
      version: fixture.version,
      contactability: fixture.contactability,
      suppression_reason: fixture.suppression_reason,
      qualification_score: fixture.score,
      qualification_note: fixture.qualification_note,
      source_ref: fixture.source_ref,
      next_follow_up_at: null,
      updated_at: now,
    });
  }
}

export function setInMemoryLeadConversionEvidence(leadId: string, verified: boolean) {
  const lead = memoryLeads.get(leadId);
  if (lead) {
    lead.has_authoritative_conversion = verified;
  }
}

// -----------------------------------------------------------------------------
// Helpers: Cursors, Domains, Projections, Durable Idempotency
// -----------------------------------------------------------------------------
function cursorSecret(): string {
  const secret = process.env.SALES_CURSOR_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (secret) return secret;
  if (process.env.NODE_ENV === 'production') {
    throw new SalesApiError(503, 'CURSOR_SECRET_MISSING', 'Sales pagination secret is not configured.');
  }
  return 'starx-dev-only-sales-cursor-secret';
}

export function encodeSalesCursor(offset: number): string {
  const payload = JSON.stringify({ offset, v: 1 });
  const sig = crypto.createHmac('sha256', cursorSecret()).update(payload).digest('hex').slice(0, 24);
  return Buffer.from(JSON.stringify({ p: payload, s: sig }), 'utf8').toString('base64url');
}

export function decodeSalesCursor(cursor?: string): number {
  if (!cursor) return 0;
  try {
    const raw = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')) as { p?: string; s?: string };
    if (typeof raw?.p !== 'string' || typeof raw?.s !== 'string') {
      throw new SalesApiError(400, 'INVALID_CURSOR', 'Pagination cursor is malformed.');
    }
    const expected = crypto.createHmac('sha256', cursorSecret()).update(raw.p).digest('hex').slice(0, 24);
    const actualBuf = Buffer.from(raw.s, 'utf8');
    const expectedBuf = Buffer.from(expected, 'utf8');
    if (actualBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(actualBuf, expectedBuf)) {
      throw new SalesApiError(400, 'INVALID_CURSOR', 'Pagination cursor signature is invalid.');
    }
    const inner = JSON.parse(raw.p) as { offset?: number; v?: number };
    if (typeof inner.offset !== 'number' || !Number.isInteger(inner.offset) || inner.offset < 0) {
      throw new SalesApiError(400, 'INVALID_CURSOR', 'Pagination cursor offset is invalid.');
    }
    return inner.offset;
  } catch (err) {
    if (err instanceof SalesApiError) throw err;
    throw new SalesApiError(400, 'INVALID_CURSOR', 'Pagination cursor could not be decoded.');
  }
}

export function extractCorporateDomain(value?: string | null): string | null {
  if (!value) return null;
  let cleaned = value.trim().toLowerCase();
  if (!cleaned) return null;
  if (cleaned.includes('@')) {
    cleaned = cleaned.split('@')[1] || '';
  } else {
    cleaned = cleaned.replace(/^https?:\/\//, '').split('/')[0].split(':')[0];
  }
  if (!cleaned || !cleaned.includes('.')) return null;
  if (FREE_EMAIL_DOMAINS.has(cleaned)) return null;
  return cleaned;
}

function stableHash(value: unknown): string {
  return crypto.createHash('sha256').update(JSON.stringify(value ?? null)).digest('hex');
}

function toLeadProjection(row: Record<string, unknown>): SalesLeadProjection {
  const domain =
    extractCorporateDomain(typeof row.website === 'string' ? row.website : null) ||
    extractCorporateDomain(typeof row.company_domain === 'string' ? row.company_domain : null) ||
    extractCorporateDomain(typeof row.email === 'string' ? row.email : null);

  return {
    lead_id: String(row.id ?? row.lead_id),
    business_id: typeof row.business_id === 'string' ? row.business_id : null,
    display_name: String(row.name ?? row.display_name ?? 'Unnamed Lead'),
    company_name: typeof row.company_name === 'string' ? row.company_name : null,
    company_domain: domain,
    stage: (typeof row.status === 'string' ? row.status : typeof row.stage === 'string' ? row.stage : 'new') as SalesLeadProjection['stage'],
    version: Number(row.version ?? 1),
    contactability: (typeof row.contactability === 'string' ? row.contactability : 'contactable') as SalesLeadProjection['contactability'],
    suppression_reason: typeof row.suppression_reason === 'string' ? row.suppression_reason : null,
    qualification_score: Number(row.score ?? row.qualification_score ?? 50),
    qualification_note:
      typeof row.qualification_note === 'string'
        ? row.qualification_note
        : typeof row.notes === 'string'
          ? row.notes
          : null,
    source_ref: typeof row.source_ref === 'string' ? row.source_ref : typeof row.source === 'string' ? row.source : null,
    next_follow_up_at: typeof row.next_follow_up_at === 'string' ? row.next_follow_up_at : null,
    updated_at: String(row.updated_at ?? new Date().toISOString()),
  };
}

export async function runDurableSalesIdempotency<T>(params: {
  organizationId: string;
  actorUserId: string;
  operation: string;
  idempotencyKey?: string | null;
  payload: unknown;
  execute: () => Promise<{ statusCode: number; body: T }>;
}): Promise<{ statusCode: number; body: T; replayed: boolean }> {
  if (!params.idempotencyKey) {
    const out = await params.execute();
    return { ...out, replayed: false };
  }

  const trimmedKey = params.idempotencyKey.trim();
  if (!trimmedKey || trimmedKey.length > 160) {
    throw new SalesApiError(400, 'INVALID_IDEMPOTENCY_KEY', 'Idempotency-Key header must be 1-160 characters.');
  }

  const requestHash = stableHash(params.payload);
  const memKey = `${params.organizationId}:${params.actorUserId}:${params.operation}:${trimmedKey}`;

  if (isSupabaseAdminConfigured) {
    try {
      const { data: existing } = await supabaseAdmin
        .from('sales_api_idempotency')
        .select('request_hash, status_code, response_body')
        .eq('organization_id', params.organizationId)
        .eq('actor_user_id', params.actorUserId)
        .eq('operation', params.operation)
        .eq('idempotency_key', trimmedKey)
        .maybeSingle();

      if (existing) {
        if (existing.request_hash !== requestHash) {
          throw new SalesApiError(409, 'IDEMPOTENCY_CONFLICT', 'Idempotency-Key reused with a different request payload.');
        }
        return {
          statusCode: Number(existing.status_code),
          body: existing.response_body as T,
          replayed: true,
        };
      }
    } catch (err) {
      if (err instanceof SalesApiError) throw err;
    }
  } else {
    const memHit = memoryIdempotency.get(memKey);
    if (memHit) {
      if (memHit.requestHash !== requestHash) {
        throw new SalesApiError(409, 'IDEMPOTENCY_CONFLICT', 'Idempotency-Key reused with a different request payload.');
      }
      return { statusCode: memHit.statusCode, body: memHit.responseBody as T, replayed: true };
    }
  }

  const result = await params.execute();

  if (isSupabaseAdminConfigured) {
    try {
      await supabaseAdmin.from('sales_api_idempotency').insert({
        organization_id: params.organizationId,
        actor_user_id: params.actorUserId,
        operation: params.operation,
        idempotency_key: trimmedKey,
        request_hash: requestHash,
        status_code: result.statusCode,
        response_body: result.body as Record<string, unknown>,
      });
    } catch {
      // Ignore race insert; first winner persists
    }
  } else {
    memoryIdempotency.set(memKey, {
      requestHash,
      statusCode: result.statusCode,
      responseBody: result.body,
    });
  }

  return { ...result, replayed: false };
}

async function fetchWorkspaceLead(actor: ResolvedSalesActor, leadId: string): Promise<StoredLead | null> {
  if (isSupabaseAdminConfigured) {
    const { data } = await supabaseAdmin
      .from('leads')
      .select('id, user_id, organization_id, name, company_name, website, email, phone, status, score, version, business_id, contactability, suppression_reason, qualification_note, notes, source_ref, source, next_follow_up_at, updated_at')
      .eq('id', leadId)
      .or(leadWorkspaceFilter(actor.organizationId, actor.userId))
      .maybeSingle();
    if (!data) return null;
    const proj = toLeadProjection(data as Record<string, unknown>);
    return {
      ...proj,
      organization_id: String(data.organization_id || actor.organizationId),
      user_id: String(data.user_id || actor.userId),
      email: typeof data.email === 'string' ? data.email : null,
      phone: typeof data.phone === 'string' ? data.phone : null,
    };
  }

  const found = memoryLeads.get(leadId);
  if (!found || found.organization_id !== actor.organizationId) return null;
  return found;
}

async function hasAuthoritativeConversionEvidence(actor: ResolvedSalesActor, lead: StoredLead): Promise<boolean> {
  if (!isSupabaseAdminConfigured) {
    return Boolean(lead.has_authoritative_conversion);
  }

  if (lead.business_id) {
    const { data: offer } = await supabaseAdmin
      .from('founding100_offers')
      .select('id')
      .eq('organization_id', actor.organizationId)
      .eq('business_id', lead.business_id)
      .eq('state', 'redeemed')
      .limit(1)
      .maybeSingle();
    if (offer) return true;
  }

  const { data: order } = await supabaseAdmin
    .from('orders')
    .select('id')
    .eq('organization_id', actor.organizationId)
    .eq('lead_id', lead.lead_id)
    .eq('payment_status', 'paid')
    .limit(1)
    .maybeSingle();

  return Boolean(order);
}

// -----------------------------------------------------------------------------
// Lead Read / Create / Patch / Timeline / Activities / Follow-Ups
// -----------------------------------------------------------------------------
export async function listSalesLeads(actor: ResolvedSalesActor, rawQuery: Record<string, unknown>) {
  const parsed = ListLeadsQuerySchema.safeParse(rawQuery);
  if (!parsed.success) {
    throw new SalesApiError(422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message || 'Invalid leads query');
  }
  const offset = decodeSalesCursor(parsed.data.cursor);
  const limit = parsed.data.limit;
  const qLower = parsed.data.q?.trim().toLowerCase();

  if (isSupabaseAdminConfigured) {
    let query = supabaseAdmin
      .from('leads')
      .select('id, user_id, organization_id, name, company_name, website, email, phone, status, score, version, business_id, contactability, suppression_reason, qualification_note, notes, source_ref, source, next_follow_up_at, updated_at')
      .or(leadWorkspaceFilter(actor.organizationId, actor.userId))
      .order('updated_at', { ascending: false })
      .order('id', { ascending: true });

    if (parsed.data.stage) query = query.eq('status', parsed.data.stage);
    if (parsed.data.business_id) query = query.eq('business_id', parsed.data.business_id);
    if (qLower) {
      const safe = qLower.replace(/[,%()]/g, ' ').trim();
      if (safe) {
        query = query.or(`name.ilike.%${safe}%,company_name.ilike.%${safe}%,website.ilike.%${safe}%`);
      }
    }

    const { data, error } = await query.range(offset, offset + limit);
    if (error) throw new SalesApiError(500, 'LEADS_QUERY_FAILED', 'Failed to list workspace leads.');

    const rows = (data || []).map((r) => toLeadProjection(r as Record<string, unknown>));
    const hasMore = rows.length > limit;
    const items = rows.slice(0, limit);
    return {
      items,
      next_cursor: hasMore ? encodeSalesCursor(offset + limit) : null,
    };
  }

  let list = Array.from(memoryLeads.values()).filter((l) => l.organization_id === actor.organizationId);
  if (parsed.data.stage) list = list.filter((l) => l.stage === parsed.data.stage);
  if (parsed.data.business_id) list = list.filter((l) => l.business_id === parsed.data.business_id);
  if (qLower) {
    list = list.filter((l) =>
      `${l.display_name} ${l.company_name || ''} ${l.company_domain || ''}`.toLowerCase().includes(qLower)
    );
  }
  list.sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  const slice = list.slice(offset, offset + limit);
  const hasMore = list.length > offset + limit;
  return {
    items: slice.map((l) => toLeadProjection(l as unknown as Record<string, unknown>)),
    next_cursor: hasMore ? encodeSalesCursor(offset + limit) : null,
  };
}

export async function createSalesLeadDirect(actor: ResolvedSalesActor, rawBody: unknown) {
  const parsed = DirectCreateLeadV1Schema.safeParse(rawBody);
  if (!parsed.success) {
    throw new SalesApiError(422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message || 'Invalid create lead payload');
  }
  const input = parsed.data;
  const domain = extractCorporateDomain(input.company_domain) || extractCorporateDomain(input.email);
  const emailLower = input.email?.trim().toLowerCase() || null;
  const now = new Date().toISOString();

  // Duplicate lead prevention across workspace records
  if (isSupabaseAdminConfigured) {
    if (emailLower) {
      const { data: dupEmail } = await supabaseAdmin
        .from('leads')
        .select('id, name')
        .or(leadWorkspaceFilter(actor.organizationId, actor.userId))
        .ilike('email', emailLower)
        .limit(1)
        .maybeSingle();
      if (dupEmail) {
        throw new SalesApiError(409, 'DUPLICATE_LEAD_DETECTED', `Lead with this email already exists (${dupEmail.name}).`);
      }
    }
    if (input.business_id) {
      const { data: dupBiz } = await supabaseAdmin
        .from('leads')
        .select('id, name')
        .or(leadWorkspaceFilter(actor.organizationId, actor.userId))
        .eq('business_id', input.business_id)
        .limit(1)
        .maybeSingle();
      if (dupBiz) {
        throw new SalesApiError(409, 'DUPLICATE_LEAD_DETECTED', `Lead for business ${input.business_id} already exists (${dupBiz.name}).`);
      }
    }
    if (domain) {
      const { data: dupDom } = await supabaseAdmin
        .from('leads')
        .select('id, name')
        .or(leadWorkspaceFilter(actor.organizationId, actor.userId))
        .ilike('website', `%${domain}%`)
        .ilike('name', input.display_name)
        .limit(1)
        .maybeSingle();
      if (dupDom) {
        throw new SalesApiError(409, 'DUPLICATE_LEAD_DETECTED', `Matching lead "${dupDom.name}" at ${domain} already exists.`);
      }
    }

    const { data, error } = await supabaseAdmin
      .from('leads')
      .insert({
        organization_id: actor.organizationId,
        user_id: actor.userId,
        name: input.display_name,
        company_name: input.company_name || null,
        business_id: input.business_id || null,
        website: domain ? `https://${domain}` : null,
        email: emailLower,
        phone: input.phone || null,
        status: input.stage,
        source: 'manual',
        source_ref: input.source_ref,
        score: input.qualification_score ?? 55,
        qualification_note: input.qualification_note || null,
        next_follow_up_at: input.next_follow_up_at ?? null,
        version: 1,
        contactability: 'contactable',
      })
      .select('*')
      .single();

    if (error || !data) {
      throw new SalesApiError(500, 'LEAD_CREATE_FAILED', 'Could not create lead in workspace.');
    }

    await recordSalesAudit({
      organizationId: actor.organizationId,
      actorId: actor.userId,
      actorProfile: actor.actorProfile,
      action: 'sales.lead.create',
      resourceType: 'lead',
      resourceId: data.id,
      objectVersion: Number(data.version ?? 1),
      requestId: actor.requestId,
      permissionChecked: 'routine_crm',
      outcome: 'allowed',
    });

    return toLeadProjection(data as Record<string, unknown>);
  }

  const memDup = Array.from(memoryLeads.values()).find(
    (l) =>
      l.organization_id === actor.organizationId &&
      ((emailLower && l.email?.toLowerCase() === emailLower) ||
        (input.business_id && l.business_id === input.business_id) ||
        (domain && l.company_domain === domain && l.display_name.toLowerCase() === input.display_name.toLowerCase()))
  );
  if (memDup) {
    throw new SalesApiError(409, 'DUPLICATE_LEAD_DETECTED', `Matching lead "${memDup.display_name}" already exists.`);
  }

  const newLead: StoredLead = {
    organization_id: actor.organizationId,
    user_id: actor.userId,
    lead_id: crypto.randomUUID(),
    business_id: input.business_id || null,
    display_name: input.display_name,
    company_name: input.company_name || null,
    company_domain: domain,
    email: emailLower,
    phone: input.phone || null,
    stage: input.stage,
    version: 1,
    contactability: 'contactable',
    suppression_reason: null,
    qualification_score: input.qualification_score ?? 55,
    qualification_note: input.qualification_note || null,
    source_ref: input.source_ref,
    next_follow_up_at: input.next_follow_up_at ?? null,
    updated_at: now,
  };
  memoryLeads.set(newLead.lead_id, newLead);

  await recordSalesAudit({
    organizationId: actor.organizationId,
    actorId: actor.userId,
    actorProfile: actor.actorProfile,
    action: 'sales.lead.create',
    resourceType: 'lead',
    resourceId: newLead.lead_id,
    objectVersion: 1,
    requestId: actor.requestId,
    permissionChecked: 'routine_crm',
    outcome: 'allowed',
  });

  return toLeadProjection(newLead as unknown as Record<string, unknown>);
}

export async function patchSalesLeadDirect(
  actor: ResolvedSalesActor,
  leadId: string,
  rawBody: unknown,
  ifMatchHeader?: string | null
) {
  const parsed = DirectPatchLeadV1Schema.safeParse(rawBody);
  if (!parsed.success) {
    throw new SalesApiError(422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message || 'Invalid lead patch payload');
  }
  const lead = await fetchWorkspaceLead(actor, leadId);
  if (!lead) throw new SalesApiError(404, 'LEAD_NOT_FOUND', 'Lead does not belong to this workspace.');

  const headerVersionRaw = ifMatchHeader?.replace(/^(W\/)?"?|"?$/g, '').trim();
  const headerVersion = headerVersionRaw && /^\d+$/.test(headerVersionRaw) ? Number(headerVersionRaw) : undefined;
  const expectedVersion = parsed.data.version ?? headerVersion;
  if (!expectedVersion) {
    throw new SalesApiError(400, 'VERSION_REQUIRED', 'Include lead version in If-Match header or body.version.');
  }
  if (expectedVersion !== lead.version) {
    throw new SalesApiError(409, 'STALE_VERSION', `Expected lead version ${expectedVersion}, current version is ${lead.version}.`);
  }

  if (parsed.data.stage === 'converted') {
    const hasEvidence = await hasAuthoritativeConversionEvidence(actor, lead);
    if (!hasEvidence) {
      throw new SalesApiError(
        409,
        'CONVERSION_EVIDENCE_REQUIRED',
        'Cannot mark lead converted without verified checkout/subscription or redeemed Founding 100 offer.'
      );
    }
  }

  const now = new Date().toISOString();
  const nextDomain =
    parsed.data.company_domain !== undefined
      ? extractCorporateDomain(parsed.data.company_domain)
      : undefined;
  if (isSupabaseAdminConfigured) {
    const updates: Record<string, unknown> = { updated_at: now };
    if (parsed.data.display_name !== undefined) updates.name = parsed.data.display_name;
    if (parsed.data.company_name !== undefined) updates.company_name = parsed.data.company_name;
    if (nextDomain !== undefined) updates.website = nextDomain ? `https://${nextDomain}` : null;
    if (parsed.data.email !== undefined) updates.email = parsed.data.email;
    if (parsed.data.phone !== undefined) updates.phone = parsed.data.phone;
    if (parsed.data.source_ref !== undefined) updates.source_ref = parsed.data.source_ref;
    if (parsed.data.stage !== undefined) updates.status = parsed.data.stage;
    if (parsed.data.qualification_score !== undefined) updates.score = parsed.data.qualification_score;
    if (parsed.data.qualification_note !== undefined) updates.qualification_note = parsed.data.qualification_note;
    if (parsed.data.next_follow_up_at !== undefined) updates.next_follow_up_at = parsed.data.next_follow_up_at;
    if (parsed.data.contactability !== undefined) {
      updates.contactability = parsed.data.contactability;
      updates.suppressed_at = parsed.data.contactability === 'contactable' ? null : now;
      if (parsed.data.suppression_reason !== undefined) updates.suppression_reason = parsed.data.suppression_reason;
    }

    const { data, error } = await supabaseAdmin
      .from('leads')
      .update(updates)
      .eq('id', leadId)
      .eq('version', expectedVersion)
      .select('*')
      .maybeSingle();

    if (error) throw new SalesApiError(500, 'LEAD_PATCH_FAILED', 'Failed to update lead.');
    if (!data) throw new SalesApiError(409, 'STALE_VERSION', 'Lead version changed concurrently.');

    await recordSalesAudit({
      organizationId: actor.organizationId,
      actorId: actor.userId,
      actorProfile: actor.actorProfile,
      action: 'sales.lead.patch',
      resourceType: 'lead',
      resourceId: leadId,
      objectVersion: Number(data.version),
      requestId: actor.requestId,
      permissionChecked: 'routine_crm',
      outcome: 'allowed',
    });

    return toLeadProjection(data as Record<string, unknown>);
  }

  if (parsed.data.display_name !== undefined) lead.display_name = parsed.data.display_name;
  if (parsed.data.company_name !== undefined) lead.company_name = parsed.data.company_name;
  if (nextDomain !== undefined) lead.company_domain = nextDomain;
  if (parsed.data.email !== undefined) lead.email = parsed.data.email;
  if (parsed.data.phone !== undefined) lead.phone = parsed.data.phone;
  if (parsed.data.source_ref !== undefined) lead.source_ref = parsed.data.source_ref;
  if (parsed.data.stage !== undefined) lead.stage = parsed.data.stage;
  if (parsed.data.qualification_score !== undefined) lead.qualification_score = parsed.data.qualification_score;
  if (parsed.data.qualification_note !== undefined) lead.qualification_note = parsed.data.qualification_note;
  if (parsed.data.next_follow_up_at !== undefined) lead.next_follow_up_at = parsed.data.next_follow_up_at;
  if (parsed.data.contactability !== undefined) {
    lead.contactability = parsed.data.contactability;
    lead.suppression_reason =
      parsed.data.contactability === 'contactable'
        ? null
        : parsed.data.suppression_reason || lead.suppression_reason || 'Marked non-contactable';
  }
  lead.version += 1;
  lead.updated_at = now;

  await recordSalesAudit({
    organizationId: actor.organizationId,
    actorId: actor.userId,
    actorProfile: actor.actorProfile,
    action: 'sales.lead.patch',
    resourceType: 'lead',
    resourceId: leadId,
    objectVersion: lead.version,
    requestId: actor.requestId,
    permissionChecked: 'routine_crm',
    outcome: 'allowed',
  });

  return toLeadProjection(lead as unknown as Record<string, unknown>);
}

export async function getLeadTimeline(actor: ResolvedSalesActor, rawQuery: Record<string, unknown>) {
  const parsed = ListActivitiesQuerySchema.safeParse(rawQuery);
  if (!parsed.success) {
    throw new SalesApiError(422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message || 'Invalid timeline query');
  }
  const lead = await fetchWorkspaceLead(actor, parsed.data.lead_id);
  if (!lead) throw new SalesApiError(404, 'LEAD_NOT_FOUND', 'Lead does not belong to this workspace.');

  const offset = decodeSalesCursor(parsed.data.cursor);
  const limit = parsed.data.limit;

  if (isSupabaseAdminConfigured) {
    const { data, error } = await supabaseAdmin
      .from('crm_activities')
      .select('id, lead_id, activity_type, title, body, source, evidence_ref, occurred_at, created_at, is_proposal_draft')
      .eq('organization_id', actor.organizationId)
      .eq('lead_id', lead.lead_id)
      .order('occurred_at', { ascending: false })
      .range(offset, offset + limit);

    if (error) throw new SalesApiError(500, 'TIMELINE_QUERY_FAILED', 'Failed to load lead timeline.');

    const rows: SalesActivityProjection[] = (data || []).map((row) => ({
      activity_id: row.id,
      lead_id: row.lead_id,
      kind: row.activity_type,
      title: row.title,
      summary: row.body ?? null,
      source: row.source || 'crm',
      evidence_ref: row.evidence_ref ?? null,
      occurred_at: row.occurred_at || row.created_at,
      is_proposal_draft: Boolean(row.is_proposal_draft),
    }));

    return {
      lead: toLeadProjection(lead as unknown as Record<string, unknown>),
      items: rows.slice(0, limit),
      next_cursor: rows.length > limit ? encodeSalesCursor(offset + limit) : null,
    };
  }

  const rows = Array.from(memoryActivities.values())
    .filter((a) => a.organization_id === actor.organizationId && a.lead_id === lead.lead_id)
    .sort((a, b) => b.occurred_at.localeCompare(a.occurred_at));

  return {
    lead: toLeadProjection(lead as unknown as Record<string, unknown>),
    items: rows.slice(offset, offset + limit).map(({ organization_id: _org, ...rest }) => rest),
    next_cursor: rows.length > offset + limit ? encodeSalesCursor(offset + limit) : null,
  };
}

export async function appendSalesActivity(actor: ResolvedSalesActor, leadId: string, rawBody: unknown) {
  const parsed = AppendActivityV1Schema.safeParse(rawBody);
  if (!parsed.success) {
    throw new SalesApiError(422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message || 'Invalid activity payload');
  }
  const lead = await fetchWorkspaceLead(actor, leadId);
  if (!lead) throw new SalesApiError(404, 'LEAD_NOT_FOUND', 'Lead does not belong to this workspace.');

  const occurredAt = parsed.data.occurred_at || new Date().toISOString();
  const title = parsed.data.kind === 'demo_outcome' ? 'Sales Demo Outcome' : 'Sales Ops Note';

  if (isSupabaseAdminConfigured) {
    const created = await CrmService.recordActivity({
      organizationId: actor.organizationId,
      leadId,
      actorId: actor.userId,
      activityType: parsed.data.kind,
      title,
      body: parsed.data.summary,
      metadata: {
        evidence_ref: parsed.data.evidence_ref ?? null,
        occurred_at: occurredAt,
        actor_profile: actor.actorProfile,
      },
    });
    if (!created) throw new SalesApiError(500, 'ACTIVITY_CREATE_FAILED', 'Failed to record CRM activity.');

    if (parsed.data.evidence_ref || parsed.data.occurred_at) {
      await supabaseAdmin
        .from('crm_activities')
        .update({
          source: 'sales_ops',
          evidence_ref: parsed.data.evidence_ref ?? null,
          occurred_at: occurredAt,
        })
        .eq('id', created.id);
    }

    await recordSalesAudit({
      organizationId: actor.organizationId,
      actorId: actor.userId,
      actorProfile: actor.actorProfile,
      action: 'sales.activity.append',
      resourceType: 'crm_activity',
      resourceId: created.id,
      requestId: actor.requestId,
      permissionChecked: 'routine_crm',
      outcome: 'allowed',
    });

    return {
      activity_id: created.id,
      lead_id: leadId,
      kind: parsed.data.kind,
      title,
      summary: parsed.data.summary,
      source: 'sales_ops',
      evidence_ref: parsed.data.evidence_ref ?? null,
      occurred_at: occurredAt,
      is_proposal_draft: false,
    } satisfies SalesActivityProjection;
  }

  const activity: SalesActivityProjection & { organization_id: string } = {
    organization_id: actor.organizationId,
    activity_id: crypto.randomUUID(),
    lead_id: leadId,
    kind: parsed.data.kind,
    title,
    summary: parsed.data.summary,
    source: 'sales_ops',
    evidence_ref: parsed.data.evidence_ref ?? null,
    occurred_at: occurredAt,
    is_proposal_draft: false,
  };
  memoryActivities.set(activity.activity_id, activity);
  const { organization_id: _org, ...out } = activity;
  return out;
}

export async function listSalesFollowUps(actor: ResolvedSalesActor, rawLeadId?: string) {
  if (isSupabaseAdminConfigured) {
    let query = supabaseAdmin
      .from('tasks')
      .select('id, lead_id, title, description, due_date, status, priority, created_at')
      .eq('organization_id', actor.organizationId)
      .order('created_at', { ascending: false })
      .limit(100);
    if (rawLeadId) query = query.eq('lead_id', rawLeadId);
    const { data, error } = await query;
    if (error) throw new SalesApiError(500, 'FOLLOWUPS_QUERY_FAILED', 'Failed to list follow-up tasks.');
    return (data || []).map((row) => ({
      task_id: row.id,
      lead_id: row.lead_id ?? null,
      summary: row.title,
      due_at: row.due_date ?? null,
      status: row.status || 'todo',
      priority: row.priority || 'medium',
      created_at: row.created_at,
    })) satisfies SalesFollowUpProjection[];
  }

  return Array.from(memoryFollowUps.values())
    .filter((t) => t.organization_id === actor.organizationId && (!rawLeadId || t.lead_id === rawLeadId))
    .map(({ organization_id: _org, ...rest }) => rest);
}

export async function createSalesFollowUp(actor: ResolvedSalesActor, rawBody: unknown) {
  const parsed = CreateFollowUpV1Schema.safeParse(rawBody);
  if (!parsed.success) {
    throw new SalesApiError(422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message || 'Invalid follow-up payload');
  }
  const lead = await fetchWorkspaceLead(actor, parsed.data.lead_id);
  if (!lead) throw new SalesApiError(404, 'LEAD_NOT_FOUND', 'Lead does not belong to this workspace.');

  if (lead.contactability !== 'contactable') {
    throw new SalesApiError(
      409,
      'LEAD_SUPPRESSED',
      `Follow-up blocked: lead contactability is "${lead.contactability}".`
    );
  }

  if (isSupabaseAdminConfigured) {
    const { data, error } = await supabaseAdmin
      .from('tasks')
      .insert({
        organization_id: actor.organizationId,
        user_id: actor.userId,
        lead_id: lead.lead_id,
        title: parsed.data.summary,
        description: `Sales Operations follow-up for ${lead.display_name}`,
        status: 'todo',
        priority: parsed.data.priority ?? 'medium',
        due_date: parsed.data.due_at,
      })
      .select('id, lead_id, title, due_date, status, priority, created_at')
      .single();

    if (error || !data) throw new SalesApiError(500, 'FOLLOWUP_CREATE_FAILED', 'Failed to create follow-up task.');

    await recordSalesAudit({
      organizationId: actor.organizationId,
      actorId: actor.userId,
      actorProfile: actor.actorProfile,
      action: 'sales.follow_up.create',
      resourceType: 'task',
      resourceId: data.id,
      requestId: actor.requestId,
      permissionChecked: 'routine_crm',
      outcome: 'allowed',
    });

    return {
      task_id: data.id,
      lead_id: data.lead_id ?? null,
      summary: data.title,
      due_at: data.due_date ?? null,
      status: data.status || 'todo',
      priority: data.priority || 'medium',
      created_at: data.created_at,
    } satisfies SalesFollowUpProjection;
  }

  const created: SalesFollowUpProjection & { organization_id: string } = {
    organization_id: actor.organizationId,
    task_id: crypto.randomUUID(),
    lead_id: lead.lead_id,
    summary: parsed.data.summary,
    due_at: parsed.data.due_at,
    status: 'todo',
    priority: parsed.data.priority ?? 'medium',
    created_at: new Date().toISOString(),
  };
  memoryFollowUps.set(created.task_id, created);
  const { organization_id: _org, ...out } = created;
  return out;
}

export async function patchSalesFollowUp(actor: ResolvedSalesActor, taskId: string, rawBody: unknown) {
  const parsed = PatchFollowUpV1Schema.safeParse(rawBody);
  if (!parsed.success) {
    throw new SalesApiError(422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message || 'Invalid follow-up update');
  }
  const now = new Date().toISOString();

  if (isSupabaseAdminConfigured) {
    const updates: Record<string, unknown> = { updated_at: now };
    if (parsed.data.status !== undefined) updates.status = parsed.data.status;
    if (parsed.data.summary !== undefined) updates.title = parsed.data.summary;
    if (parsed.data.due_at !== undefined) updates.due_date = parsed.data.due_at;
    if (parsed.data.priority !== undefined) updates.priority = parsed.data.priority;

    const { data, error } = await supabaseAdmin
      .from('tasks')
      .update(updates)
      .eq('id', taskId)
      .eq('organization_id', actor.organizationId)
      .select('id, lead_id, title, due_date, status, priority, created_at')
      .maybeSingle();

    if (error) throw new SalesApiError(500, 'FOLLOWUP_PATCH_FAILED', 'Failed to update follow-up task.');
    if (!data) throw new SalesApiError(404, 'TASK_NOT_FOUND', 'Follow-up task not found in this workspace.');

    await recordSalesAudit({
      organizationId: actor.organizationId,
      actorId: actor.userId,
      actorProfile: actor.actorProfile,
      action: 'sales.follow_up.patch',
      resourceType: 'task',
      resourceId: taskId,
      requestId: actor.requestId,
      permissionChecked: 'routine_crm',
      outcome: 'allowed',
      details: parsed.data,
    });

    return {
      task_id: data.id,
      lead_id: data.lead_id ?? null,
      summary: data.title,
      due_at: data.due_date ?? null,
      status: data.status || 'todo',
      priority: data.priority || 'medium',
      created_at: data.created_at,
    } satisfies SalesFollowUpProjection;
  }

  const found = memoryFollowUps.get(taskId);
  if (!found || found.organization_id !== actor.organizationId) {
    throw new SalesApiError(404, 'TASK_NOT_FOUND', 'Follow-up task not found in this workspace.');
  }
  if (parsed.data.status !== undefined) found.status = parsed.data.status;
  if (parsed.data.summary !== undefined) found.summary = parsed.data.summary;
  if (parsed.data.due_at !== undefined) found.due_at = parsed.data.due_at;
  if (parsed.data.priority !== undefined) found.priority = parsed.data.priority;

  await recordSalesAudit({
    organizationId: actor.organizationId,
    actorId: actor.userId,
    actorProfile: actor.actorProfile,
    action: 'sales.follow_up.patch',
    resourceType: 'task',
    resourceId: taskId,
    requestId: actor.requestId,
    permissionChecked: 'routine_crm',
    outcome: 'allowed',
    details: parsed.data,
  });

  const { organization_id: _org, ...out } = found;
  return out;
}

// -----------------------------------------------------------------------------
// §1 Manual Fallback Snapshot Export & Review Queue (Zero-Direct-Mutation Staging Flow)
// -----------------------------------------------------------------------------
export async function exportSalesSnapshot(actor: ResolvedSalesActor) {
  const { items: leads } = await listSalesLeads(actor, { limit: 100 });
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString();
  const snapshotId = crypto.randomUUID();
  const generatedAt = now.toISOString();

  const snapshotPayload = {
    schema: 'sales-snapshot.v1' as const,
    snapshot_id: snapshotId,
    generated_at: generatedAt,
    expires_at: expiresAt,
    workspace_id: actor.organizationId,
    environment: actor.policy.environment,
    leads,
  };
  const snapshotHash = stableHash(snapshotPayload);

  if (isSupabaseAdminConfigured) {
    const { error } = await supabaseAdmin.from('sales_snapshots').insert({
      id: snapshotId,
      organization_id: actor.organizationId,
      created_by: actor.userId,
      schema_version: 'sales-snapshot.v1',
      snapshot_hash: snapshotHash,
      lead_count: leads.length,
      expires_at: expiresAt,
    });
    if (error) throw new SalesApiError(500, 'SNAPSHOT_EXPORT_FAILED', 'Failed to persist exported snapshot metadata.');
  } else {
    memorySnapshots.set(snapshotId, {
      id: snapshotId,
      organizationId: actor.organizationId,
      createdBy: actor.userId,
      snapshotHash,
      leadCount: leads.length,
      expiresAt,
      createdAt: generatedAt,
    });
  }

  await recordSalesAudit({
    organizationId: actor.organizationId,
    actorId: actor.userId,
    actorProfile: actor.actorProfile,
    action: 'sales.snapshot.export',
    resourceType: 'sales_snapshot',
    resourceId: snapshotId,
    requestId: actor.requestId,
    permissionChecked: 'crm_read',
    outcome: 'allowed',
    details: { lead_count: leads.length },
  });

  return snapshotPayload;
}

export async function createReviewBatch(
  actor: ResolvedSalesActor,
  rawBody: unknown,
  rawByteLength: number
): Promise<SalesReviewBatchRecord> {
  if (rawByteLength > MAX_PROPOSAL_JSON_BYTES) {
    throw new SalesApiError(413, 'PAYLOAD_TOO_LARGE', 'Proposal batch JSON exceeds 1 MiB limit.');
  }

  const parsed = SalesProposalsBatchV1Schema.safeParse(rawBody);
  if (!parsed.success) {
    throw new SalesApiError(422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message || 'Invalid sales-proposals.v1 payload');
  }
  if (parsed.data.proposals.length > MAX_PROPOSAL_BATCH_ITEMS) {
    throw new SalesApiError(422, 'BATCH_TOO_LARGE', `Maximum ${MAX_PROPOSAL_BATCH_ITEMS} proposals allowed per batch.`);
  }

  // Enforce unique client_ref within batch
  const seenRefs = new Set<string>();
  for (const item of parsed.data.proposals) {
    if (seenRefs.has(item.client_ref)) {
      throw new SalesApiError(422, 'DUPLICATE_CLIENT_REF', `Duplicate client_ref "${item.client_ref}" inside batch.`);
    }
    seenRefs.add(item.client_ref);
  }

  // Verify snapshot exists, belongs to same workspace, and is not expired
  let snapshot: StoredSnapshot | null = null;
  if (isSupabaseAdminConfigured) {
    const { data } = await supabaseAdmin
      .from('sales_snapshots')
      .select('id, organization_id, created_by, snapshot_hash, lead_count, expires_at, created_at')
      .eq('id', parsed.data.snapshot_id)
      .maybeSingle();
    if (data) {
      snapshot = {
        id: data.id,
        organizationId: data.organization_id,
        createdBy: data.created_by,
        snapshotHash: data.snapshot_hash,
        leadCount: Number(data.lead_count || 0),
        expiresAt: data.expires_at,
        createdAt: data.created_at,
      };
    }
  } else {
    snapshot = memorySnapshots.get(parsed.data.snapshot_id) || null;
  }

  if (!snapshot || snapshot.organizationId !== actor.organizationId) {
    throw new SalesApiError(404, 'SNAPSHOT_NOT_FOUND', 'Snapshot does not exist in this workspace.');
  }
  if (Date.parse(snapshot.expiresAt) <= Date.now()) {
    throw new SalesApiError(409, 'SNAPSHOT_EXPIRED', 'Referenced sales snapshot has expired; export a fresh snapshot.');
  }

  // Evaluate proposals into Review Queue WITHOUT mutating live CRM records
  const batchId = crypto.randomUUID();
  const now = new Date().toISOString();
  const workspaceLeads = await listSalesLeads(actor, { limit: 100 });
  const items: SalesProposalItemRecord[] = [];

  for (const envelope of parsed.data.proposals) {
    const proposalId = crypto.randomUUID();
    const conflictReasons: string[] = [];
    let targetLeadId: string | null = null;
    let baseVersion: number | null = null;
    let diffSummary: Record<string, unknown> = {};

    if (envelope.action === 'draft_lead') {
      const corpDomain = extractCorporateDomain(envelope.input.company_domain);
      const duplicate = workspaceLeads.items.find(
        (l) =>
          (envelope.input.business_id && l.business_id === envelope.input.business_id) ||
          (corpDomain && l.company_domain === corpDomain)
      );
      if (duplicate) {
        conflictReasons.push('DUPLICATE_BUSINESS_CANDIDATE');
      }
      diffSummary = {
        operation: 'create_lead',
        display_name: envelope.input.display_name,
        company_domain: corpDomain,
        potential_duplicate_lead_id: duplicate?.lead_id ?? null,
      };
    } else if (envelope.action === 'propose_lead_patch') {
      targetLeadId = envelope.input.lead_id;
      baseVersion = envelope.input.version;
      const lead = await fetchWorkspaceLead(actor, targetLeadId);
      if (!lead) {
        conflictReasons.push('LEAD_NOT_FOUND');
      } else {
        if (lead.version !== baseVersion) conflictReasons.push('STALE_VERSION');
        if (envelope.input.patch.stage === 'converted') {
          const hasEvidence = await hasAuthoritativeConversionEvidence(actor, lead);
          if (!hasEvidence) conflictReasons.push('CONVERSION_EVIDENCE_REQUIRED');
        }
        diffSummary = {
          operation: 'patch_lead',
          lead_name: lead.display_name,
          current_version: lead.version,
          proposed_version: baseVersion,
          changes: envelope.input.patch,
        };
      }
    } else if (envelope.action === 'propose_note') {
      targetLeadId = envelope.input.lead_id;
      const lead = await fetchWorkspaceLead(actor, targetLeadId);
      if (!lead) {
        conflictReasons.push('LEAD_NOT_FOUND');
      } else {
        diffSummary = {
          operation: 'append_activity',
          lead_name: lead.display_name,
          kind: envelope.input.kind,
          contactability: lead.contactability,
        };
      }
    } else if (envelope.action === 'propose_follow_up') {
      targetLeadId = envelope.input.lead_id;
      const lead = await fetchWorkspaceLead(actor, targetLeadId);
      if (!lead) {
        conflictReasons.push('LEAD_NOT_FOUND');
      } else {
        if (lead.contactability !== 'contactable') {
          conflictReasons.push('LEAD_SUPPRESSED');
        }
        diffSummary = {
          operation: 'create_follow_up',
          lead_name: lead.display_name,
          due_at: envelope.input.due_at,
          contactability: lead.contactability,
        };
      }
    } else if (envelope.action === 'offer_preview') {
      targetLeadId = envelope.input.lead_id;
      const lead = await fetchWorkspaceLead(actor, targetLeadId);
      const preview = await previewFounding100Offer({
        actor,
        businessId: envelope.input.business_id,
        leadId: envelope.input.lead_id,
        tier: envelope.input.tier,
        interval: envelope.input.interval,
        selectedPlatform: envelope.input.selected_platform,
        monthlyDiscountBps: envelope.input.monthly_discount_bps,
        addonIds: envelope.input.addon_ids,
        couponCode: envelope.input.coupon_code,
        contactability: lead?.contactability,
      });
      if (!preview.eligible) {
        conflictReasons.push(...preview.blockers);
      }
      diffSummary = {
        operation: 'founding100_offer_preview',
        binding: false,
        eligible: preview.eligible,
        blockers: preview.blockers,
        tier: preview.tier,
        interval: preview.interval,
        discount_bps: preview.discount_bps,
        net_amount_cents: preview.net_cents,
        remaining_slots: preview.campaign_remaining,
      };
    }

    items.push({
      proposal_id: proposalId,
      batch_id: batchId,
      client_ref: envelope.client_ref,
      action: envelope.action,
      target_lead_id: targetLeadId,
      base_version: baseVersion,
      input_payload: envelope.input as Record<string, unknown>,
      diff_summary: diffSummary,
      status: conflictReasons.length > 0 ? 'conflict' : 'pending_review',
      conflict_reasons: conflictReasons,
      resulting_entity_id: null,
      reviewed_by: null,
      reviewed_at: null,
      applied_by: null,
      applied_at: null,
      created_at: now,
    });
  }

  const batch: SalesReviewBatchRecord = {
    batch_id: batchId,
    organization_id: actor.organizationId,
    snapshot_id: snapshot.id,
    created_by: actor.userId,
    source_mode: parsed.data.source_mode || 'api',
    import_digest: stableHash(parsed.data),
    status: 'pending_review',
    version: 1,
    created_at: now,
    updated_at: now,
    items,
  };

  if (isSupabaseAdminConfigured) {
    const { error: batchErr } = await supabaseAdmin.from('sales_review_batches').insert({
      id: batch.batch_id,
      organization_id: batch.organization_id,
      snapshot_id: batch.snapshot_id,
      created_by: batch.created_by,
      source_mode: batch.source_mode,
      import_digest: batch.import_digest,
      status: batch.status,
      version: batch.version,
    });
    if (batchErr) throw new SalesApiError(500, 'REVIEW_BATCH_CREATE_FAILED', 'Failed to create review batch.');

    const { error: itemsErr } = await supabaseAdmin.from('sales_proposal_items').insert(
      items.map((it) => ({
        id: it.proposal_id,
        batch_id: it.batch_id,
        organization_id: actor.organizationId,
        client_ref: it.client_ref,
        action: it.action,
        target_lead_id: it.target_lead_id,
        base_version: it.base_version,
        input_payload: it.input_payload,
        diff_summary: it.diff_summary,
        status: it.status,
        conflict_reasons: it.conflict_reasons,
      }))
    );
    if (itemsErr) throw new SalesApiError(500, 'REVIEW_ITEMS_CREATE_FAILED', 'Failed to save proposal items.');
  } else {
    memoryReviewBatches.set(batch.batch_id, batch);
  }

  await recordSalesAudit({
    organizationId: actor.organizationId,
    actorId: actor.userId,
    actorProfile: actor.actorProfile,
    action: 'sales.review_batch.created',
    resourceType: 'sales_review_batch',
    resourceId: batch.batch_id,
    objectVersion: 1,
    requestId: actor.requestId,
    permissionChecked: 'proposals',
    outcome: 'allowed',
    details: { item_count: items.length, source_mode: batch.source_mode },
  });

  return batch;
}

export async function getReviewBatch(actor: ResolvedSalesActor, batchId: string): Promise<SalesReviewBatchRecord> {
  if (isSupabaseAdminConfigured) {
    const { data: batch } = await supabaseAdmin
      .from('sales_review_batches')
      .select('*')
      .eq('id', batchId)
      .eq('organization_id', actor.organizationId)
      .maybeSingle();
    if (!batch) throw new SalesApiError(404, 'REVIEW_BATCH_NOT_FOUND', 'Review batch not found.');

    const { data: items } = await supabaseAdmin
      .from('sales_proposal_items')
      .select('*')
      .eq('batch_id', batchId)
      .order('created_at', { ascending: true });

    return {
      batch_id: batch.id,
      organization_id: batch.organization_id,
      snapshot_id: batch.snapshot_id,
      created_by: batch.created_by,
      source_mode: batch.source_mode,
      import_digest: batch.import_digest,
      status: batch.status,
      version: Number(batch.version || 1),
      created_at: batch.created_at,
      updated_at: batch.updated_at,
      items: (items || []).map((row) => ({
        proposal_id: row.id,
        batch_id: row.batch_id,
        client_ref: row.client_ref,
        action: row.action,
        target_lead_id: row.target_lead_id,
        base_version: row.base_version,
        input_payload: row.input_payload || {},
        diff_summary: row.diff_summary || {},
        status: row.status,
        conflict_reasons: Array.isArray(row.conflict_reasons) ? row.conflict_reasons : [],
        resulting_entity_id: row.resulting_entity_id ?? null,
        reviewed_by: row.reviewed_by ?? null,
        reviewed_at: row.reviewed_at ?? null,
        applied_by: row.applied_by ?? null,
        applied_at: row.applied_at ?? null,
        created_at: row.created_at,
      })),
    };
  }

  const found = memoryReviewBatches.get(batchId);
  if (!found || found.organization_id !== actor.organizationId) {
    throw new SalesApiError(404, 'REVIEW_BATCH_NOT_FOUND', 'Review batch not found.');
  }
  return found;
}

export async function listReviewBatches(actor: ResolvedSalesActor) {
  if (isSupabaseAdminConfigured) {
    const { data: batches } = await supabaseAdmin
      .from('sales_review_batches')
      .select('*')
      .eq('organization_id', actor.organizationId)
      .order('created_at', { ascending: false })
      .limit(20);
    const out: SalesReviewBatchRecord[] = [];
    for (const b of batches || []) {
      out.push(await getReviewBatch(actor, b.id));
    }
    return out;
  }

  return Array.from(memoryReviewBatches.values())
    .filter((b) => b.organization_id === actor.organizationId)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export async function applyReviewBatch(actor: ResolvedSalesActor, batchId: string, rawBody: unknown) {
  const parsed = ApplyReviewBatchSchema.safeParse(rawBody);
  if (!parsed.success) {
    throw new SalesApiError(422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message || 'Invalid apply batch payload');
  }
  const batch = await getReviewBatch(actor, batchId);
  if (batch.version !== parsed.data.expected_batch_version) {
    throw new SalesApiError(
      409,
      'STALE_BATCH_VERSION',
      `Batch version mismatch: expected ${parsed.data.expected_batch_version}, current is ${batch.version}.`
    );
  }

  const appliedIds: string[] = [];
  const conflictIds: string[] = [];
  const rejectedIds: string[] = [];
  const now = new Date().toISOString();

  // Reject explicitly declined items first
  for (const rejectId of parsed.data.reject_ids || []) {
    const item = batch.items.find((i) => i.proposal_id === rejectId);
    if (!item) continue;
    item.status = 'rejected';
    item.reviewed_by = actor.userId;
    item.reviewed_at = now;
    rejectedIds.push(rejectId);
    if (isSupabaseAdminConfigured) {
      await supabaseAdmin
        .from('sales_proposal_items')
        .update({ status: 'rejected', reviewed_by: actor.userId, reviewed_at: now })
        .eq('id', rejectId);
    }
  }

  for (const proposalId of parsed.data.proposal_ids) {
    const item = batch.items.find((i) => i.proposal_id === proposalId);
    if (!item) {
      throw new SalesApiError(404, 'PROPOSAL_ITEM_NOT_FOUND', `Proposal item ${proposalId} does not belong to batch.`);
    }
    if (item.status === 'applied') {
      appliedIds.push(proposalId);
      continue;
    }
    if (item.status === 'conflict') {
      conflictIds.push(proposalId);
      continue;
    }

    try {
      let resultingId: string | null = null;
      if (item.action === 'draft_lead') {
        const created = await createSalesLeadDirect(actor, {
          display_name: item.input_payload.display_name,
          business_id: item.input_payload.business_id,
          company_domain: item.input_payload.company_domain,
          source_ref: item.input_payload.source_ref || 'proposal_batch',
          qualification_score: item.input_payload.qualification_score,
          qualification_note: item.input_payload.qualification_note,
        });
        resultingId = created.lead_id;
      } else if (item.action === 'propose_lead_patch' && item.target_lead_id) {
        const updated = await patchSalesLeadDirect(
          actor,
          item.target_lead_id,
          {
            version: item.base_version ?? 1,
            ...(item.input_payload.patch as Record<string, unknown>),
          },
          String(item.base_version ?? 1)
        );
        resultingId = updated.lead_id;
      } else if (item.action === 'propose_note' && item.target_lead_id) {
        const act = await appendSalesActivity(actor, item.target_lead_id, {
          kind: item.input_payload.kind,
          summary: item.input_payload.summary,
          evidence_ref: item.input_payload.evidence_ref,
        });
        resultingId = act.activity_id;
      } else if (item.action === 'propose_follow_up' && item.target_lead_id) {
        const fu = await createSalesFollowUp(actor, {
          lead_id: item.target_lead_id,
          due_at: item.input_payload.due_at,
          summary: item.input_payload.summary,
        });
        resultingId = fu.task_id;
      } else if (item.action === 'offer_preview') {
        // Previews are non-binding; applying marks the preview proposal reviewed without issuing any live hold
        resultingId = null;
      }

      item.status = 'applied';
      item.resulting_entity_id = resultingId;
      item.reviewed_by = actor.userId;
      item.reviewed_at = now;
      item.applied_by = actor.userId;
      item.applied_at = now;
      appliedIds.push(proposalId);

      if (isSupabaseAdminConfigured) {
        await supabaseAdmin
          .from('sales_proposal_items')
          .update({
            status: 'applied',
            resulting_entity_id: resultingId,
            reviewed_by: actor.userId,
            reviewed_at: now,
            applied_by: actor.userId,
            applied_at: now,
          })
          .eq('id', proposalId);
      }
    } catch (err) {
      if (err instanceof SalesApiError && err.status === 409) {
        item.status = 'conflict';
        item.conflict_reasons = Array.from(new Set([...item.conflict_reasons, err.code]));
        conflictIds.push(proposalId);
        if (isSupabaseAdminConfigured) {
          await supabaseAdmin
            .from('sales_proposal_items')
            .update({ status: 'conflict', conflict_reasons: item.conflict_reasons })
            .eq('id', proposalId);
        }
      } else {
        throw err;
      }
    }
  }

  batch.version += 1;
  batch.updated_at = now;
  const remainingPending = batch.items.some((i) => i.status === 'pending_review');
  batch.status = remainingPending ? 'partially_applied' : 'applied';

  if (isSupabaseAdminConfigured) {
    await supabaseAdmin
      .from('sales_review_batches')
      .update({ version: batch.version, status: batch.status, updated_at: now })
      .eq('id', batchId);
  }

  await recordSalesAudit({
    organizationId: actor.organizationId,
    actorId: actor.userId,
    actorProfile: actor.actorProfile,
    action: 'sales.review_batch.apply',
    resourceType: 'sales_review_batch',
    resourceId: batchId,
    objectVersion: batch.version,
    requestId: actor.requestId,
    permissionChecked: 'apply_changes',
    outcome: conflictIds.length > 0 && appliedIds.length === 0 ? 'conflict' : 'allowed',
    details: { applied_count: appliedIds.length, conflict_count: conflictIds.length, rejected_count: rejectedIds.length },
  });

  return {
    batch_id: batchId,
    new_batch_version: batch.version,
    status: batch.status,
    applied_ids: appliedIds,
    conflict_ids: conflictIds,
    rejected_ids: rejectedIds,
  };
}

// -----------------------------------------------------------------------------
// Bounded Sales Summary Report (<= 90 days) & Governance Controls
// -----------------------------------------------------------------------------
export async function getSalesReportSummary(actor: ResolvedSalesActor, rawQuery: Record<string, unknown>) {
  const parsed = ReportSummaryQuerySchema.safeParse(rawQuery);
  if (!parsed.success) {
    throw new SalesApiError(422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message || 'from and to ISO UTC timestamps required');
  }
  const fromMs = Date.parse(parsed.data.from);
  const toMs = Date.parse(parsed.data.to);
  if (toMs <= fromMs) {
    throw new SalesApiError(422, 'INVALID_WINDOW', '`to` must be greater than `from`.');
  }
  const days = (toMs - fromMs) / (24 * 60 * 60 * 1000);
  if (days > MAX_REPORT_WINDOW_DAYS) {
    throw new SalesApiError(422, 'WINDOW_TOO_LARGE', `Report window cannot exceed ${MAX_REPORT_WINDOW_DAYS} days.`);
  }

  const [{ items: leads }, followUps, campaign] = await Promise.all([
    listSalesLeads(actor, { limit: 100 }),
    listSalesFollowUps(actor),
    getCampaignState(actor.policy.environment),
  ]);

  const byStage: Record<string, number> = { new: 0, contacted: 0, qualified: 0, converted: 0, lost: 0 };
  for (const lead of leads) {
    byStage[lead.stage] = (byStage[lead.stage] || 0) + 1;
  }

  return {
    window: { from: parsed.data.from, to: parsed.data.to, days: Number(days.toFixed(2)) },
    environment: actor.policy.environment,
    leads_total: leads.length,
    leads_by_stage: byStage,
    suppressed_leads: leads.filter((l) => l.contactability !== 'contactable').length,
    follow_ups_open: followUps.filter((t) => t.status !== 'completed').length,
    founding100: {
      total_slots: F100_TOTAL_SLOTS,
      committed: campaign.committedCount,
      reserved: campaign.reservedCount,
      remaining: remainingSlots(campaign),
      state: campaign.state,
    },
  };
}

export async function getSalesGovernanceSnapshot(actor: ResolvedSalesActor) {
  const policy = await loadWorkspaceSalesPolicy(actor.organizationId);
  let profiles = listInMemorySalesProfiles(actor.organizationId);
  let auditLogs = getInMemoryAuditLogs(actor.organizationId);

  if (isSupabaseAdminConfigured) {
    const [profRes, auditRes] = await Promise.all([
      supabaseAdmin
        .from('sales_agent_profiles')
        .select('*')
        .eq('organization_id', actor.organizationId)
        .order('updated_at', { ascending: false }),
      supabaseAdmin
        .from('sales_audit_logs')
        .select('*')
        .eq('organization_id', actor.organizationId)
        .order('created_at', { ascending: false })
        .limit(50),
    ]);
    if (profRes.data) {
      profiles = profRes.data.map((r) => ({
        id: r.id,
        organizationId: r.organization_id,
        userId: r.user_id,
        profileRole: r.profile_role as Exclude<SalesProfileRole, 'standard_staff'>,
        isActive: Boolean(r.is_active),
        allowCrmRead: Boolean(r.allow_crm_read),
        allowProposals: Boolean(r.allow_proposals),
        allowApplyChanges: Boolean(r.allow_apply_changes),
        allowRoutineCrm: Boolean(r.allow_routine_crm),
        allowOutboundMessaging: Boolean(r.allow_outbound_messaging),
        allowSequenceExecution: Boolean(r.allow_sequence_execution),
        allowCalendarWrites: Boolean(r.allow_calendar_writes),
        allowOfferPreview: Boolean(r.allow_offer_preview),
        allowOfferApproval: Boolean(r.allow_offer_approval),
        allowOfferIssuance: Boolean(r.allow_offer_issuance),
        allowBillingCheckout: Boolean(r.allow_billing_checkout),
        allowTeamInvites: Boolean(r.allow_team_invites),
        maxDiscountBps: Number(r.max_discount_bps || 0),
        dailyActionMode:
          r.daily_action_mode === 'unlimited' || r.daily_action_limit === null
            ? ('unlimited' as const)
            : ('limited' as const),
        dailyActionLimit:
          r.daily_action_limit === null || r.daily_action_limit === undefined
            ? null
            : Number(r.daily_action_limit),
        emergencyKillSwitch: Boolean(r.emergency_kill_switch),
      }));
    }
    if (auditRes.data) {
      auditLogs = auditRes.data.map((r) => ({
        organizationId: r.organization_id,
        actorId: r.actor_id,
        actorProfile: r.actor_profile,
        action: r.action,
        resourceType: r.resource_type,
        resourceId: r.resource_id ?? undefined,
        objectVersion: r.object_version ?? undefined,
        requestId: r.request_id,
        correlationId: r.correlation_id ?? undefined,
        permissionChecked: r.permission_checked,
        outcome: r.outcome,
        details: (r.details as Record<string, unknown>) || {},
        createdAt: r.created_at,
      }));
    }
  }

  return { policy, profiles, auditLogs };
}

export async function mutateSalesGovernance(actor: ResolvedSalesActor, rawBody: unknown) {
  if (actor.staffRole !== 'owner' && actor.staffRole !== 'admin') {
    throw new SalesApiError(403, 'ADMIN_REQUIRED', 'Only workspace owners or admins can update sales governance.');
  }
  const parsed = GovernanceMutationSchema.safeParse(rawBody);
  if (!parsed.success) {
    throw new SalesApiError(422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message || 'Invalid governance mutation');
  }

  const input = parsed.data;
  const now = new Date().toISOString();

  if (input.action === 'toggle_kill_switch') {
    const cur = await loadWorkspaceSalesPolicy(actor.organizationId);
    if (isSupabaseAdminConfigured) {
      const { error: policyErr } = await supabaseAdmin.from('sales_workspace_policies').upsert({
        organization_id: actor.organizationId,
        environment: cur.environment,
        allow_external_actions: cur.allowExternalActions,
        founding100_live: cur.founding100Live,
        checkout_live: cur.checkoutLive,
        emergency_kill_switch: input.engaged,
        autonomous_routine_crm: cur.autonomousRoutineCrm,
        max_discount_bps: cur.maxDiscountBps,
        default_daily_action_limit: cur.defaultDailyActionLimit,
        policy_metadata: { internal_sales_ops_enabled: Boolean(cur.internalSalesOpsEnabled) },
        updated_by: actor.userId,
        updated_at: now,
      });
      if (policyErr) throw new SalesApiError(500, 'POLICY_UPDATE_FAILED', 'Could not update sales kill switch.');
    } else {
      setInMemoryWorkspacePolicy({ ...cur, emergencyKillSwitch: input.engaged });
    }
    await recordSalesAudit({
      organizationId: actor.organizationId,
      actorId: actor.userId,
      actorProfile: actor.actorProfile,
      action: 'sales.governance.kill_switch',
      resourceType: 'sales_workspace_policy',
      resourceId: actor.organizationId,
      requestId: actor.requestId,
      permissionChecked: 'governance',
      outcome: 'allowed',
      details: { emergency_kill_switch: input.engaged },
    });
    return getSalesGovernanceSnapshot(actor);
  }

  if (input.action === 'update_policy') {
    const cur = await loadWorkspaceSalesPolicy(actor.organizationId);
    const next = {
      ...cur,
      autonomousRoutineCrm: input.autonomous_routine_crm ?? cur.autonomousRoutineCrm,
      maxDiscountBps: input.max_discount_bps ?? cur.maxDiscountBps,
      defaultDailyActionLimit: input.default_daily_action_limit ?? cur.defaultDailyActionLimit,
    };
    if (isSupabaseAdminConfigured) {
      const { error: policyErr } = await supabaseAdmin.from('sales_workspace_policies').upsert({
        organization_id: actor.organizationId,
        environment: cur.environment,
        allow_external_actions: cur.allowExternalActions,
        founding100_live: cur.founding100Live,
        checkout_live: cur.checkoutLive,
        emergency_kill_switch: cur.emergencyKillSwitch,
        autonomous_routine_crm: next.autonomousRoutineCrm,
        max_discount_bps: next.maxDiscountBps,
        default_daily_action_limit: next.defaultDailyActionLimit,
        policy_metadata: { internal_sales_ops_enabled: Boolean(cur.internalSalesOpsEnabled) },
        updated_by: actor.userId,
        updated_at: now,
      });
      if (policyErr) throw new SalesApiError(500, 'POLICY_UPDATE_FAILED', 'Could not update sales policy.');
    } else {
      setInMemoryWorkspacePolicy(next);
    }
    await recordSalesAudit({
      organizationId: actor.organizationId,
      actorId: actor.userId,
      actorProfile: actor.actorProfile,
      action: 'sales.governance.policy_update',
      resourceType: 'sales_workspace_policy',
      resourceId: actor.organizationId,
      requestId: actor.requestId,
      permissionChecked: 'governance',
      outcome: 'allowed',
      details: input,
    });
    return getSalesGovernanceSnapshot(actor);
  }

  if (input.action === 'upsert_agent_profile') {
    const isProposer = input.profile_role === 'sales_proposer';
    const isEditor = input.profile_role === 'sales_editor';
    const isFounder = input.profile_role === 'founder_approver';

    // Prevent self-promotion and unauthorized founder_approver grants
    if (input.user_id === actor.userId && (isFounder || isEditor || isProposer)) {
      if (actor.staffRole !== 'owner') {
        throw new SalesApiError(403, 'SELF_PROMOTION_FORBIDDEN', 'Operators cannot modify or elevate their own sales profile.');
      }
    }
    if (isFounder && actor.staffRole !== 'owner') {
      throw new SalesApiError(403, 'OWNER_REQUIRED', 'Only a workspace owner can assign founder_approver privileges.');
    }

    if (isSupabaseAdminConfigured) {
      const { data: membership, error: memberErr } = await supabaseAdmin
        .from('organization_members')
        .select('user_id')
        .eq('organization_id', actor.organizationId)
        .eq('user_id', input.user_id)
        .maybeSingle();
      if (memberErr) {
        throw new SalesApiError(500, 'MEMBERSHIP_CHECK_FAILED', 'Could not verify target workspace membership.');
      }
      if (!membership) {
        throw new SalesApiError(404, 'MEMBER_NOT_FOUND', 'Target user is not a member of this workspace.');
      }
    }
    const nextDailyMode: 'limited' | 'unlimited' =
      input.daily_action_mode === 'unlimited' || input.daily_action_limit === null ? 'unlimited' : 'limited';
    const nextDailyLimit = nextDailyMode === 'unlimited' ? null : (input.daily_action_limit ?? 100);
    const profilePayload = {
      id: crypto.randomUUID(),
      organizationId: actor.organizationId,
      userId: input.user_id,
      profileRole: input.profile_role,
      isActive: true,
      allowCrmRead: true,
      allowProposals: isProposer || isEditor || isFounder,
      allowApplyChanges: isEditor || isFounder,
      allowRoutineCrm: input.allow_routine_crm ?? (isEditor || isFounder),
      allowOutboundMessaging: false,
      allowSequenceExecution: false,
      allowCalendarWrites: false,
      allowOfferPreview: true,
      allowOfferApproval: isFounder,
      allowOfferIssuance: isFounder,
      allowBillingCheckout: false,
      allowTeamInvites: false,
      maxDiscountBps: input.max_discount_bps ?? (isFounder ? 2000 : isProposer ? 2000 : 750),
      dailyActionMode: nextDailyMode,
      dailyActionLimit: nextDailyLimit,
      emergencyKillSwitch: input.emergency_kill_switch ?? false,
    };

    if (isSupabaseAdminConfigured) {
      const { error: upsertErr } = await supabaseAdmin.from('sales_agent_profiles').upsert(
        {
          organization_id: profilePayload.organizationId,
          user_id: profilePayload.userId,
          profile_role: profilePayload.profileRole,
          is_active: profilePayload.isActive,
          allow_crm_read: profilePayload.allowCrmRead,
          allow_proposals: profilePayload.allowProposals,
          allow_apply_changes: profilePayload.allowApplyChanges,
          allow_routine_crm: profilePayload.allowRoutineCrm,
          allow_outbound_messaging: profilePayload.allowOutboundMessaging,
          allow_sequence_execution: profilePayload.allowSequenceExecution,
          allow_calendar_writes: profilePayload.allowCalendarWrites,
          allow_offer_preview: profilePayload.allowOfferPreview,
          allow_offer_approval: profilePayload.allowOfferApproval,
          allow_offer_issuance: profilePayload.allowOfferIssuance,
          allow_billing_checkout: profilePayload.allowBillingCheckout,
          allow_team_invites: profilePayload.allowTeamInvites,
          max_discount_bps: profilePayload.maxDiscountBps,
          daily_action_mode: profilePayload.dailyActionMode,
          daily_action_limit: profilePayload.dailyActionLimit,
          emergency_kill_switch: profilePayload.emergencyKillSwitch,
          created_by: actor.userId,
          updated_at: now,
        },
        { onConflict: 'organization_id,user_id' }
      );
      if (upsertErr) throw new SalesApiError(500, 'PROFILE_UPDATE_FAILED', 'Could not save sales actor profile.');
    } else {
      setInMemorySalesProfile(profilePayload);
    }

    await recordSalesAudit({
      organizationId: actor.organizationId,
      actorId: actor.userId,
      actorProfile: actor.actorProfile,
      action: 'sales.governance.profile_upsert',
      resourceType: 'sales_agent_profile',
      resourceId: input.user_id,
      requestId: actor.requestId,
      permissionChecked: 'governance',
      outcome: 'allowed',
      details: { profile_role: input.profile_role },
    });
    return getSalesGovernanceSnapshot(actor);
  }

  // reconcile_offers
  const rec = await reconcilePendingFounding100Offers(actor.organizationId, actor.policy.environment);
  await recordSalesAudit({
    organizationId: actor.organizationId,
    actorId: actor.userId,
    actorProfile: actor.actorProfile,
    action: 'sales.founding100.reconcile',
    resourceType: 'founding100_campaign',
    resourceId: actor.organizationId,
    requestId: actor.requestId,
    permissionChecked: 'governance',
    outcome: 'allowed',
    details: rec,
  });
  return { ...(await getSalesGovernanceSnapshot(actor)), reconciliation: rec };
}

export { clearSalesCapabilityInMemory as clearCapabilityProfileInMemory };
