import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import type { KnowledgeConflictRecord } from '@/lib/sxie/types';
import { KnowledgeGraphService } from '@/lib/sxie/graph/knowledgeGraphService';
import type { ExtractedFact } from './factExtractor';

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
        const matchingOther = otherDoc.facts.find(
          (candidate) =>
            candidate.factKey === newFact.factKey &&
            candidate.normalizedValue !== newFact.normalizedValue
        );
        if (!matchingOther) continue;

        const severity: KnowledgeConflictRecord['severity'] =
          newFact.category === 'pricing' || newFact.category === 'hours' || newFact.category === 'policy'
            ? 'high'
            : 'medium';

        const summary = `Conflicting value for ${newFact.factKey}: "${otherDoc.title}" states "${matchingOther.normalizedValue}" whereas "${title}" states "${newFact.normalizedValue}".`;
        const evidenceComparison = {
          docATitle: otherDoc.title,
          docAValue: matchingOther.normalizedValue,
          docBTitle: title,
          docBValue: newFact.normalizedValue,
        };

        const existingOpen = existingList.find(
          (item) =>
            item.factKey === newFact.factKey &&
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
          factKey: newFact.factKey,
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
