# StarX Connect V1 — Implementation Plan & Milestone DAG (M00–M27)

**Current Position:** `M00–M02` complete — **STOPPED awaiting founder approval before `M03`**.

```mermaid
flowchart LR
    M00["M00-M02 Plan (DONE)"] --> M03["M03 MCP Server"]
    M00 --> M04["M04 OAuth 2.1"]
    M04 --> M05["M05 Consent & 12-Way AuthZ"]
    M03 --> M06["M06 Tool Catalog (58)"]
    M05 --> M07["M07 Gateway Adapter"]
    M06 --> M07
    M07 --> M08["M08 Developer REST v1"]
    M07 --> M09["M09 Agentic Onboarding"]
    M07 --> M10["M10 Full Capability Catalog"]
    M08 --> M11["M11 Developer SDK"]
    M08 --> M12["M12 Widget Hardening"]
    M06 --> M13["M13 MCP Apps UI"]
    M10 --> M14["M14-M19 Host Packages"]
    M13 --> M14
    M11 --> M14
    M12 --> M15["M15-M19 Coding Agents"]
    M05 --> M20["M20 /dashboard/connect"]
    M05 --> M21["M21 /command/connect"]
    M14 --> M22["M22 /docs/connect & llms.txt"]
    M22 --> M23["M23 Marketplace Assets"]
    M20 --> M24["M24 Hardening"]
    M21 --> M24
    M23 --> M24
    M24 --> M25["M25 Local E2E & Playwright"]
    M25 --> M26["M26 Founder M26 Release Gate"]
    M26 --> M27["M27 Prod Deploy & Verification"]
```

## Milestone Grouping & Estimated Workload

| Batch | Milestones | Key Deliverables | Est. Effort |
|---|---|---|---|
| **Batch 0 (Now)** | `M00–M02` | Repo audit, official platform research, architecture, 23 docs, `execution-state.json` | Complete |
| **Batch 1 — Protocol & Auth Core** | `M03–M05` | 3 additive SQL migrations (`74→77` local PGlite), `WebStandardStreamableHTTPServerTransport` `/api/mcp` (flag-gated `503`), OAuth 2.1 + PKCE `S256` + CIMD/DCR + RT rotation + revoke, `/oauth/consent` UI, 12-way authZ, `proxy.ts` | ~1.5–2 dev-days |
| **Batch 2 — Capabilities, REST & Onboarding** | `M06–M10` | `toolCatalog.ts` (`58` tools), `gatewayAdapter.ts`, `actorType` extension, `/api/developer/v1/*`, OpenAPI 3.1 generator, `/api/onboarding/*`, `connect_trial_ledger`, fix `GET /api/settings/profile` bug | ~2–2.5 dev-days |
| **Batch 3 — SDK, Widget & Interactive UI** | `M11–M13` | `packages/developer-sdk` (`@starx-flow/sdk` + examples), widget origin CORS + DB rate limit + `guestSession` secret fix + validator, `packages/connect-ui` (`ui://starx-flow/*` sandboxed HTML + text fallback) | ~1.5 dev-days |
| **Batch 4 — Host Packages & Compatibility** | `M14–M19` | `plugins/{shared,openai,antigravity,claude,vscode,cursor,windsurf}/`, `SKILL.md` skills, `server.json`, generic interop MCP client test harness, `agy plugin validate --strict` | ~1.5 dev-days |
| **Batch 5 — Customer, Command, Docs & Assets** | `M20–M23` | `/dashboard/connect`, `/command/connect`, Command mobile/sidebar nav links, `/docs/connect`, `/support`, `llms.txt` + `sitemap.ts`, PNG icons (`128/256/512/1024px`), marketplace reviewer kits | ~1.5–2 dev-days |
| **Batch 6 — Hardening & Local Acceptance** | `M24–M25` | 60-scenario suite (`A01`–`A60`), 10 business flows, performance benchmarks (`<=100ms` auth/route p95, `<=250ms` discovery p95), secret scan, `npm audit`, full CI suite, 8+ authenticated Playwright PNGs | ~1–1.5 dev-days |
| **Batch 7 — Release Gate & Prod** | `M26–M27` | Exact SHA-256 preflight, stop for founder approval → transactional migrations (`74→77`), clean Push-Protection-safe merge, GHA release, flag-controlled `/api/mcp` activation, hosted acceptance, approved submissions | ~0.5 dev-day (+ external reviews) |

**Total Estimated Engineering Effort (M03–M25):** ~9–11 focused autonomous implementation days equivalent (executed autonomously once M00–M02 approved, stopping cleanly at M26 release gate and external portal actions!).
