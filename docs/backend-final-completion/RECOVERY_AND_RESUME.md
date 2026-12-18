# Recovery and Resume Protocol

1. **Active Workspace:** `c:\Web Apps\starx-flow`
2. **Active Branch:** `feat/backend-final-completion` (in sync with `main` at `409c845`, runtime code `c10ea16`, promoted production `dpl_4fo9e9iffpQNKEexzXNRj28JgRai` / `53fid52fu`)
3. **Canonical Production:** `https://starx-flow.runs-on.dev/` (verified live; Supabase project `iotuxpcqewdzvqzncpad` at `47` migration ledger entries, `0` critical Advisor errors)
4. **Owner-Confirmed Local Environment State (`.env.local`):**
   - `GEMINI_API_KEY` updated in `.env.local` (`len: 53`; beware `.env` still has older `39`-char `AIza` key, so always load `.env.local` with override precedence over `.env`).
   - `CREEM_API_KEY` updated locally (`creem_live`, `len: 28`); Vercel production live key preserved unchanged.
   - `CREEM_TEST_API_KEY` added locally (`creem_test_`, `len: 33`, absent on Vercel); beware `CREEM_MODE="luve"` typo in `.env.local`.
   - Google Calendar & Microsoft Outlook existing owner connections visually verified as `Verified` in dashboard — **do NOT disconnect or overwrite existing `connected_accounts` rows**.
   - Supabase HIBP Leaked Password Protection declined (paid Pro+ tier); compensating controls documented in `src/lib/auth/passwordStrength.ts`.
5. **Local Services Required for Testing:**
   - Standalone PostgreSQL `17.12-4` at `127.0.0.1:55437` (`%LOCALAPPDATA%\StarX-SXIE-v3\pgdata`).
   - Native Wave-1 toolchain under `%LOCALAPPDATA%\StarX-SXIE-v3` (`rustc 1.100.1`, `xwin`, `wsl-linux`).
6. **Queued Next Phase (Await Consolidated Final Verification Prompt — Do NOT Start Command 2.0):**
   - Run live Gemini verification with `.env.local` `GEMINI_API_KEY` override & `CREEM_TEST_API_KEY` test-mode lifecycle tests.
   - Separate customer workspace integrations from platform admin diagnostics (`Resend`, `NVIDIA`, `Gemini`, `FCM`, `Creem`), and split connectivity vs provider authorization vs operational readiness statuses.
   - Upgrade `.github/workflows/vercel-deploy.yml` into an automated gated CI/CD production deploy/promote workflow.
   - Keep `docs/audit/` untouched; preserve existing unrelated user workspace edits.
