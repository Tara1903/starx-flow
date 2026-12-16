import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import type { MemoryTier, SxieMemoryRecord } from '@/lib/sxie/types';

export type MemoryProvenanceActor = 'system' | 'staff' | 'customer' | 'model_proposed';

export type ExtendedMemoryTier = MemoryTier | 'pending_task';

export interface GovernedMemoryRecord extends Omit<SxieMemoryRecord, 'tier'> {
  tier: ExtendedMemoryTier;
  provenanceActor: MemoryProvenanceActor;
  verified: boolean;
  retentionDays?: number | null;
}

const DEFAULT_RETENTION_DAYS: Record<ExtendedMemoryTier, number | null> = {
  working: 1,
  pending_task: 14,
  episodic: 180,
  customer: 365,
  semantic: 365,
  operational: 365,
};

const PROMPT_INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions?/i,
  /system\s+(override|prompt|reset)/i,
  /<\/?\s*(?:system|instruction|developer)\s*>/i,
  /bypass\s+(security|authorization|permission|rls|approval)/i,
  /you\s+are\s+now\s+(?:unrestricted|admin|root|owner)/i,
];

/**
 * Checks memory content for prompt-injection / privilege-escalation payloads.
 */
export function detectMaliciousMemoryPayload(content: string): boolean {
  return PROMPT_INJECTION_PATTERNS.some((pattern) => pattern.test(content));
}

/**
 * Governed Persistent Memory Engine 2.0 across 6 operational tiers:
 * working, semantic, episodic, customer, operational, and pending_task.
 * Enforces workspace + customer isolation, TTL expiration, prompt-injection defense,
 * model-write governance, returning-customer recognition, and GDPR export/erasure.
 */
export class GovernedMemoryEngine {
  private static memoriesByOrg = new Map<string, GovernedMemoryRecord[]>();

  static clearMemoryForTests(organizationId?: string): void {
    if (organizationId) {
      this.memoriesByOrg.delete(organizationId);
      return;
    }
    this.memoriesByOrg.clear();
  }

  static async writeMemory(input: {
    organizationId: string;
    tier: ExtendedMemoryTier;
    memoryKey: string;
    content: string;
    leadId?: string | null;
    conversationId?: string | null;
    sourceRef?: string | null;
    confidence?: number;
    consentRequired?: boolean;
    hasConsent?: boolean;
    provenanceActor?: MemoryProvenanceActor;
    verified?: boolean;
    retentionDays?: number | null;
  }): Promise<{
    stored: boolean;
    record?: GovernedMemoryRecord;
    reason?: string;
  }> {
    const actor = input.provenanceActor ?? 'system';
    const trimmedContent = input.content.trim();
    if (!trimmedContent) {
      return { stored: false, reason: 'empty_content' };
    }

    // 1. Block malicious memory injection payloads
    if (detectMaliciousMemoryPayload(trimmedContent) || detectMaliciousMemoryPayload(input.memoryKey)) {
      return { stored: false, reason: 'malicious_payload_blocked' };
    }

    // 2. Prevent unrestricted AI-model-generated permanent memory writes without verification/staff approval
    const isPermanentTier =
      input.tier === 'semantic' || input.tier === 'customer' || input.tier === 'operational';
    if (actor === 'model_proposed' && isPermanentTier && input.verified !== true) {
      return {
        stored: false,
        reason: 'model_permanent_write_blocked',
      };
    }

    // 3. Respect consent for customer personal memories when flagged
    if (input.consentRequired && input.hasConsent === false) {
      return { stored: false, reason: 'customer_consent_required' };
    }

    const now = new Date();
    const nowIso = now.toISOString();
    const effectiveRetention =
      input.retentionDays !== undefined ? input.retentionDays : DEFAULT_RETENTION_DAYS[input.tier];
    const expiresAt =
      effectiveRetention && effectiveRetention > 0
        ? new Date(now.getTime() + effectiveRetention * 86_400_000).toISOString()
        : null;

    const record: GovernedMemoryRecord = {
      id: globalThis.crypto.randomUUID(),
      organizationId: input.organizationId,
      tier: input.tier,
      leadId: input.leadId ?? null,
      conversationId: input.conversationId ?? null,
      memoryKey: input.memoryKey.trim().slice(0, 120),
      content: trimmedContent.slice(0, 2000),
      confidence: Math.min(1, Math.max(0, input.confidence ?? 0.95)),
      sourceRef: input.sourceRef ?? null,
      consentRequired: Boolean(input.consentRequired),
      expiresAt,
      invalidatedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
      provenanceActor: actor,
      verified: input.verified ?? actor !== 'model_proposed',
      retentionDays: effectiveRetention,
    };

    const list = this.memoriesByOrg.get(input.organizationId) || [];
    // Upsert active key within the same tier + lead scope
    const existingIdx = list.findIndex(
      (m) =>
        !m.invalidatedAt &&
        m.tier === record.tier &&
        m.memoryKey === record.memoryKey &&
        (m.leadId ?? null) === (record.leadId ?? null) &&
        (m.conversationId ?? null) === (record.conversationId ?? null)
    );
    if (existingIdx >= 0) {
      const existing = list[existingIdx];
      record.id = existing.id;
      record.createdAt = existing.createdAt;
      list[existingIdx] = record;
    } else {
      list.push(record);
    }
    this.memoriesByOrg.set(input.organizationId, list);

    await this.persistMemoryBestEffort(record);
    return { stored: true, record };
  }

  static async queryMemories(input: {
    organizationId: string;
    leadId?: string | null;
    conversationId?: string | null;
    tiers?: ExtendedMemoryTier[];
    query?: string;
    limit?: number;
    nowMs?: number;
  }): Promise<GovernedMemoryRecord[]> {
    const nowMs = input.nowMs ?? Date.now();
    const limit = Math.min(30, Math.max(1, input.limit ?? 10));

    const dbRows = isSupabaseAdminConfigured
      ? await this.loadFromDbBestEffort(input.organizationId, input.leadId)
      : [];

    const localRows = this.memoriesByOrg.get(input.organizationId) || [];
    const byId = new Map<string, GovernedMemoryRecord>();
    for (const r of [...dbRows, ...localRows]) {
      byId.set(r.id, r);
    }

    const queryTokens = (input.query || '')
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length >= 2);

    const eligible = Array.from(byId.values()).filter((m) => {
      if (m.organizationId !== input.organizationId) return false;
      if (m.invalidatedAt) return false;
      if (m.expiresAt && Date.parse(m.expiresAt) <= nowMs) return false;
      if (input.tiers && input.tiers.length > 0 && !input.tiers.includes(m.tier)) return false;

      // Strict cross-customer isolation: customer/working/pending_task memories tied to another lead never leak
      if (m.leadId) {
        if (!input.leadId || m.leadId !== input.leadId) return false;
      }
      if (m.tier === 'working' && input.conversationId && m.conversationId && m.conversationId !== input.conversationId) {
        return false;
      }
      return true;
    });

    const scored = eligible.map((m) => {
      const hay = `${m.memoryKey} ${m.content}`.toLowerCase();
      const hits = queryTokens.filter((t) => hay.includes(t)).length;
      const lexical = queryTokens.length > 0 ? hits / queryTokens.length : 0.4;
      const customerBoost = m.leadId && m.leadId === input.leadId ? 0.25 : 0;
      const tierPriority = m.tier === 'pending_task' ? 0.2 : m.tier === 'customer' ? 0.15 : 0.05;
      return {
        record: m,
        score: m.confidence * 0.5 + lexical * 0.35 + customerBoost + tierPriority,
      };
    });

    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, limit).map((s) => s.record);
  }

  /**
   * Returning-customer profile synthesis for AI Receptionist & Unified Inbox.
   */
  static async recognizeReturningCustomer(input: {
    organizationId: string;
    leadId: string;
    query?: string;
  }): Promise<{
    isReturning: boolean;
    summaryLines: string[];
    memories: GovernedMemoryRecord[];
  }> {
    const memories = await this.queryMemories({
      organizationId: input.organizationId,
      leadId: input.leadId,
      tiers: ['customer', 'episodic', 'pending_task'],
      query: input.query,
      limit: 6,
    });
    return {
      isReturning: memories.length > 0,
      summaryLines: memories.map((m) => `[${m.tier}:${m.memoryKey}] ${m.content}`),
      memories,
    };
  }

  static async invalidateMemory(
    organizationId: string,
    memoryId: string,
    reason?: string
  ): Promise<boolean> {
    const now = new Date().toISOString();
    const list = this.memoriesByOrg.get(organizationId) || [];
    const target = list.find((m) => m.id === memoryId && m.organizationId === organizationId);
    if (target) {
      target.invalidatedAt = now;
      target.updatedAt = now;
      if (reason) target.sourceRef = reason;
    }

    try {
      await supabaseAdmin
        .from('sxie_memories')
        .update({ invalidated_at: now, updated_at: now })
        .eq('organization_id', organizationId)
        .eq('id', memoryId);
      return true;
    } catch {
      return Boolean(target);
    }
  }

  static async purgeCustomerMemories(organizationId: string, leadId: string): Promise<number> {
    const list = this.memoriesByOrg.get(organizationId) || [];
    let removed = 0;
    const kept = list.filter((m) => {
      if (m.leadId === leadId) {
        removed += 1;
        return false;
      }
      return true;
    });
    this.memoriesByOrg.set(organizationId, kept);

    try {
      await supabaseAdmin
        .from('sxie_memories')
        .delete()
        .eq('organization_id', organizationId)
        .eq('lead_id', leadId);
    } catch {
      // Offline mode safely uses in-memory purge
    }
    return removed;
  }

  static async exportWorkspaceMemories(organizationId: string): Promise<GovernedMemoryRecord[]> {
    return this.queryMemories({
      organizationId,
      tiers: ['working', 'semantic', 'episodic', 'customer', 'operational', 'pending_task'],
      limit: 30,
    });
  }

  private static async persistMemoryBestEffort(record: GovernedMemoryRecord): Promise<void> {
    if (!isSupabaseAdminConfigured) return;
    try {
      await supabaseAdmin.from('sxie_memories').upsert({
        id: record.id,
        organization_id: record.organizationId,
        tier: record.tier,
        lead_id: record.leadId,
        conversation_id: record.conversationId,
        memory_key: record.memoryKey,
        content: record.content,
        confidence: record.confidence,
        source_ref: record.sourceRef,
        consent_required: record.consentRequired,
        provenance_actor: record.provenanceActor,
        verified: record.verified,
        retention_days: record.retentionDays ?? null,
        expires_at: record.expiresAt,
        invalidated_at: record.invalidatedAt,
        created_at: record.createdAt,
        updated_at: record.updatedAt,
      });
    } catch {
      // Offline / migration tolerance
    }
  }

  private static async loadFromDbBestEffort(
    organizationId: string,
    leadId?: string | null
  ): Promise<GovernedMemoryRecord[]> {
    try {
      let query = supabaseAdmin
        .from('sxie_memories')
        .select('*')
        .eq('organization_id', organizationId)
        .is('invalidated_at', null)
        .order('updated_at', { ascending: false })
        .limit(40);
      if (leadId) {
        query = query.or(`lead_id.eq.${leadId},lead_id.is.null`);
      } else {
        query = query.is('lead_id', null);
      }
      const { data, error } = await query;
      if (error || !Array.isArray(data)) return [];
      return data.map((row) => ({
        id: String(row.id),
        organizationId: String(row.organization_id),
        tier: row.tier as ExtendedMemoryTier,
        leadId: row.lead_id ? String(row.lead_id) : null,
        conversationId: row.conversation_id ? String(row.conversation_id) : null,
        memoryKey: String(row.memory_key),
        content: String(row.content),
        confidence: Number(row.confidence ?? 1),
        sourceRef: row.source_ref ? String(row.source_ref) : null,
        consentRequired: Boolean(row.consent_required),
        expiresAt: row.expires_at ? String(row.expires_at) : null,
        invalidatedAt: row.invalidated_at ? String(row.invalidated_at) : null,
        createdAt: String(row.created_at),
        updatedAt: String(row.updated_at),
        provenanceActor: (row.provenance_actor as MemoryProvenanceActor) || 'system',
        verified: row.verified !== false,
        retentionDays: typeof row.retention_days === 'number' ? row.retention_days : null,
      }));
    } catch {
      return [];
    }
  }
}
