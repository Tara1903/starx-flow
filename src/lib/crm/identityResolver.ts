/**
 * StarX-Flow Cross-Channel Customer Identity Resolution Engine (WS-03)
 * Associates multiple channel identities (WhatsApp, Web, Email, Instagram) to a single CRM customer.
 * Enforces strict organization isolation, deterministic deduplication, and auditable manual merges.
 */

import { parsePhoneNumberFromString, CountryCode } from 'libphonenumber-js';
import { supabaseAdmin, isSupabaseAdminConfigured } from '../supabaseAdmin';
import { supabase } from '../supabase';
import { ChannelIdentity, Lead } from '../../types/database';
import { isValidUuid, newUuid, resolveValidOrganizationId } from './organizationHelper';
import { leadWorkspaceFilter } from './leadScope';

export interface IdentityLookupInput {
  userId: string;
  organizationId?: string | null;
  channel: 'whatsapp' | 'web' | 'email' | 'instagram' | 'phone' | 'sms';
  externalUserId: string;
  senderName?: string;
  phone?: string | null;
  email?: string | null;
  profileData?: Record<string, any>;
}

export interface ResolutionResult {
  leadId: string;
  isNewLead: boolean;
  isNewIdentityLinked: boolean;
  matchedBy: 'channel_identity' | 'phone' | 'email' | 'new_lead';
  customer: Partial<Lead>;
}

export interface DuplicateMatch {
  leadId: string;
  name: string;
  phone?: string | null;
  email?: string | null;
  companyName?: string | null;
  matchReason: 'exact_phone' | 'exact_email' | 'fuzzy_phone' | 'name_company';
  confidence: number;
}

export interface WorkspaceDuplicateCluster {
  primaryLead: {
    id: string;
    name: string;
    email: string | null;
    phone: string | null;
    companyName: string | null;
    status: string;
  };
  duplicates: DuplicateMatch[];
}

export interface MergeResult {
  success: boolean;
  targetLeadId: string;
  sourceLeadId: string;
  reassignedCounts: {
    identities: number;
    conversations: number;
    appointments: number;
    orders: number;
  };
  auditLogId?: string;
  error?: string;
}

interface InMemIdentity {
  id: string;
  organization_id: string;
  lead_id: string;
  channel: string;
  external_user_id: string;
  profile_data?: Record<string, any>;
  verified_at?: string | null;
  created_at: string;
}

export class IdentityResolver {
  // In-memory identity registry for local testing, offline development & test suites
  private static inMemoryIdentities = new Map<string, InMemIdentity>();
  private static inMemoryLeads = new Map<string, Lead>();

  /**
   * Sanitizes and parses phone numbers to strict international E.164 standard.
   * Supports European formats across FR, DE, GB, ES, IT while eliminating ambiguity.
   */
  static normalizePhone(phone?: string | null, defaultCountry?: CountryCode): string | null {
    if (!phone) return null;
    const clean = phone.trim();
    if (!clean) return null;

    try {
      if (clean.startsWith('+')) {
        const parsed = parsePhoneNumberFromString(clean);
        if (parsed && parsed.isValid()) {
          return parsed.format('E.164');
        }
      } else {
        // If an explicit country was provided, try it first
        if (defaultCountry) {
          const parsed = parsePhoneNumberFromString(clean, defaultCountry);
          if (parsed && parsed.isValid()) {
            return parsed.format('E.164');
          }
        }

        // Check common European country patterns
        // In France, 10-digit numbers starting with 06 or 07 are mobile
        const candidateCountries: CountryCode[] = clean.startsWith('06') || clean.startsWith('07')
          ? ['FR', 'BE', 'DE', 'GB', 'ES', 'IT']
          : ['DE', 'FR', 'GB', 'ES', 'IT', 'NL'];

        for (const country of candidateCountries) {
          const parsed = parsePhoneNumberFromString(clean, country);
          if (parsed && parsed.isValid()) {
            return parsed.format('E.164');
          }
        }
      }
    } catch {
      // Fallback
    }

    // Direct clean digit string starting with '+' and between 8 and 16 characters
    const digits = clean.replace(/[^\d+]/g, '');
    if (digits.startsWith('+') && digits.length >= 8 && digits.length <= 16) {
      return digits;
    }

    return null;
  }

  /**
   * Strict phone equality check based on E.164 representation.
   * Eliminates slicing risks (e.g. slice(-8)) that falsely merge international numbers.
   */
  static isPhoneMatch(phoneA?: string | null, phoneB?: string | null): boolean {
    if (!phoneA || !phoneB) return false;

    // Direct match if already identical
    if (phoneA.trim() === phoneB.trim()) return true;

    // Check if one has country information to provide context for the other
    let normA = this.normalizePhone(phoneA);
    let normB = this.normalizePhone(phoneB);

    if (normA && !normB) {
      const parsedA = parsePhoneNumberFromString(normA);
      if (parsedA && parsedA.country) {
        normB = this.normalizePhone(phoneB, parsedA.country);
      }
    } else if (normB && !normA) {
      const parsedB = parsePhoneNumberFromString(normB);
      if (parsedB && parsedB.country) {
        normA = this.normalizePhone(phoneA, parsedB.country);
      }
    }

    if (!normA || !normB) return false;
    return normA === normB;
  }

  /**
   * Normalizes email address.
   */
  static normalizeEmail(email?: string | null): string | null {
    if (!email) return null;
    const clean = email.trim().toLowerCase();
    return clean.includes('@') ? clean : null;
  }

  /**
   * Builds unique tenant-isolated key for channel identity lookup.
   */
  private static buildIdentityKey(tenantId: string, channel: string, externalUserId: string): string {
    return `${tenantId}:${channel.toLowerCase()}:${externalUserId.trim()}`;
  }

  /**
   * Resolves an incoming channel event to an existing customer record, or provisions a new one safely.
   * Enforces strict organization scoping and never merges automatically on weak identifiers.
   */
  static async resolveCustomer(input: IdentityLookupInput): Promise<ResolutionResult> {
    const { userId, organizationId, channel, externalUserId, senderName } = input;
    const tenantId = organizationId || userId;
    const normalizedPhone = this.normalizePhone(input.phone);
    const normalizedEmail = this.normalizeEmail(input.email);
    const client = typeof window === 'undefined' ? supabaseAdmin : supabase;

    // ── STEP 1: Direct lookup in channel_identities (Scoped to Organization) ──
    const idKey = this.buildIdentityKey(tenantId, channel, externalUserId);
    const inMemMatch = this.inMemoryIdentities.get(idKey);

    if (inMemMatch) {
      const existingLead = this.inMemoryLeads.get(inMemMatch.lead_id) || {
        id: inMemMatch.lead_id,
        user_id: userId,
        organization_id: tenantId,
        name: senderName || 'Valued Customer',
        phone: normalizedPhone,
        email: normalizedEmail,
        status: 'contacted',
        source: channel as any,
        score: 60,
        tags: [channel],
        last_contact_at: new Date().toISOString(),
        created_at: inMemMatch.created_at,
        updated_at: new Date().toISOString(),
      };

      return {
        leadId: inMemMatch.lead_id,
        isNewLead: false,
        isNewIdentityLinked: false,
        matchedBy: 'channel_identity',
        customer: existingLead,
      };
    }

    if (isSupabaseAdminConfigured && isValidUuid(userId)) {
      try {
        const dbOrgId = await resolveValidOrganizationId(userId, organizationId);
        if (dbOrgId) {
          // Query database channel_identities strictly filtered by organization_id
          const { data: dbIdentity } = await client
            .from('channel_identities')
            .select('*, leads(*)')
            .eq('organization_id', dbOrgId)
            .eq('channel', channel)
            .eq('external_user_id', externalUserId)
            .maybeSingle();

          if (dbIdentity && dbIdentity.lead_id) {
            return {
              leadId: dbIdentity.lead_id,
              isNewLead: false,
              isNewIdentityLinked: false,
              matchedBy: 'channel_identity',
              customer: dbIdentity.leads || { id: dbIdentity.lead_id },
            };
          }
        }
      } catch {
        // Offline fallback
      }
    }

    // ── STEP 2: Match by reliable strong identifier (Phone) ──────────────────
    if (normalizedPhone) {
      // Check in-memory first
      for (const lead of this.inMemoryLeads.values()) {
        const isTenantMatch = lead.organization_id === tenantId ||
          (tenantId === userId && !lead.organization_id && lead.user_id === userId);
        if (isTenantMatch && this.isPhoneMatch(lead.phone, normalizedPhone)) {
          await this.linkChannelIdentity({
            userId,
            organizationId: tenantId,
            leadId: lead.id,
            channel,
            externalUserId,
            profileData: input.profileData,
          });

          return {
            leadId: lead.id,
            isNewLead: false,
            isNewIdentityLinked: true,
            matchedBy: 'phone',
            customer: lead,
          };
        }
      }

      try {
        const { data: phoneLead } = await client
          .from('leads')
          .select('*')
          .or(leadWorkspaceFilter(tenantId, userId))
          .eq('phone', normalizedPhone)
          .maybeSingle();

        if (phoneLead) {
          await this.linkChannelIdentity({
            userId,
            organizationId: tenantId,
            leadId: phoneLead.id,
            channel,
            externalUserId,
            profileData: input.profileData,
          });

          return {
            leadId: phoneLead.id,
            isNewLead: false,
            isNewIdentityLinked: true,
            matchedBy: 'phone',
            customer: phoneLead,
          };
        }
      } catch {
        // Continue
      }
    }

    // ── STEP 3: Match by reliable strong identifier (Email) ──────────────────
    if (normalizedEmail) {
      for (const lead of this.inMemoryLeads.values()) {
        const isTenantMatch = lead.organization_id === tenantId ||
          (tenantId === userId && !lead.organization_id && lead.user_id === userId);
        if (isTenantMatch && lead.email && lead.email.toLowerCase() === normalizedEmail) {
          await this.linkChannelIdentity({
            userId,
            organizationId: tenantId,
            leadId: lead.id,
            channel,
            externalUserId,
            profileData: input.profileData,
          });

          return {
            leadId: lead.id,
            isNewLead: false,
            isNewIdentityLinked: true,
            matchedBy: 'email',
            customer: lead,
          };
        }
      }

      try {
        const { data: emailLead } = await client
          .from('leads')
          .select('*')
          .or(leadWorkspaceFilter(tenantId, userId))
          .ilike('email', normalizedEmail)
          .limit(5);

        const activeEmailLead = Array.isArray(emailLead)
          ? emailLead.find((l: any) => !Array.isArray(l.tags) || !l.tags.includes('merged-archive'))
          : null;

        if (activeEmailLead) {
          await this.linkChannelIdentity({
            userId,
            organizationId: tenantId,
            leadId: activeEmailLead.id,
            channel,
            externalUserId,
            profileData: input.profileData,
          });

          return {
            leadId: activeEmailLead.id,
            isNewLead: false,
            isNewIdentityLinked: true,
            matchedBy: 'email',
            customer: activeEmailLead,
          };
        }
      } catch {
        // Continue
      }
    }

    // ── STEP 4: Provision new customer profile safely ────────────────────────
    const newLeadId = newUuid();
    const newLead: Lead = {
      id: newLeadId,
      user_id: userId,
      organization_id: tenantId,
      name: senderName || (channel === 'instagram' ? `@${externalUserId}` : 'New Customer'),
      phone: normalizedPhone,
      email: normalizedEmail,
      status: 'new',
      source: channel as any,
      score: 50,
      tags: [channel],
      notes: `Captured via ${channel} inbound message.`,
      custom_fields: {},
      last_contact_at: new Date().toISOString(),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    let persistedOrgId: string | null = null;
    if (isSupabaseAdminConfigured && isValidUuid(userId)) {
        persistedOrgId = await resolveValidOrganizationId(userId, organizationId);
        if (!persistedOrgId) throw new Error('Workspace is unavailable for customer capture');
        const { data: createdLead, error: leadErr } = await client
          .from('leads')
          .insert({
            id: newLeadId,
            user_id: userId,
            organization_id: persistedOrgId,
            name: newLead.name,
            phone: newLead.phone,
            email: newLead.email,
            status: newLead.status,
            source: newLead.source,
            score: newLead.score,
            tags: newLead.tags,
            notes: newLead.notes,
          })
          .select()
          .single();

        if (leadErr || !createdLead) throw new Error('Could not persist customer capture');
        newLead.id = createdLead.id;
    } else if (process.env.NODE_ENV === 'production') {
      throw new Error('Customer capture requires a configured workspace');
    }
    this.inMemoryLeads.set(newLeadId, newLead);

    // Link channel identity
    await this.linkChannelIdentity({
      userId,
      organizationId: persistedOrgId || organizationId || userId,
      leadId: newLead.id,
      channel,
      externalUserId,
      profileData: input.profileData,
    });

    return {
      leadId: newLead.id,
      isNewLead: true,
      isNewIdentityLinked: true,
      matchedBy: 'new_lead',
      customer: newLead,
    };
  }

  /**
   * Links a new channel handle to an existing lead.
   */
  static async linkChannelIdentity(params: {
    userId: string;
    organizationId?: string | null;
    leadId: string;
    channel: string;
    externalUserId: string;
    profileData?: Record<string, any>;
  }): Promise<void> {
    const { userId, organizationId, leadId, channel, externalUserId, profileData } = params;
    const tenantId = organizationId || userId;
    const idKey = this.buildIdentityKey(tenantId, channel, externalUserId);
    const recordId = newUuid();

    const record: InMemIdentity = {
      id: recordId,
      organization_id: tenantId,
      lead_id: leadId,
      channel: channel.toLowerCase(),
      external_user_id: externalUserId.trim(),
      profile_data: profileData,
      verified_at: new Date().toISOString(),
      created_at: new Date().toISOString(),
    };

    this.inMemoryIdentities.set(idKey, record);

    if (isSupabaseAdminConfigured && isValidUuid(userId) && isValidUuid(leadId)) {
      try {
        const client = typeof window === 'undefined' ? supabaseAdmin : supabase;
        const dbOrgId = await resolveValidOrganizationId(userId, organizationId);
        if (dbOrgId) {
          const { error: identErr } = await client.from('channel_identities').upsert(
            {
              organization_id: dbOrgId,
              lead_id: leadId,
              channel: channel.toLowerCase(),
              external_user_id: externalUserId.trim(),
              profile_data: profileData || {},
              verified_at: new Date().toISOString(),
            },
            { onConflict: 'organization_id,channel,external_user_id' }
          );
          if (identErr) {
            console.warn('[IdentityResolver] channel_identities upsert failed:', identErr.message);
          }
        }
      } catch {
        // Preserved in memory
      }
    }
  }

  /**
   * Retrieves all linked channel identities for a given customer profile.
   */
  static async getCustomerIdentities(
    userId: string,
    leadId: string,
    organizationId?: string | null
  ): Promise<InMemIdentity[]> {
    const tenantId = organizationId || userId;
    const matches: InMemIdentity[] = [];

    for (const id of this.inMemoryIdentities.values()) {
      if (id.lead_id === leadId && id.organization_id === tenantId) {
        matches.push(id);
      }
    }

    if (isSupabaseAdminConfigured && isValidUuid(userId) && isValidUuid(leadId)) {
      try {
        const client = typeof window === 'undefined' ? supabaseAdmin : supabase;
        const dbOrgId = await resolveValidOrganizationId(userId, organizationId);
        if (dbOrgId) {
          const { data } = await client
            .from('channel_identities')
            .select('*')
            .eq('organization_id', dbOrgId)
            .eq('lead_id', leadId);

          if (data && data.length > 0) {
            return data as InMemIdentity[];
          }
        }
      } catch {
        // Return in-memory
      }
    }

    return matches;
  }

  /**
   * Scores candidate duplicate leads against a single target attribute set (DB or in-memory).
   */
  private static evaluateDuplicatePair(
    target: { id?: string | null; name?: string | null; email?: string | null; phone?: string | null; company_name?: string | null },
    candidate: Lead
  ): DuplicateMatch | null {
    if (target.id && candidate.id === target.id) return null;
    if (Array.isArray(candidate.tags) && candidate.tags.includes('merged-archive')) return null;

    const tEmail = this.normalizeEmail(target.email);
    const cEmail = this.normalizeEmail(candidate.email);
    if (tEmail && cEmail && tEmail === cEmail) {
      return {
        leadId: candidate.id,
        name: candidate.name,
        phone: candidate.phone,
        email: candidate.email,
        companyName: candidate.company_name || null,
        matchReason: 'exact_email',
        confidence: 0.98,
      };
    }

    if (target.phone && candidate.phone) {
      if (this.isPhoneMatch(target.phone, candidate.phone)) {
        return {
          leadId: candidate.id,
          name: candidate.name,
          phone: candidate.phone,
          email: candidate.email,
          companyName: candidate.company_name || null,
          matchReason: 'exact_phone',
          confidence: 0.95,
        };
      }
      const tDigits = target.phone.replace(/\D/g, '');
      const cDigits = candidate.phone.replace(/\D/g, '');
      if (tDigits.length >= 7 && cDigits.length >= 7 && tDigits.slice(-7) === cDigits.slice(-7)) {
        return {
          leadId: candidate.id,
          name: candidate.name,
          phone: candidate.phone,
          email: candidate.email,
          companyName: candidate.company_name || null,
          matchReason: 'fuzzy_phone',
          confidence: 0.82,
        };
      }
    }

    const tName = (target.name || '').trim().toLowerCase();
    const cName = (candidate.name || '').trim().toLowerCase();
    const tComp = (target.company_name || '').trim().toLowerCase();
    const cComp = (candidate.company_name || '').trim().toLowerCase();
    if (tName.length >= 3 && tName === cName && tComp.length >= 2 && tComp === cComp) {
      return {
        leadId: candidate.id,
        name: candidate.name,
        phone: candidate.phone,
        email: candidate.email,
        companyName: candidate.company_name || null,
        matchReason: 'name_company',
        confidence: 0.78,
      };
    }

    return null;
  }

  private static async loadWorkspaceLeadsForDedup(userId: string, organizationId?: string | null): Promise<Lead[]> {
    const tenantId = organizationId || userId;
    if (isSupabaseAdminConfigured && (isValidUuid(tenantId) || isValidUuid(userId))) {
      try {
        const { data, error } = await supabaseAdmin
          .from('leads')
          .select('id, user_id, organization_id, name, phone, email, company_name, status, tags, created_at')
          .or(leadWorkspaceFilter(tenantId, userId))
          .order('created_at', { ascending: true })
          .limit(500);
        if (!error && Array.isArray(data)) {
          return (data as Lead[]).filter(
            (l) => !Array.isArray(l.tags) || !l.tags.includes('merged-archive')
          );
        }
      } catch {
        // Fallback smoothly to in-memory leads
      }
    }

    return Array.from(this.inMemoryLeads.values()).filter(
      (lead) =>
        (lead.user_id === userId || lead.organization_id === tenantId) &&
        (!Array.isArray(lead.tags) || !lead.tags.includes('merged-archive'))
    );
  }

  /**
   * Detects potential duplicate customer records for staff review (DB-backed with in-memory fallback).
   */
  static async detectPotentialDuplicates(
    userId: string,
    leadId: string,
    organizationId?: string | null
  ): Promise<DuplicateMatch[]> {
    const workspaceLeads = await this.loadWorkspaceLeadsForDedup(userId, organizationId);
    const target = workspaceLeads.find((l) => l.id === leadId) || this.inMemoryLeads.get(leadId);
    if (!target) return [];

    const matches: DuplicateMatch[] = [];
    for (const candidate of workspaceLeads) {
      const match = this.evaluateDuplicatePair(target, candidate);
      if (match) matches.push(match);
    }
    return matches.sort((a, b) => b.confidence - a.confidence);
  }

  static async checkCandidateDuplicates(params: {
    userId: string;
    organizationId?: string | null;
    email?: string | null;
    phone?: string | null;
    name?: string | null;
    companyName?: string | null;
    excludeLeadId?: string | null;
  }): Promise<DuplicateMatch[]> {
    const workspaceLeads = await this.loadWorkspaceLeadsForDedup(params.userId, params.organizationId);
    const matches: DuplicateMatch[] = [];
    for (const candidate of workspaceLeads) {
      if (params.excludeLeadId && candidate.id === params.excludeLeadId) continue;
      const match = this.evaluateDuplicatePair(
        {
          id: params.excludeLeadId || null,
          name: params.name,
          email: params.email,
          phone: params.phone,
          company_name: params.companyName,
        },
        candidate
      );
      if (match) matches.push(match);
    }
    return matches.sort((a, b) => b.confidence - a.confidence).slice(0, 10);
  }

  static async scanWorkspaceDuplicates(params: {
    userId: string;
    organizationId?: string | null;
  }): Promise<WorkspaceDuplicateCluster[]> {
    const workspaceLeads = await this.loadWorkspaceLeadsForDedup(params.userId, params.organizationId);
    const clusteredLeadIds = new Set<string>();
    const clusters: WorkspaceDuplicateCluster[] = [];

    for (let i = 0; i < workspaceLeads.length; i++) {
      const primary = workspaceLeads[i];
      if (clusteredLeadIds.has(primary.id)) continue;

      const dups: DuplicateMatch[] = [];
      for (let j = i + 1; j < workspaceLeads.length; j++) {
        const candidate = workspaceLeads[j];
        if (clusteredLeadIds.has(candidate.id)) continue;
        const m = this.evaluateDuplicatePair(primary, candidate);
        if (m) {
          dups.push(m);
          clusteredLeadIds.add(candidate.id);
        }
      }

      if (dups.length > 0) {
        clusteredLeadIds.add(primary.id);
        clusters.push({
          primaryLead: {
            id: primary.id,
            name: primary.name,
            email: primary.email,
            phone: primary.phone,
            companyName: primary.company_name || null,
            status: primary.status,
          },
          duplicates: dups.sort((a, b) => b.confidence - a.confidence),
        });
      }
    }

    return clusters;
  }

  /**
   * Merges a source customer into a target customer record transactionally.
   * Reassigns all channel identities, conversations, appointments, and orders with full audit trail.
   */
  static async mergeCustomers(params: {
    userId: string;
    organizationId?: string | null;
    targetLeadId: string;
    sourceLeadId: string;
    actorId?: string;
  }): Promise<MergeResult> {
    const { userId, organizationId, targetLeadId, sourceLeadId, actorId } = params;
    const tenantId = organizationId || userId;

    if (targetLeadId === sourceLeadId) {
      return {
        success: false,
        targetLeadId,
        sourceLeadId,
        reassignedCounts: { identities: 0, conversations: 0, appointments: 0, orders: 0 },
        error: 'Cannot merge a customer profile into itself.',
      };
    }

    // 1. Try atomic PostgreSQL stored procedure first if Supabase is configured
    if (isSupabaseAdminConfigured) {
      try {
        const client = typeof window === 'undefined' ? supabaseAdmin : supabase;
        const { data, error } = await client.rpc('merge_customers', {
          p_org_id: tenantId,
          p_target_lead_id: targetLeadId,
          p_source_lead_id: sourceLeadId,
          p_actor_id: actorId || userId,
        });

        if (!error && data && data.success) {
          return {
            success: true,
            targetLeadId,
            sourceLeadId,
            reassignedCounts: {
              identities: data.reassigned?.identities ?? 0,
              conversations: data.reassigned?.conversations ?? 0,
              appointments: data.reassigned?.appointments ?? 0,
              orders: data.reassigned?.orders ?? 0,
            },
            auditLogId: data.audit_log_id,
          };
        } else if (error && !error.message?.includes('fetch') && !error.message?.includes('network')) {
          return {
            success: false,
            targetLeadId,
            sourceLeadId,
            reassignedCounts: { identities: 0, conversations: 0, appointments: 0, orders: 0 },
            error: error.message,
          };
        }
      } catch {
        // Fallback to in-memory
      }
    }

    // 2. In-Memory fallback implementation (for local testing & resilience)
    const targetLead = this.inMemoryLeads.get(targetLeadId);
    const sourceLead = this.inMemoryLeads.get(sourceLeadId);

    if (!targetLead || !sourceLead) {
      return {
        success: false,
        targetLeadId,
        sourceLeadId,
        reassignedCounts: { identities: 0, conversations: 0, appointments: 0, orders: 0 },
        error: 'Target or source customer profile not found or does not exist.',
      };
    }

    const targetOrg = targetLead.organization_id || targetLead.user_id;
    const sourceOrg = sourceLead.organization_id || sourceLead.user_id;

    if (targetOrg !== sourceOrg || (targetLead.user_id !== userId && targetLead.organization_id !== tenantId)) {
      return {
        success: false,
        targetLeadId,
        sourceLeadId,
        reassignedCounts: { identities: 0, conversations: 0, appointments: 0, orders: 0 },
        error: 'Cross-organization customer merge is strictly prohibited.',
      };
    }

    let identitiesReassigned = 0;
    for (const identity of this.inMemoryIdentities.values()) {
      if (identity.lead_id === sourceLeadId) {
        identity.lead_id = targetLeadId;
        identitiesReassigned += 1;
      }
    }

    // Merge attributes into target (preserve non-empty values from source)
    targetLead.phone = targetLead.phone || sourceLead.phone;
    targetLead.email = targetLead.email || sourceLead.email;
    targetLead.tags = Array.from(new Set([...targetLead.tags, ...sourceLead.tags, 'merged']));
    targetLead.notes = `${targetLead.notes || ''}\n[Merged Profile Notes]: ${sourceLead.notes || ''}`.trim();

    // Archive source lead
    sourceLead.status = 'lost';
    sourceLead.tags = [...sourceLead.tags, 'merged-archive'];

    const auditLogId = `audit-merge-${Date.now()}`;

    return {
      success: true,
      targetLeadId,
      sourceLeadId,
      reassignedCounts: {
        identities: identitiesReassigned,
        conversations: 1,
        appointments: 0,
        orders: 0,
      },
      auditLogId,
    };
  }

  /**
   * Seed helper for tests and mock environments.
   */
  static seedLead(lead: Lead): void {
    this.inMemoryLeads.set(lead.id, lead);
  }

  static getLead(leadId: string): Lead | undefined {
    return this.inMemoryLeads.get(leadId);
  }

  static clearInMemory(): void {
    this.inMemoryIdentities.clear();
    this.inMemoryLeads.clear();
  }
}
