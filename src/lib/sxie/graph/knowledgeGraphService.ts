import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import type {
  KnowledgeEdge,
  KnowledgeEntity,
  KnowledgeEntityType,
  KnowledgeRelationType,
} from '@/lib/sxie/types';
import {
  extractStructuredFacts,
  isSensitiveInternalContent,
  normalizeSlug,
} from '@/lib/sxie/knowledge/factExtractor';

export interface GraphTraversalResult {
  entities: KnowledgeEntity[];
  edges: KnowledgeEdge[];
  summaryLines: string[];
}

/**
 * Tenant-isolated relational Business Knowledge Graph backed by `kg_entities` and `kg_edges`.
 * Supports canonical business references (without duplicating CRM state), temporal validity,
 * duplicate entity resolution, permission-aware bounded BFS traversal, and source invalidation/cleanup.
 */
export class KnowledgeGraphService {
  private static entitiesByOrg = new Map<string, Map<string, KnowledgeEntity>>();
  private static edgesByOrg = new Map<string, KnowledgeEdge[]>();

  static clearMemoryForTests(organizationId?: string): void {
    if (organizationId) {
      this.entitiesByOrg.delete(organizationId);
      this.edgesByOrg.delete(organizationId);
      return;
    }
    this.entitiesByOrg.clear();
    this.edgesByOrg.clear();
  }

  static async upsertEntity(input: {
    organizationId: string;
    entityType: KnowledgeEntityType;
    name: string;
    slug?: string;
    canonicalId?: string | null;
    canonicalTable?: string | null;
    attributes?: Record<string, unknown>;
    provenance?: Record<string, unknown>;
    validTo?: string | null;
  }): Promise<KnowledgeEntity> {
    const slug = normalizeSlug(input.slug || input.name) || 'entity';
    const now = new Date().toISOString();
    let orgEntities = this.entitiesByOrg.get(input.organizationId);
    if (!orgEntities) {
      orgEntities = new Map<string, KnowledgeEntity>();
      this.entitiesByOrg.set(input.organizationId, orgEntities);
    }

    const existing = Array.from(orgEntities.values()).find((e) => {
      if (input.canonicalId && e.canonicalId === input.canonicalId && e.entityType === input.entityType) {
        return true;
      }
      return e.entityType === input.entityType && e.slug === slug && !e.validTo;
    });

    const entity: KnowledgeEntity = existing
      ? {
          ...existing,
          name: input.name,
          canonicalId: input.canonicalId ?? existing.canonicalId ?? null,
          canonicalTable: input.canonicalTable ?? existing.canonicalTable ?? null,
          attributes: { ...existing.attributes, ...(input.attributes ?? {}) },
          provenance: { ...existing.provenance, ...(input.provenance ?? {}) },
          validTo: input.validTo !== undefined ? input.validTo : existing.validTo ?? null,
          updatedAt: now,
        }
      : {
          id: globalThis.crypto.randomUUID(),
          organizationId: input.organizationId,
          entityType: input.entityType,
          canonicalId: input.canonicalId ?? null,
          canonicalTable: input.canonicalTable ?? null,
          name: input.name,
          slug,
          attributes: input.attributes ?? {},
          provenance: input.provenance ?? {},
          validFrom: now,
          validTo: input.validTo ?? null,
          updatedAt: now,
        };

    orgEntities.set(entity.id, entity);
    void this.persistEntityBestEffort(entity);
    return entity;
  }

  /**
   * Canonical reference helper linking an authoritative CRM/booking/service record
   * into the knowledge graph without duplicating source-of-truth rows.
   */
  static linkCanonicalRecord(input: {
    organizationId: string;
    entityType: KnowledgeEntityType;
    canonicalTable: 'leads' | 'appointments' | 'orders' | 'workflows' | 'agents' | 'knowledge_documents';
    canonicalId: string;
    name: string;
    attributes?: Record<string, unknown>;
  }): Promise<KnowledgeEntity> {
    return this.upsertEntity({
      organizationId: input.organizationId,
      entityType: input.entityType,
      canonicalTable: input.canonicalTable,
      canonicalId: input.canonicalId,
      name: input.name,
      attributes: input.attributes,
      provenance: { authoritativeTable: input.canonicalTable, authoritativeId: input.canonicalId },
    });
  }

  /**
   * Resolves duplicate entities of the same type within one workspace by merging attributes
   * and rewiring active edges onto the surviving primary entity.
   */
  static mergeDuplicateEntities(
    organizationId: string,
    primaryEntityId: string,
    duplicateEntityId: string
  ): KnowledgeEntity | null {
    if (primaryEntityId === duplicateEntityId) return null;
    const orgEntities = this.entitiesByOrg.get(organizationId);
    if (!orgEntities) return null;

    const primary = orgEntities.get(primaryEntityId);
    const duplicate = orgEntities.get(duplicateEntityId);
    if (!primary || !duplicate) return null;

    const now = new Date().toISOString();
    primary.attributes = { ...duplicate.attributes, ...primary.attributes };
    primary.provenance = {
      ...primary.provenance,
      mergedFromIds: [
        ...((Array.isArray(primary.provenance.mergedFromIds) ? primary.provenance.mergedFromIds : []) as string[]),
        duplicateEntityId,
      ],
    };
    primary.updatedAt = now;
    duplicate.validTo = now;
    duplicate.updatedAt = now;

    const edges = this.edgesByOrg.get(organizationId) || [];
    for (const edge of edges) {
      if (!edge.isActive) continue;
      if (edge.fromEntityId === duplicateEntityId) edge.fromEntityId = primaryEntityId;
      if (edge.toEntityId === duplicateEntityId) edge.toEntityId = primaryEntityId;
    }

    return primary;
  }

  static async upsertEdge(input: {
    organizationId: string;
    fromEntityId: string;
    toEntityId: string;
    relationType: KnowledgeRelationType;
    weight?: number;
    metadata?: Record<string, unknown>;
    provenance?: Record<string, unknown>;
  }): Promise<KnowledgeEdge | null> {
    const orgEntities = this.entitiesByOrg.get(input.organizationId);
    // Strict tenant boundary check: both endpoints MUST belong to organizationId
    if (!orgEntities?.has(input.fromEntityId) || !orgEntities.has(input.toEntityId)) {
      return null;
    }

    const edges = this.edgesByOrg.get(input.organizationId) || [];
    const existing = edges.find(
      (e) =>
        e.isActive &&
        e.fromEntityId === input.fromEntityId &&
        e.toEntityId === input.toEntityId &&
        e.relationType === input.relationType
    );

    if (existing) {
      existing.weight = input.weight ?? existing.weight;
      existing.metadata = { ...existing.metadata, ...(input.metadata ?? {}) };
      existing.provenance = { ...existing.provenance, ...(input.provenance ?? {}) };
      return existing;
    }

    const edge: KnowledgeEdge = {
      id: globalThis.crypto.randomUUID(),
      organizationId: input.organizationId,
      fromEntityId: input.fromEntityId,
      toEntityId: input.toEntityId,
      relationType: input.relationType,
      weight: input.weight ?? 1.0,
      metadata: input.metadata ?? {},
      provenance: input.provenance ?? {},
      isActive: true,
      validFrom: new Date().toISOString(),
      validTo: null,
      createdAt: new Date().toISOString(),
    };

    edges.push(edge);
    this.edgesByOrg.set(input.organizationId, edges);
    void this.persistEdgeBestEffort(edge);
    return edge;
  }

  static invalidateDocumentFactKey(
    organizationId: string,
    documentId: string,
    factKey: string,
    conflictId: string
  ): void {
    const orgEntities = this.entitiesByOrg.get(organizationId);
    if (!orgEntities) return;
    const now = new Date().toISOString();
    for (const entity of orgEntities.values()) {
      const fromDoc =
        entity.canonicalId === documentId ||
        entity.provenance.documentId === documentId;
      if (
        fromDoc &&
        (entity.slug.includes(normalizeSlug(factKey)) ||
          entity.name.toLowerCase().includes(factKey.toLowerCase()) ||
          String(entity.attributes?.factKey ?? '') === factKey)
      ) {
        entity.validTo = now;
        entity.provenance = { ...entity.provenance, conflictResolvedId: conflictId };
        entity.updatedAt = now;
      }
    }
  }

  static restoreConflictInvalidatedEntities(organizationId: string, conflictId: string): void {
    const orgEntities = this.entitiesByOrg.get(organizationId);
    if (!orgEntities) return;
    const now = new Date().toISOString();
    for (const entity of orgEntities.values()) {
      if (entity.provenance.conflictResolvedId === conflictId) {
        entity.validTo = null;
        delete entity.provenance.conflictResolvedId;
        entity.updatedAt = now;
      }
    }
  }

  /**
   * Invalidates/cleans up graph nodes & edges derived from a deleted or archived source document.
   */
  static invalidateOrRemoveDocumentGraph(
    organizationId: string,
    documentId: string,
    mode: 'invalidate' | 'delete' = 'delete'
  ): number {
    const orgEntities = this.entitiesByOrg.get(organizationId);
    if (!orgEntities) return 0;

    const now = new Date().toISOString();
    const affectedIds = new Set<string>();

    for (const [id, entity] of orgEntities.entries()) {
      if (
        entity.canonicalId === documentId ||
        entity.provenance.documentId === documentId
      ) {
        affectedIds.add(id);
        if (mode === 'delete') {
          orgEntities.delete(id);
        } else {
          entity.validTo = now;
          entity.updatedAt = now;
        }
      }
    }

    const edges = this.edgesByOrg.get(organizationId) || [];
    const remaining: KnowledgeEdge[] = [];
    for (const edge of edges) {
      const touchesDoc =
        edge.provenance.documentId === documentId ||
        affectedIds.has(edge.fromEntityId) ||
        affectedIds.has(edge.toEntityId);
      if (touchesDoc) {
        if (mode === 'invalidate') {
          edge.isActive = false;
          edge.validTo = now;
          remaining.push(edge);
        }
      } else {
        remaining.push(edge);
      }
    }
    this.edgesByOrg.set(organizationId, remaining);

    return affectedIds.size;
  }

  /**
   * Indexes a workspace knowledge document (and extracted operational facts) into the workspace graph.
   */
  static async indexDocumentIntoGraph(input: {
    organizationId: string;
    documentId: string;
    title: string;
    content: string;
    audience?: 'customer' | 'staff';
    sourceStatus?: 'draft' | 'active' | 'stale' | 'archived';
  }): Promise<{ entityCount: number; edgeCount: number }> {
    const audience =
      input.audience === 'staff' || isSensitiveInternalContent(input.content, input.title)
        ? 'staff'
        : 'customer';
    const isInactive = input.sourceStatus === 'draft' || input.sourceStatus === 'archived';
    const validTo = isInactive ? new Date().toISOString() : null;

    const docEntity = await this.upsertEntity({
      organizationId: input.organizationId,
      entityType: 'document',
      canonicalId: input.documentId,
      canonicalTable: 'knowledge_documents',
      name: input.title,
      attributes: { audience, sourceStatus: input.sourceStatus ?? 'active' },
      provenance: { documentId: input.documentId, audience },
      validTo,
    });

    const { facts, entities } = extractStructuredFacts(input.content, input.title);
    let entityCount = 1;
    let edgeCount = 0;

    for (const fact of facts) {
      const factEntity = await this.upsertEntity({
        organizationId: input.organizationId,
        entityType: 'operational_event',
        name: fact.factKey,
        slug: `${normalizeSlug(input.documentId)}-${normalizeSlug(fact.factKey)}`,
        attributes: {
          factKey: fact.factKey,
          normalizedValue: fact.normalizedValue,
          rawSnippet: fact.rawSnippet,
          audience,
        },
        provenance: { documentId: input.documentId, audience },
        validTo,
      });
      entityCount += 1;
      const edge = await this.upsertEdge({
        organizationId: input.organizationId,
        fromEntityId: factEntity.id,
        toEntityId: docEntity.id,
        relationType: 'supported_by',
        provenance: { documentId: input.documentId, audience },
      });
      if (edge) edgeCount += 1;
    }

    for (const candidate of entities) {
      if (candidate.entityType === 'document') continue;
      const target = await this.upsertEntity({
        organizationId: input.organizationId,
        entityType: candidate.entityType,
        name: candidate.name,
        slug: candidate.slug,
        attributes: { ...candidate.attributes, audience },
        provenance: { documentId: input.documentId, audience },
        validTo,
      });
      entityCount += 1;

      const rel: KnowledgeRelationType =
        candidate.entityType === 'policy'
          ? 'follows_policy'
          : candidate.entityType === 'service'
            ? 'offers_service'
            : 'related_to';
      const edge = await this.upsertEdge({
        organizationId: input.organizationId,
        fromEntityId: docEntity.id,
        toEntityId: target.id,
        relationType: rel,
        provenance: { documentId: input.documentId, audience },
      });
      if (edge) edgeCount += 1;
    }

    return { entityCount, edgeCount };
  }

  /**
   * Permission-aware bounded breadth-first traversal (maxDepth <= 3, maxNodes <= 32)
   * strictly scoped to one organizationId and filtered by audience + temporal validity.
   */
  static async traverseNeighborhood(input: {
    organizationId: string;
    query: string;
    audience?: 'customer' | 'staff';
    includeHistorical?: boolean;
    maxDepth?: number;
    maxNodes?: number;
  }): Promise<GraphTraversalResult> {
    const depthLimit = Math.min(3, Math.max(1, input.maxDepth ?? 2));
    const nodeLimit = Math.min(32, Math.max(1, input.maxNodes ?? 16));
    const audience = input.audience ?? 'customer';

    const orgEntities = this.entitiesByOrg.get(input.organizationId);
    if (!orgEntities || orgEntities.size === 0) {
      return { entities: [], edges: [], summaryLines: [] };
    }

    const isAllowedEntity = (entity: KnowledgeEntity) => {
      if (!input.includeHistorical && entity.validTo) return false;
      if (audience === 'customer') {
        const entityAudience = entity.attributes?.audience ?? entity.provenance?.audience;
        if (entityAudience === 'staff') return false;
        if (entity.entityType === 'customer' || entity.entityType === 'employee') return false;
      }
      return true;
    };

    const STOPWORDS = new Set([
      'the', 'and', 'for', 'are', 'you', 'your', 'what', 'can', 'this', 'that',
      'with', 'how', 'much', 'does', 'have', 'has', 'any', 'from', 'about',
    ]);
    const queryTokens = input.query
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length >= 3 && !STOPWORDS.has(t));

    const seeds: KnowledgeEntity[] = [];
    for (const entity of orgEntities.values()) {
      if (!isAllowedEntity(entity)) continue;
      const hay = `${entity.name} ${entity.slug} ${JSON.stringify(entity.attributes)}`.toLowerCase();
      if (queryTokens.some((tok) => new RegExp(`\\b${tok}`, 'i').test(hay))) {
        seeds.push(entity);
      }
    }
    if (seeds.length === 0) {
      return { entities: [], edges: [], summaryLines: [] };
    }

    const orgEdges = (this.edgesByOrg.get(input.organizationId) || []).filter(
      (e) => e.isActive && (input.includeHistorical || !e.validTo)
    );
    const visited = new Map<string, KnowledgeEntity>();
    const collectedEdges: KnowledgeEdge[] = [];
    const queue: Array<{ id: string; depth: number }> = [];

    for (const seed of seeds.slice(0, 6)) {
      visited.set(seed.id, seed);
      queue.push({ id: seed.id, depth: 0 });
    }

    while (queue.length > 0 && visited.size < nodeLimit) {
      const current = queue.shift()!;
      if (current.depth >= depthLimit) continue;

      for (const edge of orgEdges) {
        if (edge.fromEntityId !== current.id && edge.toEntityId !== current.id) continue;
        const neighborId = edge.fromEntityId === current.id ? edge.toEntityId : edge.fromEntityId;
        const neighbor = orgEntities.get(neighborId);
        if (!neighbor || !isAllowedEntity(neighbor)) continue;

        if (!collectedEdges.some((e) => e.id === edge.id)) {
          collectedEdges.push(edge);
        }
        if (!visited.has(neighborId) && visited.size < nodeLimit) {
          visited.set(neighborId, neighbor);
          queue.push({ id: neighborId, depth: current.depth + 1 });
        }
      }
    }

    const entityList = Array.from(visited.values());
    const summaryLines = entityList.map((entity) => {
      const attrPairs = Object.entries(entity.attributes)
        .filter(([k, value]) => k !== 'audience' && value !== null && value !== undefined && value !== '')
        .slice(0, 4)
        .map(([k, v]) => `${k}=${String(v)}`)
        .join(', ');
      return `[${entity.entityType}] ${entity.name}${attrPairs ? ` (${attrPairs})` : ''}`;
    });

    return {
      entities: entityList,
      edges: collectedEdges,
      summaryLines,
    };
  }

  private static async persistEntityBestEffort(entity: KnowledgeEntity): Promise<void> {
    if (!isSupabaseAdminConfigured) return;
    try {
      await supabaseAdmin.from('kg_entities').upsert({
        id: entity.id,
        organization_id: entity.organizationId,
        entity_type: entity.entityType,
        canonical_id: entity.canonicalId ?? null,
        canonical_table: entity.canonicalTable ?? null,
        name: entity.name,
        slug: entity.slug,
        attributes: entity.attributes,
        provenance: entity.provenance,
        valid_from: entity.validFrom,
        valid_to: entity.validTo ?? null,
        updated_at: entity.updatedAt,
      });
    } catch {
      // Offline / pre-migration safe fallback
    }
  }

  private static async persistEdgeBestEffort(edge: KnowledgeEdge): Promise<void> {
    if (!isSupabaseAdminConfigured) return;
    try {
      await supabaseAdmin.from('kg_edges').upsert({
        id: edge.id,
        organization_id: edge.organizationId,
        from_entity_id: edge.fromEntityId,
        to_entity_id: edge.toEntityId,
        relation_type: edge.relationType,
        weight: edge.weight,
        metadata: edge.metadata,
        provenance: edge.provenance,
        is_active: edge.isActive,
        valid_from: edge.validFrom,
        valid_to: edge.validTo ?? null,
        created_at: edge.createdAt,
      });
    } catch {
      // Offline / pre-migration safe fallback
    }
  }
}
