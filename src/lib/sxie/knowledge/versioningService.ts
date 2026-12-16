import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import type { KnowledgeSourceStatus } from '@/lib/sxie/types';
import { computeContentHash, normalizeSlug } from './factExtractor';

export interface KnowledgeDocumentVersionRecord {
  documentId: string;
  organizationId: string;
  titleKey: string;
  contentHash: string;
  version: number;
  sourceStatus: KnowledgeSourceStatus;
  supersededBy?: string | null;
  verifiedAt?: string | null;
  updatedAt: string;
}

const DEFAULT_STALE_DAYS = 90;

/**
 * Manages knowledge provenance, deduplication by content hash, version lineage,
 * and document freshness/staleness detection per workspace.
 */
export class KnowledgeVersioningService {
  private static versionsByOrg = new Map<string, KnowledgeDocumentVersionRecord[]>();

  static clearMemoryForTests(organizationId?: string): void {
    if (organizationId) {
      this.versionsByOrg.delete(organizationId);
      return;
    }
    this.versionsByOrg.clear();
  }

  static async registerDocumentVersion(input: {
    organizationId: string;
    documentId: string;
    title: string;
    content: string;
    sourceUrl?: string | null;
    sourceStatus?: KnowledgeSourceStatus;
    verified?: boolean;
  }): Promise<{
    record: KnowledgeDocumentVersionRecord;
    isExactDuplicate: boolean;
    supersededPreviousId: string | null;
  }> {
    const contentHash = computeContentHash(input.content);
    const titleKey = normalizeSlug(input.sourceUrl || input.title || input.documentId);
    const now = new Date().toISOString();
    const list = this.versionsByOrg.get(input.organizationId) || [];

    const exactDuplicate = list.find(
      (item) => item.contentHash === contentHash && item.sourceStatus === 'active'
    );
    if (exactDuplicate) {
      return {
        record: exactDuplicate,
        isExactDuplicate: true,
        supersededPreviousId: null,
      };
    }

    const activePrevious = list
      .filter((item) => item.titleKey === titleKey && item.sourceStatus === 'active')
      .sort((a, b) => b.version - a.version)[0];

    const nextVersion = activePrevious ? activePrevious.version + 1 : 1;
    let supersededPreviousId: string | null = null;
    if (activePrevious && activePrevious.documentId !== input.documentId) {
      activePrevious.sourceStatus = 'archived';
      activePrevious.supersededBy = input.documentId;
      activePrevious.updatedAt = now;
      supersededPreviousId = activePrevious.documentId;
    }

    const record: KnowledgeDocumentVersionRecord = {
      documentId: input.documentId,
      organizationId: input.organizationId,
      titleKey,
      contentHash,
      version: nextVersion,
      sourceStatus: input.sourceStatus ?? 'active',
      supersededBy: null,
      verifiedAt: input.verified ? now : null,
      updatedAt: now,
    };

    const existingIndex = list.findIndex((item) => item.documentId === input.documentId);
    if (existingIndex >= 0) {
      list[existingIndex] = record;
    } else {
      list.push(record);
    }
    this.versionsByOrg.set(input.organizationId, list);

    await this.syncVersionColumnsBestEffort(record, supersededPreviousId);

    return {
      record,
      isExactDuplicate: false,
      supersededPreviousId,
    };
  }

  static getVersionRecord(
    organizationId: string,
    documentId: string
  ): KnowledgeDocumentVersionRecord | undefined {
    return (this.versionsByOrg.get(organizationId) || []).find(
      (item) => item.documentId === documentId
    );
  }

  static listVersions(organizationId: string): KnowledgeDocumentVersionRecord[] {
    return [...(this.versionsByOrg.get(organizationId) || [])];
  }

  static isDocumentStale(
    record: Pick<KnowledgeDocumentVersionRecord, 'verifiedAt' | 'updatedAt' | 'sourceStatus'>,
    staleDays = DEFAULT_STALE_DAYS,
    nowMs = Date.now()
  ): boolean {
    if (record.sourceStatus === 'stale') return true;
    if (record.sourceStatus === 'archived' || record.sourceStatus === 'draft') return false;
    const referenceIso = record.verifiedAt || record.updatedAt;
    const refMs = Date.parse(referenceIso);
    if (!Number.isFinite(refMs)) return false;
    return nowMs - refMs > staleDays * 86_400_000;
  }

  private static async syncVersionColumnsBestEffort(
    record: KnowledgeDocumentVersionRecord,
    supersededPreviousId: string | null
  ): Promise<void> {
    if (!isSupabaseAdminConfigured) return;
    try {
      await supabaseAdmin
        .from('knowledge_documents')
        .update({
          content_hash: record.contentHash,
          version: record.version,
          source_status: record.sourceStatus,
          verified_at: record.verifiedAt ?? null,
        })
        .eq('id', record.documentId)
        .eq('organization_id', record.organizationId);

      if (supersededPreviousId) {
        await supabaseAdmin
          .from('knowledge_documents')
          .update({
            source_status: 'archived',
            superseded_by: record.documentId,
          })
          .eq('id', supersededPreviousId)
          .eq('organization_id', record.organizationId);
      }
    } catch {
      // Offline / pre-migration compatibility fallback
    }
  }
}
