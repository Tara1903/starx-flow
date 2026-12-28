import { MultiTenantRAG } from '../rag/multiTenantRAG';
import { HybridRetrievalEngine, type HybridRetrievalResult } from '../sxie/retrieval/hybridRetrievalEngine';

export interface KnowledgeMatch {
  chunkId: string;
  documentId?: string;
  documentTitle: string;
  content: string;
  score: number;
  sourceUrl?: string | null;
}

export class KnowledgeEngine {
  static chunkText(
    text: string
  ): Array<{ chunkIndex: number; content: string; tokenCount: number }> {
    return MultiTenantRAG.splitText(text);
  }

  static async ingestDocument(
    userId: string,
    title: string,
    documentType: 'pdf' | 'docx' | 'url' | 'text' | 'faq',
    content: string,
    sourceUrl?: string,
    organizationId?: string | null
  ): Promise<{ documentId: string | null; error: string | null }> {
    try {
      const result = await MultiTenantRAG.ingestDocument({
        userId,
        organizationId,
        title,
        documentType,
        content,
        sourceUrl,
      });

      return { documentId: result.documentId, error: null };
    } catch (err: any) {
      return { documentId: null, error: err.message || 'Ingestion error' };
    }
  }

  static async retrieveRelevantContext(
    userId: string,
    query: string,
    limit = 5,
    organizationId?: string | null,
    persistedLexicalOnly = false,
  ): Promise<KnowledgeMatch[]> {
    try {
      const result = await MultiTenantRAG.retrieveContext({
        userId,
        organizationId,
        query,
        limit,
        persistedLexicalOnly,
      });

      return result.matches.map((m) => ({
        chunkId: m.chunkId,
        documentId: m.documentId,
        documentTitle: m.documentTitle,
        content: m.content,
        score: m.score,
        sourceUrl: m.sourceUrl,
      }));
    } catch (err) {
      if (persistedLexicalOnly) throw err;
      console.warn('[KnowledgeEngine] Retrieval failed:', err);
      return [];
    }
  }

  static async deleteDocument(userId: string, documentId: string, organizationId?: string | null): Promise<boolean> {
    return MultiTenantRAG.deleteDocument(userId, documentId, organizationId);
  }

  /**
   * SXIE 2.0 hybrid grounded retrieval with graph neighborhood, conflict detection,
   * sensitive/draft exclusion, and insufficient-evidence abstention.
   */
  static async retrieveGrounded(options: {
    organizationId: string;
    tenantKey?: string;
    query: string;
    limit?: number;
    audience?: 'customer' | 'staff';
    skipEmbeddings?: boolean;
  }): Promise<HybridRetrievalResult> {
    return HybridRetrievalEngine.retrieve(options);
  }
}
