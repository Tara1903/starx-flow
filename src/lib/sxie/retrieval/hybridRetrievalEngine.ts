import { MultiTenantRAG, type RetrievalResult } from '@/lib/rag/multiTenantRAG';
import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import type { KnowledgeConflictRecord } from '@/lib/sxie/types';
import { KnowledgeConflictDetector } from '@/lib/sxie/knowledge/conflictDetector';
import { isSensitiveInternalContent } from '@/lib/sxie/knowledge/factExtractor';
import { KnowledgeVersioningService } from '@/lib/sxie/knowledge/versioningService';
import { KnowledgeGraphService } from '@/lib/sxie/graph/knowledgeGraphService';

export interface HybridRetrievalOptions {
  organizationId: string;
  tenantKey?: string;
  query: string;
  limit?: number;
  minScore?: number;
  audience?: 'customer' | 'staff';
  skipEmbeddings?: boolean;
  persistedLexicalOnly?: boolean;
  maxContextChars?: number;
}

export interface HybridRetrievalResult extends RetrievalResult {
  graphFacts: string[];
  openConflicts: KnowledgeConflictRecord[];
  excludedSensitiveCount: number;
  excludedNonActiveCount: number;
  shouldAbstain: boolean;
  abstentionReason?: string;
  evidenceConfidence: number;
}

/**
 * Multi-signal Hybrid Retrieval Engine merging semantic/FTS/keyword RAG,
 * Postgres grounded customer search RPC, knowledge graph neighborhood expansion,
 * active conflict detection, sensitive/staff filtering, and evidence abstention.
 */
export class HybridRetrievalEngine {
  static async retrieve(options: HybridRetrievalOptions): Promise<HybridRetrievalResult> {
    const audience = options.audience ?? 'customer';
    const tenantKey = options.tenantKey || options.organizationId;
    const minScore = options.minScore ?? 0.25;
    const maxContextChars = Math.max(800, options.maxContextChars ?? 3200);

    const dbCustomerGroundedTask =
      audience === 'customer' && isSupabaseAdminConfigured
        ? this.queryCustomerGroundedRpcBestEffort(options.organizationId, options.query, options.limit ?? 6)
        : Promise.resolve([]);

    const [baseRag, dbCustomerMatches, graphResult, openConflicts] = await Promise.all([
      MultiTenantRAG.retrieveContext({
        userId: tenantKey,
        organizationId: options.organizationId,
        query: options.query,
        limit: (options.limit ?? 4) + 4,
        minScore,
        persistedLexicalOnly: Boolean(options.persistedLexicalOnly),
      }),
      dbCustomerGroundedTask,
      KnowledgeGraphService.traverseNeighborhood({
        organizationId: options.organizationId,
        query: options.query,
        audience,
        maxDepth: 2,
        maxNodes: 14,
      }),
      KnowledgeConflictDetector.listOpenConflicts(options.organizationId),
    ]);

    let excludedSensitiveCount = 0;
    let excludedNonActiveCount = 0;

    // Deduplicate + merge DB grounded matches and in-memory / vector-FTS matches
    const mergedByChunkKey = new Map<
      string,
      (typeof baseRag.matches)[number] & { authorityBoost: number; hasDbConflict?: boolean }
    >();

    for (const m of baseRag.matches) {
      mergedByChunkKey.set(`${m.documentId}:${m.chunkId}`, { ...m, authorityBoost: 0 });
    }
    for (const dbMatch of dbCustomerMatches) {
      const key = `${dbMatch.documentId}:${dbMatch.chunkId}`;
      const existing = mergedByChunkKey.get(key);
      if (!existing) {
        mergedByChunkKey.set(key, {
          ...dbMatch,
          authorityBoost: 0.08,
        });
      } else {
        existing.score = Math.max(existing.score, dbMatch.score);
        existing.authorityBoost = 0.08;
        existing.hasDbConflict = dbMatch.hasDbConflict;
      }
    }

    const filteredMatches = Array.from(mergedByChunkKey.values())
      .filter((match) => {
        const version = KnowledgeVersioningService.getVersionRecord(
          options.organizationId,
          match.documentId
        );
        if (version && (version.sourceStatus === 'draft' || version.sourceStatus === 'archived')) {
          excludedNonActiveCount += 1;
          return false;
        }
        if (audience === 'customer' && isSensitiveInternalContent(match.content, match.documentTitle)) {
          excludedSensitiveCount += 1;
          return false;
        }
        return true;
      })
      .map((match) => {
        const version = KnowledgeVersioningService.getVersionRecord(
          options.organizationId,
          match.documentId
        );
        const freshnessPenalty =
          version && KnowledgeVersioningService.isDocumentStale(version) ? -0.12 : 0.04;
        const graphBoost = graphResult.entities.some(
          (e) => e.canonicalId === match.documentId || e.provenance?.documentId === match.documentId
        )
          ? 0.08
          : 0;
        const boosted = Math.max(
          0,
          Math.min(1, Math.round((match.score + match.authorityBoost + freshnessPenalty + graphBoost) * 1000) / 1000)
        );
        return { ...match, score: boosted };
      })
      .sort((a, b) => b.score - a.score);

    const limit = Math.max(1, options.limit ?? 4);
    const finalMatches = filteredMatches.slice(0, limit);

    const queryTokens = options.query
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length >= 3);

    const relevantConflicts = openConflicts.filter((conflict) => {
      const hay = `${conflict.factKey} ${conflict.summary}`.toLowerCase();
      return queryTokens.some((tok) => hay.includes(tok));
    });

    const topScore = finalMatches[0]?.score ?? 0;
    const hasGraphEvidence = graphResult.summaryLines.length > 0;
    const evidenceConfidence =
      finalMatches.length > 0
        ? Math.min(1, Math.round((topScore + (hasGraphEvidence ? 0.08 : 0)) * 1000) / 1000)
        : hasGraphEvidence
          ? 0.48
          : 0;

    let shouldAbstain = false;
    let abstentionReason: string | undefined;

    if (relevantConflicts.some((c) => c.severity === 'high')) {
      shouldAbstain = true;
      abstentionReason = `Conflicting workspace knowledge detected for ${relevantConflicts[0].factKey}; human owner verification required before stating exact policy/price/hours.`;
    } else if (finalMatches.length === 0 && !hasGraphEvidence) {
      shouldAbstain = true;
      abstentionReason =
        excludedSensitiveCount > 0 || excludedNonActiveCount > 0
          ? 'Matching internal or unpublished knowledge is excluded for customer responses.'
          : 'No verified workspace knowledge matched the inquiry with sufficient confidence.';
    }

    // Enforce hard context budget (deduplicated chunks + graph relations + conflict notice)
    const parts: string[] = [];
    let usedChars = 0;
    for (let i = 0; i < finalMatches.length; i++) {
      const m = finalMatches[i];
      const block = `[Source ${i + 1}: ${m.documentTitle}]\n${m.content}`;
      if (usedChars + block.length > maxContextChars && i > 0) break;
      parts.push(block.slice(0, maxContextChars - usedChars));
      usedChars += block.length;
    }

    if (graphResult.summaryLines.length > 0 && usedChars < maxContextChars - 200) {
      const graphBlock = `[Knowledge Graph Relations]\n${graphResult.summaryLines.slice(0, 8).join('\n')}`;
      parts.push(graphBlock.slice(0, maxContextChars - usedChars));
      usedChars += graphBlock.length;
    }

    if (relevantConflicts.length > 0) {
      parts.push(`[KNOWLEDGE CONFLICT NOTICE]\n${relevantConflicts.map((c) => c.summary).join('\n')}`);
    }

    const contextText = parts.filter(Boolean).join('\n\n');

    const sourcesCited = Array.from(
      new Map(
        finalMatches.map((m) => [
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
      matches: finalMatches,
      sourcesCited,
      hasSufficientContext: !shouldAbstain && (finalMatches.length > 0 || hasGraphEvidence),
      graphFacts: graphResult.summaryLines,
      openConflicts: relevantConflicts,
      excludedSensitiveCount,
      excludedNonActiveCount,
      shouldAbstain,
      abstentionReason,
      evidenceConfidence,
    };
  }

  private static async queryCustomerGroundedRpcBestEffort(
    organizationId: string,
    query: string,
    limit: number
  ) {
    try {
      const { data, error } = await supabaseAdmin.rpc('sxie_customer_grounded_knowledge', {
        p_organization_id: organizationId,
        p_query: query,
        p_limit: limit,
      });
      if (error || !Array.isArray(data)) return [];
      return data.map((row) => ({
        chunkId: String(row.chunk_id),
        documentId: String(row.document_id),
        documentTitle: String(row.title),
        sourceUrl: row.source_url ? String(row.source_url) : undefined,
        content: String(row.content),
        score: Math.min(1, Number(row.rank || 0.35) + 0.35),
        hasDbConflict: Boolean(row.has_open_conflict),
      }));
    } catch {
      return [];
    }
  }
}
