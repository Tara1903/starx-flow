# SXIE 2.0 Master Requirements

- **Initiative:** StarX Intelligence Engine 2.0 & Complete Backend Modernization (`feat/intelligence-engine-v2` off `cfac2059efc1db6e0052ca272bb5e06902153918`).
- **Non-Negotiable Platform Constraints:**
  - Keep TypeScript, React, Next.js `16.4.6`, Supabase (PostgreSQL + Auth + Storage + Realtime + Edge Functions), Gemini (`gemini-3.8-flash`, `gemini-embedding-001`), NVIDIA NIM (`nvidia/nemotron-3.5-bolt-e4b`), Resend, Creem, and existing Kotlin Multiplatform/Android contracts.
  - Reject Rust backend rewrites, VPS/Kubernetes, Redis, Kafka, dedicated vector/graph DB SaaS, or unapproved paid AI/infrastructure purchases (`₹0` additional budget).
- **Mandatory Capabilities (Sections 7–36):**
  1. Modular backend boundary separation (`transport/API -> auth -> authorization -> Zod validation -> domain services -> repositories -> external adapters -> event/job bus -> observability`).
  2. Business Knowledge Engine 2.0: typed categories, resumable/chunked ingestion, SSRF/file safety, provenance metadata, version-aware indexing, contradiction/staleness detection.
  3. PostgreSQL Tenant-Isolated Relational Knowledge Graph (`kg_entities`, `kg_edges`) anchored to canonical entities (`organizations`, `leads`, `agents`, `workflows`, `appointments`, `knowledge_documents`).
  4. Hybrid Retrieval Engine: structured SQL + graph traversal + Postgres FTS + dense cosine / pgvector similarity with metadata filtering, deduplication, conflict detection, citation preservation, and explicit insufficient-evidence abstention.
  5. Governed Memory Engine 2.0: working, semantic, episodic, customer, and operational memory with explicit retention/TTL, invalidation, conflict handling, and GDPR export/erasure cascade.
  6. Context Assembly Engine 2.0: dynamic intent-aware loading, priority budget compression, deduplication, and strict separation between Layer 1 instructions and untrusted data.
  7. Cognitive Engine & Model Gateway 2.0: deterministic routing for exact facts (pricing, hours, permissions, availability), unified Gemini/NVIDIA adapter with circuit-breaker health, bounded retries/fallback, and token accounting.
  8. Native Agent Runtime, Decision Engine, Multi-Step Planner & Action Execution Registry (`ActionRegistry` with schema validation, risk classification, idempotency, human approval gates, and immutable audit trail).
  9. Durable Event Outbox & Background Execution (`workspace_events`, enhanced `receptionist_jobs`, exponential backoff + jitter + dead-letter queue + lease recovery + bounded execution).
  10. Controlled Learning Engine & Intelligent Onboarding (owner-reviewed improvement proposals, gap auto-detection, website/catalog drafting without fabricating prices).
  11. Proactive & Predictive Intelligence (`workspace_insights` deduplicated detectors + statistical moving-average/seasonal/utilization forecasters with sample-size gates).
  12. Complete Security, Tenant Isolation, GDPR Erasure, Multiplatform Sync Contracts (`/api/sync/*` / cursor/tombstones / standardized error+correlation envelopes), and Observability.
