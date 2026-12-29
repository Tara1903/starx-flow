# StarX Flow Phase 7, Stage 3 — Rust & SXIE Intelligence Optimization (Verified Results)

## 1. Fresh Same-Host Benchmark (`node v26.4.0`, `win32-x64`, `rustc 1.100.1`, `rust-lld`)
- **Addon Built:** `starx-sxie-stage3.win32-x64-msvc.node` (`3,593,728 B`, `coldLoadMs = 6.347 ms`)
- **Rust Unit Tests:** `2/2` PASS (`vector::tests::ranks_exact_cosine_neighbors_and_handles_zero_vectors`, `rejects_mismatched_dimensions`)
- **Cross-Language Parity:** `3/3` PASS (`0` mismatches; exact top-10 index & cosine score `< 1e-4` tolerance)
- **Raw Evidence:** `docs/phase-7/evidence/stage-3/after/rust-ts-after.json`

| Benchmark Case | Pure TS `p50` | Rust N-API `p50` | TS `ops/s` | Rust `ops/s` | Speedup & Decision |
|---|---:|---:|---:|---:|---|
| `small_facts` (213 B) | `0.0158 ms` | `0.0178 ms` | `40,087` | `34,742` | **Keep TS** (JSON crossing loses) |
| `large_facts_17kb` | `2.8059 ms` | **`0.2039 ms`** | `409` | **`4,602`** | **Rust `13.8×` faster p50 / `11.3×` ops/s** |
| `budgeted_context` | **`0.0131 ms`** | `0.0226 ms` | **`71,868`** | `42,055` | **Keep TS** (`1.73×` faster) |
| `cognitive` | **`0.0010 ms`** | `0.0165 ms` | **`678,150`** | `55,897` | **Keep TS** (`16.5×` faster) |
| `decision` | **`0.0003 ms`** | `0.0095 ms` | **`2,134,016`** | `102,185` | **Keep TS** (`31.7×` faster) |
| `forecast` | **`0.0014 ms`** | `0.0049 ms` | **`566,636`** | `187,723` | **Keep TS** (`3.5×` faster) |
| **`cosine_top10_1000x768`** | `2.0562 ms` (`p95 2.52`) | **`0.7815 ms` (`p95 0.84`)** | `483` | **`1,466`** | **Rust binary `f32` `2.63×` faster p50 / `3.04×` ops/s** |
| **`cosine_top10_10000x768`** | `12.0938 ms` (`p95 21.21`) | **`3.7729 ms` (`p95 4.38`)** | `71` | **`257`** | **Rust binary `f32` `3.21×` faster p50 / `4.84×` p95** |

*(Note: External LLM inference remains `~1,700–2,500 ms` [Stage 2.6 Gemini/NVIDIA probes], so internal SXIE orchestration `< 4 ms` is already `< 0.25%` of total turn latency — confirming external provider streaming and retrieval quality dominate end-to-end UX.)*

## 2. Key Engineering Insight
- Keep **pure TypeScript** for small JSON engines (`small_facts`, `context`, `cognitive`, `decision`, `forecast`).
- Use **Rust N-API** specifically for:
  1. Large document fact extraction (`large_facts_17kb`, `13.8×` faster warm p50).
  2. Zero-JSON binary `Buffer`/`Float32Array` batch cosine similarity Top-K ranking (`crates/sxie-wave1/src/vector.rs`, 4-lane unrolled auto-vectorizable loops, `3.21×` faster p50 & `4.84×` faster p95 at `10k × 768`, exact `1.000` recall parity).
