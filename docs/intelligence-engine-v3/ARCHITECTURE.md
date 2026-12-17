# StarX Intelligence Engine 3.0 — System Architecture

```mermaid
flowchart TB
  subgraph Client["1. Presentation Layer (Preserved)"]
    WebUI["Next.js 16 + React 19 (Flagship 3D Public Site + Workspace Dashboard)"]
    KMP["Kotlin Multiplatform Android App (mobile/shared + composeApp)"]
  end

  subgraph Edge["2. Application & Security Boundary (Next.js App Router)"]
    Auth["Supabase Auth + authenticateStaffRequest + resolveValidOrganizationId"]
    Entitlement["enforceEntitlement + UsageService + Creem Webhooks"]
    EngineSwitch["Typed Engine Mode Adapter: typescript | rust | shadow (No duplicate mutations)"]
  end

  subgraph RustCore["3. Wave-1 Embeddable Rust Workspace (crates/ — Pending Toolchain Gate)"]
    Core["starx-intelligence-core (Types, Errors, Limits, SHA-256)"]
    Know["starx-knowledge-engine (factExtractor + pricing/policy normalization)"]
    Ctx["starx-context-engine (contextAssembler2 budget + trust boundaries)"]
    Cog["starx-cognitive-engine (CognitiveEngine deterministic classifier + security)"]
    Dec["starx-decision-engine (DecisionEngine risk tiers & default-deny)"]
    Pred["starx-predictive-engine (PredictiveEngine estimators & min-sample guards)"]
    Bind["starx-intelligence-bindings (N-API / wasm-bindgen adapters) + starx-intelligence-contracts"]
  end

  subgraph DB["4. Authoritative Persistence Layer (Supabase PostgreSQL 17.6)"]
    PG["Transactional Tables + RLS + PQC Service Keys"]
    FTS["knowledge_chunks.tsv GIN + sxie_search_workspace_knowledge + sxie_customer_grounded_knowledge"]
    Outbox["workspace_event_outbox + FOR UPDATE SKIP LOCKED + Lease Fencing"]
    Graph["kg_entities + kg_edges + sxie_memories + workspace_knowledge_conflicts"]
  end

  WebUI --> Auth
  KMP --> Auth
  Auth --> Entitlement
  Entitlement --> EngineSwitch
  EngineSwitch -->|"authoritative reference / fallback"| PG
  EngineSwitch -.->|"Wave 1 N-API / WASM (shadow & opt-in rust)"| Bind
  Bind --> Core & Know & Ctx & Cog & Dec & Pred
  EngineSwitch --> FTS & Outbox & Graph
```

## Architectural Design Principles
1. **PostgreSQL Remains Transactional Authority:** All locking (`sxie_claim_events`, `sxie_settle_event`, `admit_workspace_ai_turn`, `record_usage_event`), RLS workspace isolation, and cascade GDPR deletes stay inside PostgreSQL RPCs and schema constraints.
2. **Domain Logic Separated from Bindings:** Wave-1 Rust crates contain zero N-API, WASM, HTTP, or SQL dependencies; platform wrappers sit strictly inside `starx-intelligence-bindings`.
3. **Mutating Side-Effect Safety:** `shadow` mode compares pure deterministic outputs without invoking duplicate writes or model/webhook calls; Rust failures on mutating paths never replay side effects that already committed.
