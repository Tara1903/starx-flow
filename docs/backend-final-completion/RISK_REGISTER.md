# Risk Register (Closed Status)

## Current reopened risks

- Shared-parent over-admission: locally mitigated with transactional account-level locking and a genuine TCP race regression. Production remains on the older release.
- Provider outcome reconciliation: open. The new immutable debit is atomic with admission, but reserved, released and uncertain state reconciliation is incomplete.
- Scheduler delivery: open. Database HTTP timeouts coexist with Vercel 200 responses in aggregate logs. Individual correlation and stage duration evidence are required before changing deadlines.
- Creem: open. Test checkout pending and genuine test-mode webhook lifecycle unverified; automated tool review blocked an isolated listener setup before execution.
- Deployment: open. Candidate has not been promoted; no verified complete production acceptance score.

| ID | Risk | Final Status | Resolution / Mitigation |
|---|---|---|---|
| R1 | Wave-1 Rust parity divergence | Mitigated | Parity reference unchanged (`crates/sxie-wave1`, TypeScript remains default runtime) |
| R2 | Direct production migration failure | Mitigated | No destructive migrations; all `87` migrations replay cleanly (`test-migration-replay.mjs`) |
| R3 | Free-tier AI rate limit / retired model failures | **Resolved** | Added `RESILIENT_GEMINI_FALLBACK_MODEL = 'gemini-flash-lite-latest'` + `getGeminiModelCandidates()` with automatic `404`/`503` retry (`src/lib/ai/geminiModels.ts`, `provider.ts`, `modelGateway.ts`) |
| R4 | Hosted schema cache / deploy lag | **Resolved** | Explicit `vercel deploy --prod` + `vercel promote` + live smoke checks against `/api/health` |
| R5 | Protected `docs/audit/` modification | Mitigated | `docs/audit/` kept untouched; changes staged selectively |
| R6 | Production customer / test data pollution | **Resolved** | Preserved owner `215ae89e-...` calendar connections and reviewer org `16d2ff94-...`; live email sent only to `delivered@resend.dev`; `[STARX TEST]` calendar events deleted immediately |
| R7 | Platform vs customer integration leak & overloaded status enum | **Resolved** | Separated `getWorkspaceHealth` (9 customer capabilities, 7 status dimensions) from `getPlatformInfrastructureHealth` (8 admin items behind `/api/admin/integrations/health` `401`/`403`) |
| R8 | `.env` vs `.env.local` & `CREEM_MODE="luve"` silent misconfig | **Resolved** | Fixed `.env.local` typo; `resolveCreemConfig()` fails closed with `500 CREEM_INVALID_MODE` (`test-backend-commercial-multiworkspace-rbac.ts`) |
| R9 | Repeated manual Vercel promotions | **Mitigated (Awaiting GH Secrets)** | Diagnosed manual promotion requirement & added `vercel deploy --prebuilt --prod` + `vercel promote` in `.github/workflows/vercel-deploy.yml`; awaits owner populating GitHub `VERCEL_*` secrets |
| R10 | Supabase Hobby tier lacks HIBP leaked-password checks | Accepted Limitation | Owner declined paid Pro+ upgrade; compensating complexity + passkeys + 8-char OTP + `validateStrongPassword` active and verified (explicitly distinct from HIBP) |

## Current Phase 1 open risks (c0b3a88)

- Critical: standalone CRM AI enrichment and restricted voice-note transcription have unresolved credit-treatment policy; no new fees or policy imposed.
- High: hosted scheduler 30s timeout remains unresolved at hosted proof level; dispatch correlation and constrained work were implemented and validated locally, but repeated real hosted execution is outstanding.
- High: genuine linked Creem checkout pending; signed synthetic lifecycle coverage does not establish provider delivery.
- High: exact 9,600-chunk retrieval 5 ms p95 mandatory target remains failed under repeated TCP measurements. No correctness tradeoff or release exception was made.
- Release: all forward migrations and candidate changes remain local until mandatory release conditions are met. No product launch acceptance or score is asserted.


## Final candidate risk update — f403834

- Commercial: previous two standalone path accounting gaps now governed using bundled receipts and existing charging treatment; voice usage is recorded once transactionally on a successful transcript. A new AI-credit charging rule would require owner authorization. Crash after successful inference but before storing the message can leave a staff-review attachment instead of a transcript; duplicate provider execution is fenced. No duplicate transcript data is retained in accounting storage.
- Retrieval: final candidate 8.868/9.744 ms p95 staff/customer at 9,600 chunks versus 5 ms mandatory threshold. Bounded exact optimization and index experiment completed, owner exception pending.
- Billing: genuine Creem test checkout pending with no webhook events. Add-on live activation remains restricted.
- Scheduler: new local correlated receipt and bounded processing passed; latest production scheduler invocation 50498270001 still timed out, actual cause needs candidate hosted correlation.
- Deployment: no release while mandatory gates open; historical hosted identity preserved and nine forward migrations not yet applied.


## Updated risk decisions

Genuine sandbox checkout and verified lifecycle receipts resolved, canceled subscription access defect repaired and tested. Remaining sandbox lifecycle operations requiring elapsed time or unavailable catalog are explicitly separate from synthetic tests. Owner approved temporary 10 ms p95 staff/customer, met in latest exact run. The 5 ms target stays future optimization; no further Phase 1 retrieval experiments. Hosted scheduler and release execution still outstanding; verified read-only preflight complete.

## Final active risks — 2026-12-20

- NVIDIA external inference unavailable. Catalog responds, but repeated hosted and direct generation times exceeded bounded deadlines. Gemini fallback is confirmed live. Uncertain NVIDIA attempts retain durable receipts and settle conservatively. No blind replay.
- Hosted scheduler tail reached about 25s server work and signed client ~26s. All sampled correlated requests completed, but continued production observation matters as tenant/work volume changes.
- Current hosted deterministic compute p50 801 ms/p95 1069 ms on 25 requests, slower than preceding candidate's 701/759. Bounded observations; provider path significantly slower if NVIDIA times out.
- Unattributed legacy execution logs lack durable workspace IDs and cannot be exported safely through a workspace. Scoped workflow-linked exports now pass. Existing source data preserved.
- Historical Google/Outlook/Resend provider round trips retained, separate ongoing Meta approval, physical mobile/iOS and real settlement gates. Additional backup/staging waived by owner. No aggregate 9.7 rating while provider acceptance remains blocked.

## Targeted NVIDIA model risk resolved

Bolt remains inactive due to the demonstrated upstream failure. Lightning now verified in hosted application, direct SSE and structured capability, native tool lookup and actual scheduled Fleet with provider-reported usage. Existing fallback and commercial constraints retained. Replacement production key valid as shown by actual HTTP 200. Previous current NVIDIA availability risk is resolved for the selected model. Historical public launch dependencies, retrieval future 5 ms budget and bounded scheduler/capacity limitations remain accurately classified.
