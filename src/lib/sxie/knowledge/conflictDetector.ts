import { supabaseAdmin } from '@/lib/supabaseAdmin';
import type { KnowledgeConflictRecord } from '@/lib/sxie/types';
import type { ExtractedFact } from './factExtractor';

interface IndexedDocumentFacts {
  documentId: string;
  title: string;
  facts: ExtractedFact[];
  sourceStatus: string;
}

/**
 * Detects, persists, and resolves contradictory business facts across active
 * workspace knowledge documents (e.g., conflicting business hours, prices, or policies).
 */
export class KnowledgeConflictDetector {
  private static memoryFactsByOrg = new Map<string, Map<string, IndexedDocumentFacts>>();
  private static memoryConflictsByOrg = new Map<string, KnowledgeConflictRecord[]>();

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
  ): KnowledgeConflictRecord[] {
    if (sourceStatus === 'archived') {
      this.removeDocumentFacts(organizationId, documentId);
      return [];
    }

    let orgDocs = this.memoryFactsByOrg.get(organizationId);
    if (!orgDocs) {
      orgDocs = new Map<string, IndexedDocumentFacts>();
      this.memoryFactsByOrg.set(organizationId, orgDocs);
    }

    const detected: KnowledgeConflictRecord[] = [];
    const existingList = this.memoryConflictsByOrg.get(organizationId) || [];

    for (const newFact of facts) {
      for (const [otherDocId, otherDoc] of orgDocs.entries()) {
        if (otherDocId === documentId || otherDoc.sourceStatus === 'archived') continue;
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

        const duplicate = existingList.find(
          (item) =>
            item.factKey === newFact.factKey &&
            item.status === 'open' &&
            ((item.docAId === otherDocId && item.docBId === documentId) ||
              (item.docAId === documentId && item.docBId === otherDocId))
        );
        if (duplicate) {
          duplicate.summary = summary;
          duplicate.severity = severity;
          detected.push(duplicate);
          continue;
        }

        const record: KnowledgeConflictRecord = {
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
    if (orgDocs) {
      orgDocs.delete(documentId);
    }
    const existing = this.memoryConflictsByOrg.get(organizationId) || [];
    for (const conflict of existing) {
      if ((conflict.docAId === documentId || conflict.docBId === documentId) && conflict.status === 'open') {
        conflict.status = 'resolved';
        conflict.resolvedAt = new Date().toISOString();
      }
    }
  }

  static async listOpenConflicts(organizationId: string): Promise<KnowledgeConflictRecord[]> {
    const localOpen = (this.memoryConflictsByOrg.get(organizationId) || []).filter(
      (item) => item.status === 'open'
    );
    try {
      const { data, error } = await supabaseAdmin
        .from('workspace_knowledge_conflicts')
        .select('*')
        .eq('organization_id', organizationId)
        .eq('status', 'open')
        .order('created_at', { ascending: false })
        .limit(50);
      if (!error && Array.isArray(data) && data.length > 0) {
        const dbMapped: KnowledgeConflictRecord[] = data.map((row) => ({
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
        }));
        const byId = new Map<string, KnowledgeConflictRecord>();
        for (const item of [...dbMapped, ...localOpen]) {
          byId.set(item.id, item);
        }
        return Array.from(byId.values());
      }
    } catch {
      // Offline/local fallback below
    }
    return localOpen;
  }

  static async resolveConflict(
    organizationId: string,
    conflictId: string,
    actorUserId: string,
    status: 'resolved' | 'dismissed' = 'resolved'
  ): Promise<KnowledgeConflictRecord | null> {
    const now = new Date().toISOString();
    const list = this.memoryConflictsByOrg.get(organizationId) || [];
    const found = list.find((c) => c.id === conflictId);
    if (found) {
      found.status = status;
      found.resolvedBy = actorUserId;
      found.resolvedAt = now;
    }

    try {
      const { data } = await supabaseAdmin
        .from('workspace_knowledge_conflicts')
        .update({ status, resolved_by: actorUserId, resolved_at: now })
        .eq('organization_id', organizationId)
        .eq('id', conflictId)
        .select('*')
        .maybeSingle();
      if (data) {
        return {
          id: String(data.id),
          organizationId: String(data.organization_id),
          factKey: String(data.fact_key),
          docAId: data.doc_a_id ? String(data.doc_a_id) : null,
          docBId: data.doc_b_id ? String(data.doc_b_id) : null,
          summary: String(data.summary),
          severity: (data.severity as KnowledgeConflictRecord['severity']) || 'medium',
          status: (data.status as KnowledgeConflictRecord['status']) || status,
          resolvedBy: data.resolved_by ? String(data.resolved_by) : actorUserId,
          resolvedAt: data.resolved_at ? String(data.resolved_at) : now,
          createdAt: String(data.created_at),
        };
      }
    } catch {
      // Offline/local fallback
    }

    return found || null;
  }

  private static async persistConflictsBestEffort(conflicts: KnowledgeConflictRecord[]): Promise<void> {
    try {
      await supabaseAdmin.from('workspace_knowledge_conflicts').upsert(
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
        })),
        { onConflict: 'organization_id,fact_key,coalesce(doc_a_id, \'00000000-0000-0000-0000-000000000000\'),coalesce(doc_b_id, \'00000000-0000-0000-0000-000000000000\')' }
      );
    } catch {
      // Offline / partial index compatibility handled in memory
    }
  }
}
