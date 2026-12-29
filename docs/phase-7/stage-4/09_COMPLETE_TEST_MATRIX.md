# StarX Flow Phase 7, Stage 4 — Complete Test Matrix

| Suite | Scope | Status Target |
|---|---|---|
| KMP `:shared:desktopTest` / `:design-system:desktopTest` / `:design-system:testDebugUnitTest` | Common/desktop/Android unit & token/cooldown checks | `PASS — LOCAL ONLY` |
| Rust `cargo test` + `test-stage3-rust-bench.ts` + edge-case parity | `cosineTopK` binary f32, near-ties, duplicates, zeros, NaN/Inf, Unicode, large docs | `PASS — LOCAL ONLY` |
| PG `17.12` scale benchmark (`test-stage4-db-scale.ts`) | Warm-vs-warm `EXPLAIN ANALYZE` (`10k` leads, `2k` approvals, `200` devices) | `PASS — LOCAL ONLY` |
| Multi-process durable step-up replay test (`test-stage4-step-up-multiprocess.ts`) | 2 separate Node processes racing same `jti` on real PG `17.12` | `PASS — LOCAL ONLY` |
| Stage 2.6 security matrix + real pipeline (`129` migs) | Attestation, revocation, Class C `428`, Class D `403`, emergency pause | `PASS — LOCAL ONLY` |
| Web release gates (`lint`, `typecheck`, `test:seo`, `test:integrity`, `test:security`, `test:schema`, `build`, `test:seo:build`, `scan:secrets`) | Full Next.js repo gates | `PASS — LOCAL ONLY` |
| Android `apksigner` / `aapt2` + Windows `StarXFlow.exe` check | Signing validity, ABI, min/target SDK, manifest, `jdk.unsupported` | `PASS — LOCAL ONLY` |
| Samsung S22 / TCL Android 11 TV | Physical device runtime | `BLOCKED — EXTERNAL DEPENDENCY` (until owner connects) |
| Apple `#4,#5,#7,#11,#13` | macOS/Xcode build & Metal | `BLOCKED — EXTERNAL DEPENDENCY` |
