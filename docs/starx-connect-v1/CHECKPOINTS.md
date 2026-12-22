# StarX Connect V1 — Checkpoints

| Checkpoint | Branch | Commit / Deployment | Notes |
|---|---|---|---|
| Baseline | `origin/main` | `e1e2d90` / `dpl_EjgpNCuxSV3E9mRJuojV2AJRuuuS` | Phase 4 live prod (ledger `74`, `/api/mcp` `503`). |
| `M00–M02` Planning | `feat/starx-connect-v1` | `68c59eb` | `23` planning docs. |
| `M03–M25` Implementation | `feat/starx-connect-v1` | `122f723` | Local implementation (`9.0/10`). |
| `M26` Hardening | `feat/starx-connect-v1` | `76d226f` | Strict MCP schema, discovery `503`, `v2` guest cookies, `marketplace.json`, live PGlite E2E (`9.3/10`). |
| `M27` Production Fix 1 | `main` | `9181348` | Preserve existing `v1` cookies signed with `WEB_CHAT_SESSION_SECRET` during `v2` upgrade. |
| `M27` Production Fix 2 | `main` | `b267a09` | Fail closed on malformed rate-limit RPC payload (fixed CI `test-orchestrator-usage.ts`). |
| **`M27` Live Prod Release** | **`main`** | **`5b620fc` / `dpl_9kWfi2wGiwvr5M9SH2oZvLAm1fQF`** | `.vercelignore` `/docs/` fix, GHA `51130719828` green, ledger `74 → 77`, dual-gate verified, Connect live, hosted E2E `M27_E2E_EXIT=0`, kill switch `1,281ms`. Honest live score: **`9.3/10`**. |
