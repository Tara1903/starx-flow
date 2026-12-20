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


## Controlled repeat and exact final candidate — 2026-12-19

| TCP exact retrieval, 9,600 chunks, 1,000 samples per path | p50 ms | p95 ms | p99 ms | max ms |
|---|---:|---:|---:|---:|
| Earlier quiet staff | 3.142 | 6.432 | 10.034 | 16.361 |
| Earlier quiet customer | 3.029 | 7.150 | 10.563 | 18.571 |
| Earlier quiet legacy | 3.039 | 7.356 | 10.871 | 17.834 |
| Final source staff | 4.400 | 8.868 | 11.164 | 15.041 |
| Final source customer | 4.260 | 9.744 | 12.716 | 16.590 |
| Final source legacy | 4.277 | 10.423 | 12.856 | 16.876 |

Final cold starts staff 18.629 ms, customer 12.920 ms; 0 query errors, context 2610→145 tokens and 0.092 ms assembly. A paired 250-sample `enable_seqscan=off` experiment preserved every field but worsened p95 staff 5.304→7.627 ms, customer 5.949→8.047, legacy 6.266→8.564. The forced-index choice was rejected. Exact final correctness 9/9 passed and candidate retrieval search SQL remains the verified rank-before-projection version. 5 ms is a failed mandatory performance gate. Explicit owner exception required before a release that misses this target. Hosted performance of candidate remains unavailable until gated deployment.


## Owner-approved temporary Phase 1 retrieval exception

Owner explicitly approved temporary maximum **10 ms p95** for both staff/customer exact retrieval under existing benchmark conditions and retained 5 ms as a future optimization target. Latest paired experiment discouraging hash joins preserved exact response for 500 samples per path but p95 staff 9.611→14.318 ms, customer 9.903→15.360, legacy 9.850→15.242, so no planner change was adopted. Subsequent original-plan run staff p95 8.558 ms, customer 9.102 ms, legacy 9.819 ms with zero errors; staff p99 10.657, customer 10.957. Earlier exact correctness 9/9 preserved, SQL unchanged. Gate passes against the owner-approved temporary 10 ms limit. No further retrieval optimization in Phase 1.

## Final production timing receipt — 2026-12-20

Bounded sequential authenticated deterministic compute requests to the same endpoint with the same synthetic input, 25 samples per candidate and 120 ms between requests. Client-observed timing includes network, application authorization, database/API and serialization. No external model inference in this workload.

| Candidate | Samples | p50 ms | p95 ms | p99 ms | max ms |
|---|---:|---:|---:|---:|---:|
| 6710cdf | 25 | 701 | 759 | 836 | 836 |
| 0f08360 final | 25 | 801 | 1069 | 1095 | 1095 |

All fifty requests returned 200. With 25 samples, p99 equals the maximum observed value. Final candidate tail was slower in this bounded observation. No workload-equivalent earlier controlled measurement justifies a broad end-to-end improvement claim, and the legacy 857.8 ms median is historical. The original database-only 9600-chunk p95 remains staff 8.558 ms and customer 9.102 ms under approved temporary 10 ms threshold. Genuine final hosted Gemini price query 10083 ms after NVIDIA timed out, previous candidate 11088 ms. Provider delays and network transport are included and the direct Flash-Lite probe was 662 ms. NVIDIA generation timed out at 25 and 20 seconds on direct probes; catalog HTTP 200 in 246 ms. No aggressive production load test or new spending. Future exact retrieval target 5 ms p95.

## Lightning model recovery performance

Final model-only release f7a52a1 produced actual hosted grounded $25 response in 5610 ms (prior Bolt failure + Gemini fallback route 10083 ms, equivalent price class but only one observation each). NVIDIA provider receipt interval 523 ms, compared to the earlier same route's failed Bolt attempt 3779 ms or 502. Actual native two-step tool route 7005 ms, Gemini structured draft 5682 ms, actual Fleet claimed-to-completion 4396 ms with provider usage 2634 tokens. Local live Gateway structured and bounded reasoning 602/813 ms. Direct replacement-key SSE header first 327 ms, completed 346 ms, four frames and 30 total tokens. Small single-case observations, not percentile or general capacity claims. Exact retrieval temporarily approved p95 limit 10 ms remains unchanged and previously verified staff 8.558/customer 9.102. No additional retrieval optimization or full benchmark cycle.
