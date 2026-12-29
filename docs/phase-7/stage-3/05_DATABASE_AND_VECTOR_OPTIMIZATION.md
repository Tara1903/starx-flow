# StarX Flow Phase 7, Stage 3 — Database & Vector Search Optimization (Verified Results)

## 1. Local PG 17.12 `EXPLAIN ANALYZE` Before vs After (`127` → `128` Migrations)
Corpus: `2,000` knowledge chunks, `1,000` leads, `1,000` AI traces, `200` approvals, `20` native device sessions (2 synthetic orgs, zero prod DB access).

| Query | Baseline Plan & Exec | Post-Index Plan & Exec | Buffer Hits (Before → After) | Honest Assessment |
|---|---|---|---:|---|
| `Q1_knowledge_fts_org` | `Function Scan` (`2.018ms`) | `Function Scan` (`0.375ms`) | `24 → 24` | Warm cache accounts for latency drop; same plan |
| **`Q2_leads_recent_org`** | **`Seq Scan + Sort` (`0.762ms`)** | **`Index Scan idx_leads_org_created_desc` (`0.023ms`)** | **`26 → 5` (`5.2×` fewer!)** | **Real structural win (`33×` faster exec, zero sort)** |
| `Q3_traces_recent_org` | `Index Scan idx_ai_traces_org_created` (`0.172ms`) | `Index Scan idx_ai_traces_org_created` (`0.025ms`) | `5 → 5` | Already optimal; warm cache |
| `Q4_approvals_pending_org` | `Seq Scan + Sort` (`0.356ms`) | `Seq Scan + Sort` (`0.152ms`) | `8 → 8` | Partial index created; 200-row table fits in tiny pages (engages at scale) |
| `Q5_device_revocation_lookup` | `Seq Scan` (`0.068ms`) | `Seq Scan` (`0.011ms`) | `1 → 1` | Covering index created; 20-row table = 1 page (engages at scale) |
| `Q6_leads_status_count_org` | `Aggregate / Seq Scan` (`0.627ms`) | `Aggregate / Seq Scan` (`0.141ms`) | `26 → 26` | Index created; 50% selectivity per org on 1,000 rows |

- **Security Regression on 128 Migrations:** `tests/test-stage26-real-pipeline-pg.ts` → **`6/6` PASS** (`0` DB mutations on unauthorized/paused writes, `428 STEP_UP_REQUIRED`, `403 PROHIBITED_CLASS_D`, concurrent race `1/2`).
- **Additive Migration File:** `supabase/migrations/20261228180000_phase7_stage3_perf_indexes.sql` (`IF NOT EXISTS`, RLS untouched, local tested only).

## 2. `pgvector` Evaluation & Local Limitation
- Verified **both** Windows PG `17.12` and WSL2 `StarX-SXIE-Verify` lack `pgvector` (`pgvectorAvailable: false`), and host has no `gcc`/`cl.exe` compiler for building `pgvector` from source.
- Ready-to-apply additive dual-column transition blueprint documented in [pgvector_migration_blueprint.sql](file:///C:/Web%20Apps/starx-flow-phase7/docs/phase-7/stage-3/pgvector_migration_blueprint.sql) (`vector(768)`, `HNSW m=16, ef_construction=64`, hybrid RLS + FTS RRF, zero downtime rollback).
- Interim acceleration delivered via Rust binary `cosineTopK` (`3.77 ms` p50 vs `12.09 ms` TS at `10,000 × 768` vectors, `1.000` recall parity).
