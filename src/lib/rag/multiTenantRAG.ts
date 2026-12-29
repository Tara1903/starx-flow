import { GEMINI_EMBEDDING_MODEL } from '../ai/geminiModels';
import { recordedAiRequest, executeKnowledgeEmbedding } from '../usage/aiTurnLifecycle';
/**
 * StarX-Flow Hybrid Semantic Multi-Tenant RAG Pipeline
 * Tenant-isolated (organization_id + user_id) document ingestion, semantic chunking,
 * Gemini embedding generation (`Gemini Embedding`), cosine + lexical hybrid scoring,
 * and context assembly with grounded citations.
 */

import { supabaseAdmin, isSupabaseAdminConfigured } from '../supabaseAdmin';
import { supabase } from '../supabase';
import { isValidUuid } from '../crm/organizationHelper';
import {
  computeContentHash,
  expandMultilingualQueryTokens,
  extractStructuredFacts,
  isSensitiveInternalContent,
} from '../sxie/knowledge/factExtractor';
import { KnowledgeConflictDetector } from '../sxie/knowledge/conflictDetector';
import { KnowledgeVersioningService } from '../sxie/knowledge/versioningService';
import { KnowledgeGraphService } from '../sxie/graph/knowledgeGraphService';
import { cosineTopKWave1 } from '../sxie/native/wave1';

export interface RAGChunk {
  chunkIndex: number;
  content: string;
  tokenCount: number;
  embedding?: number[] | null;
}

export interface RAGMatch {
  chunkId: string;
  documentId: string;
  documentTitle: string;
  sourceUrl?: string | null;
  content: string;
  score: number;
}

export interface IngestionOptions {
  userId: string;
  organizationId?: string | null;
  title: string;
  documentType: 'pdf' | 'docx' | 'url' | 'text' | 'faq';
  content: string;
  sourceUrl?: string;
  metadata?: Record<string, any>;
}

export interface RetrievalResult {
  contextText: string;
  matches: RAGMatch[];
  sourcesCited: Array<{ title: string; sourceUrl?: string; score: number }>;
  hasSufficientContext: boolean;
}

interface StoredDoc {
  id: string;
  userId: string;
  organizationId?: string | null;
  title: string;
  documentType: string;
  sourceUrl?: string | null;
  content: string;
  chunks: RAGChunk[];
  metadata?: Record<string, any>;
  createdAt: string;
}

const MULTILINGUAL_STOPWORDS = new Set([
  'the', 'and', 'for', 'are', 'but', 'not', 'you', 'all', 'can', 'had', 'her', 'was', 'one',
  'our', 'out', 'has', 'his', 'how', 'man', 'new', 'now', 'old', 'see', 'way', 'who', 'did',
  'what', 'when', 'where', 'why', 'with', 'this', 'that', 'from', 'they', 'will', 'have',
  'would', 'there', 'their', 'about', 'which', 'could', 'should', 'please', 'thanks', 'hello',
  'der', 'die', 'das', 'und', 'für', 'ist', 'mit', 'auf', 'ein', 'eine', 'wie', 'was', 'wo',
  'ich', 'sie', 'wir', 'ihr', 'haben', 'sind', 'bitte', 'danke', 'hallo',
  'les', 'des', 'une', 'est', 'pour', 'que', 'qui', 'dans', 'avec', 'vous', 'nous', 'bonjour',
  'los', 'las', 'una', 'unos', 'unas', 'por', 'para', 'con', 'como', 'cuando', 'donde', 'hola', 'gracias',
  'gli', 'che', 'per', 'con', 'una', 'sono', 'ciao', 'grazie',
  'com', 'para', 'uma', 'por', 'como', 'olá', 'obrigado',
  'voor', 'met', 'een', 'van', 'het', 'hoe', 'waar', 'hallo',
]);

function cosineSimilarity(a: number[], b: number[]): number {
  if (!a || !b || a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export class MultiTenantRAG {
  private static readonly CHUNK_SIZE_CHARS = 800;
  private static readonly CHUNK_OVERLAP_CHARS = 120;
  private static readonly MIN_SIMILARITY_SCORE = 0.18;

  private static inMemoryDocs = new Map<string, StoredDoc>();

  static clearInMemory(): void {
    this.inMemoryDocs.clear();
  }

  static forgetCachedDocument(documentId: string): void {
    this.inMemoryDocs.delete(documentId);
  }

  /**
   * Generates a dense semantic embedding vector via Gemini Gemini Embedding (bounded timeout).
   * Returns null gracefully when API key is missing or offline.
   */
  static async generateEmbedding(text: string, claimRetry?: () => boolean): Promise<number[] | null> {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey.includes('your-') || !text.trim()) {
      return null;
    }

    try {
      const signal = AbortSignal.timeout(2500);
      const request = () => recordedAiRequest('gemini', GEMINI_EMBEDDING_MODEL, () => fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_EMBEDDING_MODEL}:embedContent`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
          signal,
          body: JSON.stringify({
            content: { parts: [{ text: text.slice(0, 2048) }] },
            outputDimensionality: 768,
          }),
        }
      ));
      let res = await request();
      // Only an explicit rate-limit rejection is safe to retry. Never replay
      // an uncertain request or bypass a provider-specified waiting period.
      if (res.status === 429 && !res.headers.has('retry-after') && claimRetry?.()) {
        await new Promise(resolve => setTimeout(resolve, 150));
        if (signal.aborted) return null;
        res = await request();
      }
      if (!res.ok) return null;
      const data = await res.json();
      const values = data?.embedding?.values;
      return Array.isArray(values) && values.length === 768 && values.every(Number.isFinite) ? values : null;
    } catch {
      return null;
    }
  }

  /**
   * Splits arbitrary text into natural semantic chunks, respecting paragraph and sentence boundaries.
   */
  static splitText(text: string): RAGChunk[] {
    const cleanText = text.replace(/\r\n/g, '\n').trim();
    if (!cleanText) return [];

    const chunks: RAGChunk[] = [];
    let start = 0;
    let chunkIndex = 0;

    while (start < cleanText.length) {
      let end = start + this.CHUNK_SIZE_CHARS;

      if (end < cleanText.length) {
        const paragraphBreak = cleanText.lastIndexOf('\n\n', end);
        const sentenceBreak = cleanText.lastIndexOf('. ', end);
        const newlineBreak = cleanText.lastIndexOf('\n', end);

        const bestBreak = Math.max(paragraphBreak, sentenceBreak, newlineBreak);
        if (bestBreak > start + 200) {
          end = bestBreak + 1;
        }
      } else {
        end = cleanText.length;
      }

      const chunkContent = cleanText.slice(start, end).trim();
      if (chunkContent.length > 25) {
        const tokenCount = Math.ceil(chunkContent.length / 4);
        chunks.push({
          chunkIndex: chunkIndex++,
          content: chunkContent,
          tokenCount,
        });
      }

      if (end >= cleanText.length) break;
      start = Math.max(end - this.CHUNK_OVERLAP_CHARS, start + 1);
    }

    return chunks;
  }

  /**
   * Ingests, chunks, embeds, and persists a document with strict organization & tenant isolation.
   */
  static async prepareDocumentChunks(title: string, content: string, userId: string, organizationId?: string | null) {
    const chunks = this.splitText(content);
    const lexicalOnly = async () => chunks.map(chunk => ({ ...chunk, embedding: null as number[] | null }));
    if (!process.env.GEMINI_API_KEY || process.env.GEMINI_API_KEY.includes('your-') || chunks.length === 0) return lexicalOnly();
    return executeKnowledgeEmbedding(organizationId, userId, 'index', async () => {
      // Share one retry allowance across the document, only for duplicate inputs.
      // Keep the original twelve-attempt ceiling and the same provider deadline.
      const inputs = chunks.slice(0, 12).map(chunk => title + '\n' + chunk.content);
      let retryAvailable = new Set(inputs).size < inputs.length;
      const claimRetry = () => {
        if (!retryAvailable) return false;
        retryAvailable = false;
        return true;
      };
      const embeddings = new Map<string, Promise<number[] | null>>();
      return Promise.all(chunks.map(async (chunk, index) => {
        if (index >= 12) return { ...chunk, embedding: null };
        const text = inputs[index];
        const existing = embeddings.get(text);
        if (existing) {
          const vector = await existing;
          return { ...chunk, embedding: vector ? vector.slice() : null };
        }
        const shared = inputs.indexOf(text) !== inputs.lastIndexOf(text);
        const embedding = this.generateEmbedding(text, shared ? claimRetry : undefined);
        embeddings.set(text, embedding);
        return { ...chunk, embedding: await embedding };
      }));
    }, lexicalOnly, result => result.some(chunk => chunk.embedding) ? 'completed' : 'fallback');
  }

  static async ingestDocument(options: IngestionOptions): Promise<{ documentId: string; chunkCount: number; deduplicated?: boolean }> {
    const { userId, organizationId, title, documentType, content, sourceUrl, metadata } = options;

    if (!content || content.trim().length === 0) {
      throw new Error('Document content cannot be empty.');
    }

    const client = typeof window === 'undefined' ? supabaseAdmin : supabase;
    const validOrgId = isValidUuid(organizationId) ? organizationId : null;
    const contentHash = computeContentHash(content);
    const sourceStatus =
      metadata?.sourceStatus === 'draft' ||
      metadata?.sourceStatus === 'stale' ||
      metadata?.sourceStatus === 'archived'
        ? metadata.sourceStatus
        : 'active';
    const audience =
      metadata?.sxieAudience === 'staff' || isSensitiveInternalContent(content, title)
        ? 'staff'
        : 'customer';

    // Tenant-scoped unchanged-document short-circuit:
    // Strictly bound to the caller's organization_id (or user_id when personal) so
    // hash existence never leaks across tenants. Skips embedding API calls, doc/chunk
    // inserts, and WAL generation when an identical active document with indexed chunks exists.
    if (
      isValidUuid(userId) &&
      isSupabaseAdminConfigured &&
      sourceStatus === 'active' &&
      !metadata?.forceReingest &&
      !metadata?.requireEmbeddingRefresh
    ) {
      try {
        let dedupeQuery = client
          .from('knowledge_documents')
          .select('id, chunks_count')
          .eq('content_hash', contentHash)
          .eq('status', 'indexed')
          .eq('source_status', 'active')
          .is('superseded_by', null)
          .eq('title', title)
          .eq('document_type', documentType)
          .eq('publication_audience', audience)
          .gt('chunks_count', 0)
          .limit(1);
        dedupeQuery = sourceUrl
          ? dedupeQuery.eq('source_url', sourceUrl)
          : dedupeQuery.is('source_url', null);
        dedupeQuery = validOrgId
          ? dedupeQuery.eq('organization_id', validOrgId)
          : dedupeQuery.eq('user_id', userId).is('organization_id', null);
        const { data: existingDoc, error: existingErr } = await dedupeQuery.maybeSingle();
        if (!existingErr && existingDoc?.id) {
          return {
            documentId: existingDoc.id,
            chunkCount: Number(existingDoc.chunks_count ?? 0),
            deduplicated: true,
          };
        }
      } catch {
        // Proceed with normal ingestion if lookup fails
      }
    }

    const documentId =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `doc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    const embeddedChunks = await this.prepareDocumentChunks(title, content, userId, organizationId);

    this.inMemoryDocs.set(documentId, {
      id: documentId,
      userId,
      organizationId: organizationId || null,
      title,
      documentType,
      sourceUrl: sourceUrl || null,
      content,
      chunks: embeddedChunks,
      metadata: metadata || {},
      createdAt: new Date().toISOString(),
    });

    if (isValidUuid(userId)) {
      try {
        const { data: doc, error: docError } = await client
          .from('knowledge_documents')
          .insert({
            id: documentId,
            user_id: userId,
            organization_id: validOrgId,
            title,
            document_type: documentType,
            source_url: sourceUrl || null,
            content,
            content_hash: contentHash,
            chunks_count: embeddedChunks.length,
            status: 'indexed',
            source_status: sourceStatus,
            publication_audience: audience,
            metadata: metadata || {},
          })
          .select('id')
          .maybeSingle();

        if (!docError && doc && embeddedChunks.length > 0) {
          const chunkRows = embeddedChunks.map((c) => ({
            document_id: doc.id,
            user_id: userId,
            organization_id: validOrgId,
            chunk_index: c.chunkIndex,
            chunk_content: c.content,
            token_count: c.tokenCount,
            embedding: c.embedding ? { model: GEMINI_EMBEDDING_MODEL, values: c.embedding } : null,
          }));
          const { error: chunkErr } = await client.from('knowledge_chunks').insert(chunkRows);
          if (chunkErr) {
            console.error('[MultiTenantRAG] Chunk insert failed; resetting chunks_count to avoid poisoning dedupe:', chunkErr.message);
            await client.from('knowledge_documents').update({ chunks_count: 0, status: 'failed' }).eq('id', doc.id);
          }
        }
      } catch (err: any) {
        console.warn('[MultiTenantRAG] Persisting to in-memory fallback store:', err.message);
      }
    }

    const sxieOrgId = organizationId || userId;
    if (sxieOrgId) {
      const { facts } = extractStructuredFacts(content, title);
      await KnowledgeVersioningService.registerDocumentVersion({
        organizationId: sxieOrgId,
        documentId,
        title,
        content,
        sourceUrl,
        sourceStatus,
        verified: Boolean(metadata?.verified),
      });
      KnowledgeConflictDetector.indexDocumentFactsAndDetectConflicts(
        sxieOrgId,
        documentId,
        title,
        facts,
        sourceStatus
      );
      await KnowledgeGraphService.indexDocumentIntoGraph({
        organizationId: sxieOrgId,
        documentId,
        title,
        content,
        audience,
        sourceStatus,
      });
    }

    return {
      documentId,
      chunkCount: embeddedChunks.length,
    };
  }

  /**
   * Retrieves organization- & user-scoped context using hybrid semantic (embeddings) + lexical scoring.
   */
  static async retrieveContext(options: {
    userId: string;
    organizationId?: string | null;
    query: string;
    limit?: number;
    minScore?: number;
    persistedLexicalOnly?: boolean;
  }): Promise<RetrievalResult> {
    const {
      userId,
      organizationId,
      query,
      limit = 5,
      minScore = this.MIN_SIMILARITY_SCORE,
      persistedLexicalOnly = false,
    } = options;
    const client = typeof window === 'undefined' ? supabaseAdmin : supabase;

    const cleanQuery = query.trim();
    const rawTokens = cleanQuery
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 2 && !MULTILINGUAL_STOPWORDS.has(w));

    const baseTokens = rawTokens.length > 0
      ? rawTokens
      : cleanQuery.toLowerCase().split(/\s+/).filter((w) => w.length > 1);
    const queryTokens = persistedLexicalOnly ? baseTokens : expandMultilingualQueryTokens(baseTokens, cleanQuery);

    if (queryTokens.length === 0 && !cleanQuery) {
      return { contextText: '', matches: [], sourcesCited: [], hasSufficientContext: false };
    }

    type CandidateChunk = {
      id: string;
      documentId: string;
      title: string;
      sourceUrl?: string | null;
      content: string;
      embedding?: number[] | null;
    };

    const chunkMap = new Map<string, CandidateChunk>();
    const validUser = isValidUuid(userId);
    const validOrg = isValidUuid(organizationId);

    // 1. Database fetch strictly scoped to tenant's user_id OR organization_id
    if ((validUser || validOrg) && (client !== supabaseAdmin || isSupabaseAdminConfigured || persistedLexicalOnly)) {
      try {
        // Prioritize Postgres FTS ('simple' GIN index preserves non-English tokens) alongside recent chunk sweep
        const ftsPromise = !persistedLexicalOnly
          ? Promise.resolve(
              client.rpc('search_knowledge_chunks_fts', {
                p_user_id: validUser ? userId : null,
                p_org_id: validOrg ? organizationId : null,
                p_query: cleanQuery,
                p_limit: 24,
              })
            ).catch(() => ({ data: null, error: null }))
          : Promise.resolve({ data: null, error: null });

        let dbQuery = client
          .from('knowledge_chunks')
          .select(`
            id,
            document_id,
            chunk_content,
            ${persistedLexicalOnly ? '' : 'embedding,'}
            knowledge_documents!inner ( id, title, source_url )
          `)
          .eq('knowledge_documents.status', 'indexed')
          .eq('knowledge_documents.source_status', 'active')
          .eq('knowledge_documents.publication_audience', 'customer')
          .is('knowledge_documents.superseded_by', null)
          .limit(120);

        dbQuery = validOrg
          ? dbQuery.eq('organization_id', organizationId).eq('knowledge_documents.organization_id', organizationId)
          : dbQuery.eq('user_id', userId).is('organization_id', null)
              .eq('knowledge_documents.user_id', userId).is('knowledge_documents.organization_id', null);
        if (persistedLexicalOnly && !validOrg) throw new Error('Workspace scope is required for durable knowledge retrieval.');

        const [{ data: ftsChunks }, { data: dbChunks, error }] = await Promise.all([
          ftsPromise,
          dbQuery,
        ]);
        if (error && persistedLexicalOnly) throw error;

        if (!error && dbChunks) {
          for (const c of dbChunks as any[]) {
            chunkMap.set(c.id, {
              id: c.id,
              documentId: c.knowledge_documents?.id || c.document_id,
              title: c.knowledge_documents?.title || 'Knowledge Base',
              sourceUrl: c.knowledge_documents?.source_url,
              content: c.chunk_content,
              embedding: c.embedding?.model === GEMINI_EMBEDDING_MODEL && Array.isArray(c.embedding.values) ? c.embedding.values : null,
            });
          }
        }
        if (Array.isArray(ftsChunks) && ftsChunks.length > 0) {
          const docIds = Array.from(new Set(ftsChunks.map((f: any) => f.document_id).filter(Boolean)));
          let docTitleMap = new Map<string, { title: string; source_url?: string | null }>();
          if (docIds.length > 0) {
            const activeDocs = client
              .from('knowledge_documents')
              .select('id, title, source_url')
              .eq('status', 'indexed')
              .eq('source_status', 'active')
              .eq('publication_audience', 'customer')
              .is('superseded_by', null)
              .in('id', docIds);
            const { data: docMeta } = await (validOrg
              ? activeDocs.eq('organization_id', organizationId)
              : activeDocs.eq('user_id', userId).is('organization_id', null));
            if (Array.isArray(docMeta)) {
              docTitleMap = new Map(docMeta.map((d: any) => [d.id, { title: d.title, source_url: d.source_url }]));
            }
          }
          for (const fc of ftsChunks as any[]) {
            const meta = docTitleMap.get(fc.document_id);
            if (meta && !chunkMap.has(fc.id)) {
              chunkMap.set(fc.id, {
                id: fc.id,
                documentId: fc.document_id,
                title: meta.title,
                sourceUrl: meta.source_url ?? null,
                content: fc.chunk_content,
                embedding:
                  fc.embedding?.model === GEMINI_EMBEDDING_MODEL && Array.isArray(fc.embedding.values)
                    ? fc.embedding.values
                    : null,
              });
            }
          }
        }
      } catch (error) {
        if (persistedLexicalOnly) throw error;
        // Fallback to in-memory
      }
    }

    // 2. Include matching in-memory docs (strict tenant isolation)
    const allowInMemoryFallback = !persistedLexicalOnly && (!validOrg || !isSupabaseAdminConfigured);
    for (const doc of allowInMemoryFallback ? this.inMemoryDocs.values() : []) {
      const matchesUser = Boolean(userId && doc.userId === userId);
      const matchesOrg = Boolean(organizationId && doc.organizationId === organizationId);
      if (organizationId ? matchesOrg : matchesUser && !doc.organizationId) {
        for (const c of doc.chunks) {
          const cid = `${doc.id}-chunk-${c.chunkIndex}`;
          if (!chunkMap.has(cid)) {
            chunkMap.set(cid, {
              id: cid,
              documentId: doc.id,
              title: doc.title,
              sourceUrl: doc.sourceUrl,
              content: c.content,
              embedding: c.embedding || null,
            });
          }
        }
      }
    }

    const chunksToSearch = Array.from(chunkMap.values());
    if (chunksToSearch.length === 0) {
      return { contextText: '', matches: [], sourcesCited: [], hasSufficientContext: false };
    }

    // Compute query embedding only if at least one candidate chunk carries a dense vector
    const anyVectorChunk = chunksToSearch.some((c) => Array.isArray(c.embedding) && c.embedding.length > 0);
    const queryEmbedding = !persistedLexicalOnly && anyVectorChunk && process.env.GEMINI_API_KEY
      ? await executeKnowledgeEmbedding(organizationId, userId, 'query', () => this.generateEmbedding(cleanQuery), async () => null, result => result ? 'completed' : 'fallback')
      : null;

    const queryLower = cleanQuery.toLowerCase();
    const scoredMatches: RAGMatch[] = [];

    // Optional accelerated bounded Top-K cosine pre-pass when SXIE_NATIVE_VECTOR_MODE=rust|shadow
    // Bounded K avoids O(N²) insertion sorting; 32 MiB cap avoids unnecessary heap spikes.
    let batchCosineScores: Map<string, number> | null = null;
    const vectorMode = process.env.SXIE_NATIVE_VECTOR_MODE ?? process.env.SXIE_NATIVE_MODE;
    if (queryEmbedding && (vectorMode === 'rust' || vectorMode === 'shadow')) {
      const dim = queryEmbedding.length;
      const embedded = chunksToSearch.filter((c) => Array.isArray(c.embedding) && c.embedding.length === dim);
      const byteEstimate = embedded.length * dim * 4;
      if (embedded.length >= 16 && byteEstimate <= 32 * 1024 * 1024) {
        const mat = new Float32Array(embedded.length * dim);
        const qVec = Float32Array.from(queryEmbedding);
        for (let r = 0; r < embedded.length; r++) {
          mat.set(embedded[r].embedding!, r * dim);
        }
        const boundedK = embedded.length <= 64 ? embedded.length : Math.min(embedded.length, Math.max(limit * 4, 64));
        const ranked = cosineTopKWave1(mat, qVec, dim, boundedK);
        batchCosineScores = new Map();
        for (const item of ranked.results) {
          batchCosineScores.set(embedded[item.index].id, Math.max(0, item.score));
        }
      }
    }

    for (const c of chunksToSearch) {
      const contentLower = c.content.toLowerCase();
      const titleLower = c.title.toLowerCase();

      // Lexical token + title + phrase score
      let tokenHits = 0;
      for (const token of queryTokens) {
        if (contentLower.includes(token)) tokenHits += 1;
        else if (titleLower.includes(token)) tokenHits += 0.7;
      }
      const lexicalScore = queryTokens.length > 0 ? Math.min(1, tokenHits / queryTokens.length) : 0;
      const phraseBoost = queryLower.length >= 6 && contentLower.includes(queryLower) ? 0.2 : 0;

      // Semantic cosine similarity when vectors available (uses optional batch Rust pre-pass when enabled)
      const semanticScore =
        queryEmbedding && c.embedding && c.embedding.length === queryEmbedding.length
          ? (batchCosineScores?.get(c.id) ?? Math.max(0, cosineSimilarity(queryEmbedding, c.embedding)))
          : 0;

      const combinedScore =
        queryEmbedding && c.embedding
          ? Math.min(1, semanticScore * 0.65 + (lexicalScore + phraseBoost) * 0.35)
          : Math.min(1, lexicalScore + phraseBoost);

      if (combinedScore >= minScore) {
        scoredMatches.push({
          chunkId: c.id,
          documentId: c.documentId,
          documentTitle: c.title,
          sourceUrl: c.sourceUrl,
          content: c.content,
          score: Math.round(combinedScore * 1000) / 1000,
        });
      }
    }

    scoredMatches.sort((a, b) => b.score - a.score);
    const topMatches = scoredMatches.slice(0, limit);

    if (topMatches.length === 0) {
      return { contextText: '', matches: [], sourcesCited: [], hasSufficientContext: false };
    }

    const contextText = topMatches
      .map((m, idx) => `[Source ${idx + 1}: ${m.documentTitle}]\n${m.content}`)
      .join('\n\n');

    const sourcesCited = Array.from(
      new Map(
        topMatches.map((m) => [
          m.documentTitle,
          {
            title: m.documentTitle,
            sourceUrl: m.sourceUrl || undefined,
            score: Math.round(m.score * 100) / 100,
          },
        ])
      ).values()
    );

    return {
      contextText,
      matches: topMatches,
      sourcesCited,
      hasSufficientContext: true,
    };
  }

  /**
   * Deletes a document and all related chunks strictly scoped to the authorized tenant.
   */
  static async deleteDocument(
    userId: string,
    documentId: string,
    organizationId?: string | null
  ): Promise<boolean> {
    const validOrg = isValidUuid(organizationId);
    const doc = this.inMemoryDocs.get(documentId);
    if (doc) {
      const allowedInMemory = validOrg
        ? doc.organizationId === organizationId
        : doc.userId === userId && (!organizationId || doc.organizationId === organizationId);
      if (!allowedInMemory) return false;
      this.inMemoryDocs.delete(documentId);
    }

    const sxieOrgId = validOrg ? organizationId : doc?.organizationId || userId;
    if (sxieOrgId) {
      KnowledgeConflictDetector.removeDocumentFacts(sxieOrgId, documentId);
      KnowledgeGraphService.invalidateOrRemoveDocumentGraph(sxieOrgId, documentId, 'delete');
    }

    try {
      const client = typeof window === 'undefined' ? supabaseAdmin : supabase;
      const baseDelete = client.from('knowledge_documents').delete().eq('id', documentId);
      if (validOrg) {
        await baseDelete.eq('organization_id', organizationId);
      } else if (organizationId === null) {
        await baseDelete.eq('user_id', userId).is('organization_id', null);
      } else {
        await baseDelete.eq('user_id', userId);
      }
    } catch {
      // Ignored in offline mode
    }

    return true;
  }

  static async reindexDocument(userId: string, documentId: string): Promise<boolean> {
    const doc = this.inMemoryDocs.get(documentId);
    if (!doc || doc.userId !== userId) return false;

    doc.chunks = this.splitText(doc.content);
    return true;
  }
}
