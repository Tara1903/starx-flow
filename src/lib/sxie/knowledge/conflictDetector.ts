import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import type { KnowledgeConflictRecord } from '@/lib/sxie/types';
import { KnowledgeGraphService } from '@/lib/sxie/graph/knowledgeGraphService';
import {
  expandMultilingualQueryTokens,
  extractStructuredFacts,
  type ExtractedFact,
} from './factExtractor';

const PRICING_STEMS = /(?:price|pricing|cost|costs|fee|fees|rate|rates|charge|much|cuanto|precio|tarif|preis)/i;
const HOURS_STEMS = /(?:open|hours|opening|close|timing|timings|schedule|weekend)/i;
const POLICY_STEMS = /(?:cancel|refund|reschedul|deposit|policy|policies)/i;

/**
 * Normalizes leading articles/possessives inside pricing fact keys so
 * `pricing.a-consultation` and `pricing.consultation` resolve identically.
 */
export function canonicalizeFactKey(factKey: string): string {
  const key = String(factKey || '').trim().toLowerCase();
  if (!key.startsWith('pricing.')) return key;
  const suffix = key
    .slice('pricing.'.length)
    .replace(/^(?:(?:a|an|the|our)-+)+/, '')
    .replace(/(?:-+(?:fee|fees|price|pricing|rate|rates|cost|costs|charge|charges|tariff))+$/, '')
    .replace(/^-+|-+$/g, '');
  return suffix ? `pricing.${suffix}` : key;
}

export function isHighRiskConflict(
  conflict: Pick<KnowledgeConflictRecord, 'severity' | 'factKey'>
): boolean {
  if (conflict.severity === 'high') return true;
  const canonical = canonicalizeFactKey(conflict.factKey);
  return (
    canonical.startsWith('pricing.') ||
    canonical.startsWith('hours.') ||
    canonical === 'business.hours' ||
    canonical.startsWith('policy.')
  );
}

/**
 * Shared conflict-relevance matcher combining token overlap, category stems,
 * and retrieved document IDs so paraphrased pricing/hours/policy queries cannot bypass guards.
 */
const GENERIC_PRICING_TOKENS = new Set([
  'what', 'are', 'your', 'the', 'price', 'prices', 'pricing', 'cost', 'costs', 'fee', 'fees',
  'rate', 'rates', 'charge', 'charges', 'much', 'how', 'is', 'for', 'tell', 'about', 'can', 'you',
  'give', 'does', 'it', 'cuanto', 'precio', 'tarif', 'preis',
]);

export function findRelevantKnowledgeConflicts<
  T extends Pick<KnowledgeConflictRecord, 'factKey' | 'summary' | 'docAId' | 'docBId'>
>(conflicts: T[], query: string, matchedDocIds?: Iterable<string | undefined | null>): T[] {
  if (conflicts.length === 0) return [];
  const docSet = new Set<string>();
  if (matchedDocIds) {
    for (const id of matchedDocIds) {
      if (id) docSet.add(id);
    }
  }
  const normalizedQuery = query.toLowerCase();
  const baseTokens = normalizedQuery.split(/[^a-z0-9]+/).filter((t) => t.length >= 3);
  const queryTokens = expandMultilingualQueryTokens(baseTokens, query);
  const nonGenericTokens = queryTokens.filter((t) => !GENERIC_PRICING_TOKENS.has(t));
  const asksPricing = PRICING_STEMS.test(normalizedQuery);
  const asksHours = HOURS_STEMS.test(normalizedQuery);
  const asksPolicy = POLICY_STEMS.test(normalizedQuery);

  return conflicts.filter((conflict) => {
    const canonical = canonicalizeFactKey(conflict.factKey);
    const subjectPart = canonical.replace(/^(pricing|hours|policy|location)\./, '').replace(/^business\./, '');
    const subjectTokens = subjectPart.split(/[^a-z0-9]+/).filter((t) => t.length >= 3);

    if (subjectTokens.some((tok) => normalizedQuery.includes(tok) || queryTokens.includes(tok))) return true;
    if (asksHours && (canonical.startsWith('hours.') || canonical === 'business.hours')) return true;
    if (asksPolicy && canonical.startsWith('policy.')) return true;
    if (asksPricing && canonical.startsWith('pricing.') && nonGenericTokens.length === 0) return true;

    if ((conflict.docAId && docSet.has(conflict.docAId)) || (conflict.docBId && docSet.has(conflict.docBId))) {
      return nonGenericTokens.length === 0 || subjectTokens.some((tok) => nonGenericTokens.includes(tok));
    }

    return false;
  });
}

interface IndexedDocumentFacts {
  documentId: string;
  title: string;
  facts: ExtractedFact[];
  sourceStatus: string;
}

export interface ExtendedConflictRecord extends KnowledgeConflictRecord {
  resolutionStrategy?: string | null;
  authoritativeDocId?: string | null;
  authoritativeValue?: string | null;
  resolutionNotes?: string | null;
  reviewedBy?: string | null;
  reviewedAt?: string | null;
  rolledBackAt?: string | null;
  evidenceComparison?: {
    docATitle: string;
    docAValue: string;
    docBTitle: string;
    docBValue: string;
  };
}

/**
 * Complete knowledge conflict lifecycle:
 * Detection -> Evidence Comparison -> Review -> Resolution -> Publication Authority ->
 * Retrieval & Graph Invalidation -> Rollback & Audit.
 */
export class KnowledgeConflictDetector {
  private static memoryFactsByOrg = new Map<string, Map<string, IndexedDocumentFacts>>();
  private static memoryConflictsByOrg = new Map<string, ExtendedConflictRecord[]>();

  static clearMemoryForTests(organizationId?: string): void {
    if (organizationId) {
      this.memoryFactsByOrg.delete(organizationId);
      this.memoryConflictsByOrg.delete(organizationId);
      return;
    }
    this.memoryFactsByOrg.clear();
    this.memoryConflictsByOrg.clear();
  }

  static indexDocumentFactsAndDetectConflicts(
    organizationId: string,
    documentId: string,
    title: string,
    facts: ExtractedFact[],
    sourceStatus = 'active'
  ): ExtendedConflictRecord[] {
    if (sourceStatus === 'archived' || sourceStatus === 'draft') {
      if (sourceStatus === 'archived') {
        this.removeDocumentFacts(organizationId, documentId);
      }
      return [];
    }

    let orgDocs = this.memoryFactsByOrg.get(organizationId);
    if (!orgDocs) {
      orgDocs = new Map<string, IndexedDocumentFacts>();
      this.memoryFactsByOrg.set(organizationId, orgDocs);
    }

    const detected: ExtendedConflictRecord[] = [];
    const existingList = this.memoryConflictsByOrg.get(organizationId) || [];

    for (const newFact of facts) {
      for (const [otherDocId, otherDoc] of orgDocs.entries()) {
        if (otherDocId === documentId || otherDoc.sourceStatus !== 'active') continue;
        const newCanonicalKey = canonicalizeFactKey(newFact.factKey);
        const matchingOther = otherDoc.facts.find(
          (candidate) =>
            canonicalizeFactKey(candidate.factKey) === newCanonicalKey &&
            candidate.normalizedValue !== newFact.normalizedValue
        );
        if (!matchingOther) continue;

        const severity: KnowledgeConflictRecord['severity'] =
          newFact.category === 'pricing' || newFact.category === 'hours' || newFact.category === 'policy'
            ? 'high'
            : 'medium';

        const summary = `Conflicting value for ${newCanonicalKey}: "${otherDoc.title}" states "${matchingOther.normalizedValue}" whereas "${title}" states "${newFact.normalizedValue}".`;
        const evidenceComparison = {
          docATitle: otherDoc.title,
          docAValue: matchingOther.normalizedValue,
          docBTitle: title,
          docBValue: newFact.normalizedValue,
        };

        const existingOpen = existingList.find(
          (item) =>
            canonicalizeFactKey(item.factKey) === newCanonicalKey &&
            (item.status === 'open' || (item.status as string) === 'under_review') &&
            ((item.docAId === otherDocId && item.docBId === documentId) ||
              (item.docAId === documentId && item.docBId === otherDocId))
        );
        if (existingOpen) {
          existingOpen.summary = summary;
          existingOpen.severity = severity;
          existingOpen.evidenceComparison = evidenceComparison;
          detected.push(existingOpen);
          continue;
        }

        const record: ExtendedConflictRecord = {
          id: globalThis.crypto.randomUUID(),
          organizationId,
          factKey: newCanonicalKey,
          docAId: otherDocId,
          docBId: documentId,
          summary,
          severity,
          status: 'open',
          resolvedBy: null,
          resolvedAt: null,
          createdAt: new Date().toISOString(),
          evidenceComparison,
        };
        existingList.push(record);
        detected.push(record);
      }
    }

    orgDocs.set(documentId, { documentId, title, facts, sourceStatus });
    this.memoryConflictsByOrg.set(organizationId, existingList);

    if (detected.length > 0) {
      void this.persistConflictsBestEffort(detected);
    }

    return detected;
  }

  static removeDocumentFacts(organizationId: string, documentId: string): void {
    const orgDocs = this.memoryFactsByOrg.get(organizationId);
    if (orgDocs) orgDocs.delete(documentId);

    const existing = this.memoryConflictsByOrg.get(organizationId) || [];
    for (const conflict of existing) {
      if ((conflict.docAId === documentId || conflict.docBId === documentId) && conflict.status === 'open') {
        conflict.status = 'resolved';
        conflict.resolutionStrategy = 'source_archived';
        conflict.resolvedAt = new Date().toISOString();
      }
    }
  }

  static async listOpenConflicts(organizationId: string): Promise<ExtendedConflictRecord[]> {
    return this.listConflicts(organizationId, 'open');
  }

  static async listConflicts(
    organizationId: string,
    filter: 'open' | 'all' = 'open'
  ): Promise<ExtendedConflictRecord[]> {
    const localList = (this.memoryConflictsByOrg.get(organizationId) || []).filter((item) =>
      filter === 'all' ? true : item.status === 'open' || (item.status as string) === 'under_review'
    );

    if (!isSupabaseAdminConfigured) return localList;
    try {
      let query = supabaseAdmin
        .from('workspace_knowledge_conflicts')
        .select('*')
        .eq('organization_id', organizationId)
        .order('created_at', { ascending: false })
        .limit(50);

      if (filter === 'open') {
        query = query.in('status', ['open', 'under_review']);
      }

      const { data, error } = await query;
      if (!error && Array.isArray(data) && data.length > 0) {
        const mapped: ExtendedConflictRecord[] = data.map((row) => ({
          id: String(row.id),
          organizationId: String(row.organization_id),
          factKey: String(row.fact_key),
          docAId: row.doc_a_id ? String(row.doc_a_id) : null,
          docBId: row.doc_b_id ? String(row.doc_b_id) : null,
          summary: String(row.summary),
          severity: (row.severity as KnowledgeConflictRecord['severity']) || 'medium',
          status: (row.status as KnowledgeConflictRecord['status']) || 'open',
          resolvedBy: row.resolved_by ? String(row.resolved_by) : null,
          resolvedAt: row.resolved_at ? String(row.resolved_at) : null,
          createdAt: String(row.created_at),
          resolutionStrategy: row.resolution_strategy ? String(row.resolution_strategy) : null,
          authoritativeDocId: row.authoritative_doc_id ? String(row.authoritative_doc_id) : null,
          authoritativeValue: row.authoritative_value ? String(row.authoritative_value) : null,
          resolutionNotes: row.resolution_notes ? String(row.resolution_notes) : null,
          reviewedBy: row.reviewed_by ? String(row.reviewed_by) : null,
          reviewedAt: row.reviewed_at ? String(row.reviewed_at) : null,
          rolledBackAt: row.rolled_back_at ? String(row.rolled_back_at) : null,
        }));
        const byId = new Map<string, ExtendedConflictRecord>();
        for (const item of [...mapped, ...localList]) {
          byId.set(item.id, item);
        }
        return Array.from(byId.values());
      }
    } catch {
      // Offline / local test fallback
    }

    return localList;
  }

  static async resolveConflict(
    organizationId: string,
    conflictId: string,
    actorUserId: string,
    action: 'under_review' | 'resolved' | 'dismissed' | 'rollback' = 'resolved',
    options?: {
      authoritativeDocId?: string | null;
      authoritativeValue?: string | null;
      notes?: string | null;
      correlationId?: string;
    }
  ): Promise<ExtendedConflictRecord | null> {
    const now = new Date().toISOString();
    const list = this.memoryConflictsByOrg.get(organizationId) || [];
    const found = list.find((c) => c.id === conflictId);

    if (found) {
      if (action === 'under_review') {
        (found as { status: string }).status = 'under_review';
        found.reviewedBy = actorUserId;
        found.reviewedAt = now;
        found.resolutionNotes = options?.notes ?? found.resolutionNotes ?? null;
      } else if (action === 'rollback') {
        found.status = 'open';
        found.rolledBackAt = now;
        found.resolvedBy = null;
        found.resolvedAt = null;
        found.resolutionNotes = options?.notes ?? found.resolutionNotes ?? null;
        KnowledgeGraphService.restoreConflictInvalidatedEntities(organizationId, conflictId);
      } else {
        found.status = action;
        found.resolvedBy = actorUserId;
        found.resolvedAt = now;
        found.authoritativeDocId = options?.authoritativeDocId ?? null;
        found.authoritativeValue = options?.authoritativeValue ?? null;
        found.resolutionNotes = options?.notes ?? null;
        found.resolutionStrategy =
          action === 'dismissed'
            ? 'dismissed'
            : options?.authoritativeDocId
              ? 'prefer_document'
              : 'authoritative_override';

        if (action === 'resolved' && options?.authoritativeDocId) {
          const losingDocId =
            found.docAId === options.authoritativeDocId
              ? found.docBId
              : found.docBId === options.authoritativeDocId
                ? found.docAId
                : null;
          if (losingDocId) {
            KnowledgeGraphService.invalidateDocumentFactKey(
              organizationId,
              losingDocId,
              found.factKey,
              conflictId
            );
          }
        }
      }
    }

    if (isSupabaseAdminConfigured) {
      try {
        const { data, error } = await supabaseAdmin.rpc('sxie_resolve_knowledge_conflict', {
          p_organization_id: organizationId,
          p_actor_id: actorUserId,
          p_conflict_id: conflictId,
          p_action: action,
          p_authoritative_doc_id: options?.authoritativeDocId ?? null,
          p_authoritative_value: options?.authoritativeValue ?? null,
          p_notes: options?.notes ?? null,
          p_correlation_id: options?.correlationId ?? 'sxie-conflict',
        });
        if (!error && data && found) {
          return found;
        }
        if (!error && data && typeof data === 'object') {
          const d = data as Record<string, unknown>;
          return {
            id: String(d.id ?? conflictId),
            organizationId,
            factKey: String(d.factKey ?? ''),
            status: (d.status as KnowledgeConflictRecord['status']) ?? (action === 'rollback' ? 'open' : 'resolved'),
            summary: 'Conflict updated',
            severity: 'medium',
            createdAt: now,
            authoritativeDocId: d.authoritativeDocId ? String(d.authoritativeDocId) : null,
            authoritativeValue: d.authoritativeValue ? String(d.authoritativeValue) : null,
          };
        }
      } catch {
        // Offline / local fallback
      }
    }

    return found || null;
  }

  /**
   * Synchronously projects canonical conflicts for a newly published customer document
   * without consuming the outbox event (keeping scheduled outbox workers intact).
   */
  static async projectImmediatePublishedConflicts(params: {
    organizationId: string;
    documentId: string;
    title: string;
    facts?: ExtractedFact[];
    content?: string;
  }): Promise<ExtendedConflictRecord[]> {
    const facts =
      params.facts && params.facts.length > 0
        ? params.facts
        : params.content
          ? extractStructuredFacts(params.content, params.title).facts
          : [];
    if (facts.length === 0) return [];

    if (!isSupabaseAdminConfigured) {
      return this.indexDocumentFactsAndDetectConflicts(
        params.organizationId,
        params.documentId,
        params.title,
        facts,
        'active'
      );
    }

    try {
      const { data: docs, error } = await supabaseAdmin
        .from('knowledge_documents')
        .select('id, title, content, metadata')
        .eq('organization_id', params.organizationId)
        .eq('status', 'indexed')
        .eq('source_status', 'active')
        .eq('publication_audience', 'customer')
        .is('superseded_by', null)
        .neq('id', params.documentId)
        .order('updated_at', { ascending: false })
        .limit(50);

      if (error || !Array.isArray(docs) || docs.length === 0) return [];

      const created: Array<{
        organization_id: string;
        fact_key: string;
        doc_a_id: string;
        doc_b_id: string;
        summary: string;
        severity: KnowledgeConflictRecord['severity'];
      }> = [];
      const seenPairs = new Set<string>();

      for (const peer of docs as Array<{ id: string; title?: string; content?: string; metadata?: any }>) {
        const storedFacts = Array.isArray(peer.metadata?.sxieFacts)
          ? (peer.metadata.sxieFacts as ExtractedFact[])
          : peer.content
            ? extractStructuredFacts(peer.content, peer.title || 'Knowledge Document').facts
            : [];
        if (storedFacts.length === 0) continue;

        for (const newFact of facts) {
          const canonicalKey = canonicalizeFactKey(newFact.factKey);
          const conflictMatch = storedFacts.find(
            (candidate) =>
              canonicalizeFactKey(candidate.factKey) === canonicalKey &&
              candidate.normalizedValue !== newFact.normalizedValue
          );
          if (!conflictMatch) continue;

          const docAId = params.documentId < peer.id ? params.documentId : peer.id;
          const docBId = params.documentId < peer.id ? peer.id : params.documentId;
          const pairKey = `${canonicalKey}:${docAId}:${docBId}`;
          if (seenPairs.has(pairKey)) continue;
          seenPairs.add(pairKey);

          const severity: KnowledgeConflictRecord['severity'] = isHighRiskConflict({
            severity: 'medium',
            factKey: canonicalKey,
          })
            ? 'high'
            : 'medium';

          created.push({
            organization_id: params.organizationId,
            fact_key: canonicalKey,
            doc_a_id: docAId,
            doc_b_id: docBId,
            summary: `Conflicting value for ${canonicalKey}: "${peer.title || 'Published source'}" states "${conflictMatch.normalizedValue}" whereas "${params.title}" states "${newFact.normalizedValue}".`,
            severity,
          });
        }
      }

      for (const row of created) {
        const { error: insErr } = await supabaseAdmin
          .from('workspace_knowledge_conflicts')
          .insert(row);
        if (insErr?.code === '23505' && row.severity === 'high') {
          await supabaseAdmin
            .from('workspace_knowledge_conflicts')
            .update({ severity: 'high', summary: row.summary })
            .eq('organization_id', row.organization_id)
            .eq('fact_key', row.fact_key)
            .eq('doc_a_id', row.doc_a_id)
            .eq('doc_b_id', row.doc_b_id)
            .in('status', ['open', 'under_review']);
        }
      }

      return this.indexDocumentFactsAndDetectConflicts(
        params.organizationId,
        params.documentId,
        params.title,
        facts,
        'active'
      );
    } catch {
      return [];
    }
  }

  private static async persistConflictsBestEffort(conflicts: ExtendedConflictRecord[]): Promise<void> {
    if (!isSupabaseAdminConfigured) return;
    try {
      await supabaseAdmin.from('workspace_knowledge_conflicts').insert(
        conflicts.map((c) => ({
          id: c.id,
          organization_id: c.organizationId,
          fact_key: c.factKey,
          doc_a_id: c.docAId ?? null,
          doc_b_id: c.docBId ?? null,
          summary: c.summary,
          severity: c.severity,
          status: c.status,
          created_at: c.createdAt,
        }))
      );
    } catch {
      // Unique conflict or offline fallback handled gracefully
    }
  }
}
