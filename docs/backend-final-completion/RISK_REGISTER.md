# Risk Register (Closed Status)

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
