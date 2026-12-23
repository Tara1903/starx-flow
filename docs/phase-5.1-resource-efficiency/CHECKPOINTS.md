# Checkpoints — Phase 5.1

| Checkpoint | Date (UTC) | Branch | Base / Commit | Hosted Ledger | Description |
|---|---|---|---|---|---|
| `P5-PROD` | `2026-12-22` | `main` | `5b620fce003f9ff8025da722b8d91c918fb3c3b0` | `77` (`20261223030000`) | Active production deployment `dpl_9kWfi2wGiwvr5M9SH2oZvLAm1fQF` (Phase 5 Connect V1 live, `M27_E2E_EXIT=0`, honest score `9.3/10`). |
| `P5-DOCS` | `2026-12-22` | `feat/starx-connect-v1` | `7c94e0a` | `77` | Phase 5 M27 closeout documentation checkpoint (preserved untouched). |
| `P51-M02-SNAP` | `2026-12-23T10:13:04Z` | `feat/phase-5.1-resource-efficiency` | read-only snapshot | `77` | Bounded read-only PG 17.6 baseline (`phase51-readonly-baseline.json`, `phase51-readonly-detail.json`). Zero prod mutations. |
| `P51-M00-M02` | `2026-12-23` | `feat/phase-5.1-resource-efficiency` | *Current commit (docs only)* | `77` | Complete 23-doc planning package + `execution-state.json` checkpoint. Halted at M00 owner approval gate. Zero `src/` or `supabase/migrations/` edits. |

## Immutable Prior Recovery References
- Pre-Connect rollback branch: `rollback/pre-connect-v1` (`e1e2d909a007600ecbc2a50576f816026b3e1300`)
- Pre-Connect Vercel deployment: `dpl_EjgpNCuxSV3E9mRJuojV2AJRuuuS`
