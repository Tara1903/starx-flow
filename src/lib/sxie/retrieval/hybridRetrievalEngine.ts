import { MultiTenantRAG, type RetrievalResult } from '@/lib/rag/multiTenantRAG';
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
 * Multi-signal Hybrid Retrieval Engine merging lexical/vector RAG, knowledge graph
 * neighborhood expansion, active conflict detection, sensitive-waiver filtering,
 * and evidence-threshold abstention.
 */
export class HybridRetrievalEngine {
  static async retrieve(options: HybridRetrievalOptions): Promise<HybridRetrievalResult> {
    const audience = options.audience ?? 'customer';
    const tenantKey = options.tenantKey || options.organizationId;
    const minScore = options.minScore ?? 0.25;

    const [baseRag, graphResult, openConflicts] = await Promise.all([
      MultiTenantRAG.retrieveContext({
        userId: tenantKey,
        organizationId: options.organizationId,
        query: options.query,
        limit: (options.limit ?? 4) + 3,
        minScore,
      }),
      KnowledgeGraphService.traverseNeighborhood({
        organizationId: options.organizationId,
        query: options.query,
        maxDepth: 2,
        maxNodes: 12,
      }),
      KnowledgeConflictDetector.listOpenConflicts(options.organizationId),
    ]);

    let excludedSensitiveCount = 0;
    let excludedNonActiveCount = 0;

    const filteredMatches = baseRag.matches.filter((match) => {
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
    });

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
        ? Math.min(1, Math.round((topScore + (hasGraphEvidence ? 0.1 : 0)) * 1000) / 1000)
        : hasGraphEvidence
          ? 0.45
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

    const chunkContext = finalMatches
      .map((m, idx) => `[Source ${idx + 1}: ${m.documentTitle}]\n${m.content}`)
      .join('\n\n');

    const graphContext =
      graphResult.summaryLines.length > 0
        ? `[Knowledge Graph Relations]\n${graphResult.summaryLines.join('\n')}`
        : '';

    const conflictWarning =
      relevantConflicts.length > 0
        ? `[KNOWLEDGE CONFLICT NOTICE]\n${relevantConflicts.map((c) => c.summary).join('\n')}`
        : '';

    const contextText = [chunkContext, graphContext, conflictWarning]
      .filter(Boolean)
      .join('\n\n');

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
}
