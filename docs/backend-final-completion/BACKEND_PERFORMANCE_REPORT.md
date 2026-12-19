# Backend Performance Report

**Environments Measured:**
1. Local Windows x64 (`Node v26.4.0`, Standalone `PostgreSQL 17.12` on `127.0.0.1:55437`)
2. Local `WSL StarX-SXIE-Verify` (`Node v24.14.0`, `crates/sxie-wave1` Linux x64 `.node` addon)
3. PGlite 9,600-chunk synthetic index benchmark (`test-sxie-performance-bench.ts`)

## 1. Separated Latency Breakdown

| Subsystem / Operation | Cold Measurement | Warm p50 | Warm p95 / Max | Source Benchmark |
|---|---|---|---|---|
| PostgreSQL `17.12` TCP Round-Trip | `142.034 ms` | `0.781 ms` | `1.648 ms` | `pg-perf-probe.mjs` |
| TS Deterministic Fact Extraction | `5.475 ms` | `0.057 ms` | `0.243 ms` | `pg-perf-probe.mjs` |
| Staff Grounded Search (`9,600` chunks) | `35.772 ms` | `8.081 ms` | `22.772 ms` (`98.8 QPS`) | `test-sxie-performance-bench.ts` |
| Customer Grounded Search (`9,600` chunks) | `32.283 ms` | `7.938 ms` | `28.224 ms` (`89.8 QPS`) | `test-sxie-performance-bench.ts` |
| Legacy FTS Baseline (`9,600` chunks) | — | `8.899 ms` | `21.365 ms` (`100 QPS`) | `test-sxie-performance-bench.ts` |
| Context Compression (`2,610 -> 145` tokens) | — | `0.278 ms` (avg) | — | `test-sxie-performance-bench.ts` |
| Forward SQL Migration Replay (`13` migrations) | `20.771 ms` (latest) | `466.9 ms` total | — | `test-sxie-postgres-tcp.mjs` |
| Rust Wave-1 Addon Load & Parity (`317` cases) | `120.97 ms` (load) | — | `0` mismatches | `test-sxie-native-parity.ts` |
| Workflow Turn Compute (TypeScript) | — | `20,500 us` CPU/turn | `7072.67 ms` (incl. sim) | `test-sxie-workflow-performance.ts` |
| Workflow Turn Compute (Rust Wave-1) | — | `14,156.25 us` CPU/turn | `7068.39 ms` (incl. sim) | `test-sxie-workflow-performance.ts` |
| Live NVIDIA NIM External Call | — | `807–1434 ms` | `< 3500 ms` timeout | `live-ai-eval.ts` |

## 2. Production Cold-Path Notes
- Vercel Function cold/warm synthetic API timings on `https://starx-flow.runs-on.dev/` are recorded in `PRODUCTION_VERIFICATION_REPORT.md` after Phase 15 rollout.

## Final Phase 1 exact TCP retrieval experiment — checkpoint c0b3a88

9,600 synthetic chunks; identical ordered-result comparisons and authenticated independent PostgreSQL 17.12 TCP measurements. Earlier baseline 250 samples p95 staff 6.925 ms, customer 7.886 ms, legacy 6.420 ms. Broad plan scanned 9,599 candidates, hash joined documents (5.821 ms execution). Rank-before-projection paired 250 samples p95 staff 5.914→4.869 ms, customer 6.884→5.358, legacy 5.399→4.620. Paired 500 samples staff 6.168→5.280, customer 7.953→6.120, legacy 6.288→5.555; legacy p99 worsened 7.478→8.265, so legacy SQL was retained. Exact migration candidate 500 samples p95 staff 10.984, customer 11.365, legacy 11.973; p99 15.661/16.490/15.585 ms, reflecting variable host conditions. 218 ordered-result comparisons and 9/9 retrieval scenarios preserved. Mandatory 5 ms p95 gate FAIL; no stretch target or hosted latency claim, no correctness weakened. Controlled repeat planned after other local tests finish.

