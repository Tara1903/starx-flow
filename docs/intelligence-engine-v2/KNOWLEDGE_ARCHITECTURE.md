# Knowledge Architecture 2.0 (Ingestion, Graph & Hybrid Retrieval)

## Implemented publication path

Uploads to a selected workspace are written to the existing document and chunk tables. The authorized admin can save a hidden draft or publish immediately. Publication can explicitly replace an active source. The predecessor is archived, the replacement receives its next version and one outbox event is committed with the change. Request IDs deduplicate matching creation attempts. Publication retries reuse the original event and reject a changed predecessor. Archival keeps historical content and blocks it from both search paths.

Staff-only sources are visible in the authenticated staff search and excluded from the customer retrieval pipeline. Explicit internal markers make the full source staff-only. The worker projects source IDs, version, document revision relationships and deterministic facts with canonical source provenance. Different values for the same fact key produce review candidates between active sources. Staff search can request supporting facts and conflict markers. Historical backfill, conflict approval and graph/vector ranking remain open.

## 1. Ingestion Pipeline (`KnowledgeIngestionPipeline`)
- **Stage 1 (Validation & Security):** Strict size limit (`10 MB` file, `2 MB` HTML/text), SSRF validation (`DocumentParser.isPrivateOrReservedHost`), untrusted instruction sanitization, SHA-256 `content_hash` computation.
- **Stage 2 (Change & Conflict Detection):** Skip unchanged re-ingestion when `content_hash` matches active document; detect price/hours/policy numerical contradictions against authoritative `business_receptionist_profiles` and active KB chunks -> record into `workspace_knowledge_conflicts` for owner review rather than overwriting live pricing.
- **Stage 3 (Structured Fact & Entity Extraction):** Extract typed business facts (services, durations, prices, policies, FAQ pairs, staff/locations) and register normalized `kg_entities` + `kg_edges` with source provenance (`documentId`, `version`, `extractedAt`).
- **Stage 4 (Resumable Chunking & Indexing):** Deterministic overlapping semantic chunks (`800` chars / `120` overlap); generate embeddings in bounded batches (`<=12` sync inline, remaining queued onto durable job worker when live embedding quota permits), plus PostgreSQL `simple` GIN FTS indexing.

## 2. Hybrid Retrieval Pipeline (`HybridRetrievalEngine`)
1. Detect query intent (e.g., `pricing`, `booking`, `policy`, `support`, `relationship`) and named entities.
2. Enforce tenant filter (`organization_id`, `user_id`) and exclude archived/superseded/sensitive-waiver docs.
3. Run parallel eligible lookups:
   - Authoritative structured records (`BusinessProfileService` services/hours/policies, Meta catalog)
   - Relational Knowledge Graph (`GraphService.traverse` depth `<= 2`)
   - Postgres FTS (`search_knowledge_chunks_fts`) + lexical/vector similarity ranking (`recency + authority + cosine/BM25-lite + graph proximity`).
4. Deduplicate overlapping chunks, flag unresolved conflicts (`hasConflict: true`), cap evidence payload to context token budget, and explicitly return `hasSufficientContext: false` when confidence is below threshold rather than hallucinating.
