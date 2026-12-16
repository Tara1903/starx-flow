# Protected Systems Boundary Matrix

Zero modifications are permitted in the following protected systems during this integration:

| System | Protected Paths | Isolation Mechanism Verified |
|---|---|---|
| Authentication & Passkeys | `src/app/{login,signup,forgot-password,reset-password,auth}/`, `src/lib/auth/`, `src/store/authStore.ts` | Zero files modified in redesign (`git status` empty); `ClientShell` disables `DemoScope` and `attachAdaptiveRootSync` outside `isPublicMarketing`; `Navbar` uses non-enhanced mode on `/login` & `/signup` |
| Authenticated Console & Internal Routes | `src/app/{dashboard,setup,admin,book,intake,pay}/`, `src/screens/`, `src/store/` | Zero files modified in redesign; CSS global selectors scoped via `html:has(.bp-home)` / `html:has(.cm-home)` and `.sx-public-shell` / `.bp-page` (`[data-surface="light"]` further tightened in Phase 5) |
| Post-Quantum Cryptography (Phases 1–3) | `src/lib/crypto/{pqcAgility.ts,keyRegistry.ts,hybridAuth.ts}`, `src/app/api/cron/process-jobs/route.ts`, `.github/workflows/cron-process-jobs.yml`, `tests/test-post-quantum-hybrid-auth.ts` | Preserved verbatim from `main` (`1429071`) |
| Billing, Creem, Usage & Webhooks | `src/lib/billing/`, `src/app/api/billing/`, `tests/{commercial-architecture.test.mjs,test-billing-entitlements.ts,test-creem-webhooks-and-lifecycle.ts}` | Preserved including uncommitted commercial test enhancements in `C:\Web Apps\starx-flow` |
| Backend APIs, Supabase & Migrations | `src/app/api/`, `supabase/migrations/`, `src/middleware.ts` | Zero redesign changes touch API routes, RLS, or migrations |
| Android / KMP Mobile App | `mobile/` | Untouched by redesign |
| Immutable Audit Baseline | `docs/audit/` | Preserved untracked on disk (`58cc08a` baseline per `AGENTS.md`) |
