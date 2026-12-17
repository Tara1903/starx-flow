# StarX Intelligence Engine 3.0 — Architectural Decision Log

| Date | Decision | Rationale |
|---|---|---|
| 2026-12-17 | Branch `integration/sxie-v3-wave1` from `feat/intelligence-engine-v2` (`ce16332`) instead of merging directly on `main` or creating worktrees | Satisfies single-repo rule and leaves `feat/intelligence-engine-v2` (`ce16332`) and `feat/unified-spatial-design-system` (`9b7c5c1`) strictly untouched for recovery |
| 2026-12-17 | Retain PostgreSQL PL/pgSQL RPCs, RLS policies, and `tsv` GIN FTS inside Supabase PostgreSQL rather than rewriting transactional locks in Rust | Zero-spend constraint, proven atomic `FOR UPDATE SKIP LOCKED` + lease fencing, and strict workspace RLS boundary preservation |
| 2026-12-17 | Inspect `20261217020000` un-ordered `LIMIT 160` CTE in Phase 2 before freezing reference retrieval semantics | Early inspection revealed un-ordered `LIMIT 160` can truncate newly inserted tail chunks on broad queries matching >160 chunks |
| 2026-12-17 | Execute Phases 0–4 locally first and treat system toolchain (`rustc`/`msvc`/`rust-anything`) + standalone `postgres` installs as explicit owner authorization gates | Follows strict Phase 2 & Phase 4 rules ("Obtain owner authorization before installing unapproved system-wide toolchains or third-party executables") |
| 2026-12-17 | Build the Windows addon with the MSVC ABI and a user-local LLVM linker | The Visual Studio installer required elevation and was blocked by policy. Native compilation and Node loading were verified using Microsoft CRT and SDK libraries |
| 2026-12-17 | Reserve governed action execution in the database before dispatch | Independent Node processes could otherwise dispatch the same action before the durable ledger recorded a result |
| 2026-12-17 | Keep TypeScript as the production default | Golden parity passed. Local latency and deployment measurements still leave the native enablement gate open |
