# StarX Flow Phase 7, Stage 3 — Release Blockers Register

These items remain **OPEN** until genuinely resolved in future authorized stages. None may be faked, bypassed, or marked complete via mocks:

1. **Customer WebAuthn / passkey / verified OTP step-up enrollment UI:** Class C (`class_c_approval`) actions intentionally fail closed with `428 STEP_UP_REQUIRED` until enrolled.
2. **Durable distributed step-up `jti` replay store:** Current in-process replay guard (`consumedStepUpJtis`) blocks single-instance replay; multi-instance production needs a PostgreSQL/atomic RPC ledger table.
3. **Real authenticated native device enrollment & hosted E2E verification:** Requires hosted staging Supabase + real signed client sessions.
4. **Malware / AV scanner availability:** Attachments remain fail-closed (`SCANNER_UNAVAILABLE`) until ClamAV or cloud AV is provisioned (₹0 spend blocks paid scanners).
5. **TTS voice provider availability:** Speech output remains honestly gated `Not enabled`.
6. **Hosted staging integration verification & `pgvector` activation:** Production/staging Supabase changes require explicit owner authorization.
7. **Physical hardware QA:** Android phone/tablet/foldable, Wear OS, Android TV, Chromebook, Linux GUI, and battery draw require physical hardware.
8. **Apple toolchain verification (`#4, #5, #7, #11, #13`):** **`Source-ready only — no macOS/Xcode host`** — cannot compile, sign, or measure Metal performance on Windows.
9. **Full web release gates (`npm ci`, `npm run lint`, `npm run test:seo`, `npm run test:integrity`, `npm run build`):** Mandatory before any merge into `main` / web production deployment.
10. **Dual SQLite driver consolidation (Room + SQLDelight):** Tracked as post-Stage-3 migration ADR (`18.29 MiB` on Desktop).
