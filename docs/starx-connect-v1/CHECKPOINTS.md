# StarX Connect V1 — Checkpoints

| Checkpoint | Branch | Commit / State | Notes |
|---|---|---|---|
| Baseline | `origin/main` | `e1e2d909a007600ecbc2a50576f816026b3e1300` | Phase 4 live production (`dpl_EjgpNCuxSV3E9mRJuojV2AJRuuuS`, ledger `74`, `/api/mcp` `503`). |
| `M00–M02` Planning | `feat/starx-connect-v1` | `68c59eb` | `23` planning docs, read-only hosted check, `0` npm vulns. |
| `M03–M25` Implementation | `feat/starx-connect-v1` | `122f723` | Initial implementation + offline/UI verification (`9.0/10`). |
| `M26` Hardening Pass | `feat/starx-connect-v1` | *this commit* | Strict MCP SDK schema fix, `.well-known/*` `503` discovery consistency, bounded `v1 → v2` web chat guest transition, `marketplace.json` tracked (`34/34`), SDK `.tgz` live consumer test, exact `117` migration SHA-256 lock, full live PGlite PostgREST HTTP OAuth/MCP/`S1`–`S10`/auth-UI/perf/kill-switch E2E (`40.99ms`). Honest pre-activation score: **`9.3/10` (`93.3%`)**. **STOPPED awaiting M26 founder release authorization.** |
