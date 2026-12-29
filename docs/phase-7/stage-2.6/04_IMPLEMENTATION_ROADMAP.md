# StarX Flow Phase 7, Stage 2.6 — Implementation Roadmap

| Milestone | Scope | Verification |
|---|---|---|
| **S2.6-00** | Planning, reconciliation, gap register, mobile security matrix | 7 docs in `docs/phase-7/stage-2.6/` |
| **S2.6-01** | Platform-aware mobile route security helper across all 11 `/api/mobile/v1/**` routes + Class C step-up receipt verifier + fail-closed attachment quarantine helper | TS unit & route negative tests |
| **S2.6-02** | Audit & wire honest native voice/speech capability interface (Android `SpeechRecognizer`/`TextToSpeech` check; zero unverified upload bypass) | Gradle compile + unit test |
| **S2.6-03** | Targeted UI fixes (`Studio` dock clearance + runtime gating, `KnowledgeScreen` fixture leak removal, `PRISM` state sync, mode contract line, narrow phone `Autopilot` title wrap) | Fresh Windows & Android captures |
| **S2.6-04** | Real **PostgreSQL 17.12** E2E integration suite (`tests/test-stage26-e2e-pg.mjs`) covering **Scenarios A–L**, Class C step-up/approval concurrency, Watch-to-phone handoff, and adversarial matrix (2 synthetic orgs, 127 migrations) | Zero failures, exact SQL assertions & redacted traces |
| **S2.6-05** | Bounded synthetic **live provider verification** (`NVIDIA` & `Gemini`) without leaking keys or touching prod DB | Logged latency/model/grounding/fallback proof (no secrets) |
| **S2.6-06** | Loopback HTTP backend harness for signed-in **Windows Desktop** & **Android AVD** real-runtime captures (non-fixture!) + KMP tests + APK builds | Real API traces, responses, denied refund, persistence |
| **S2.6-07** | Secret scan, independent §18 audit (if quota permits, else honest self-audit), sanitized diff bundle, final ZIP + `MANIFEST.json` + `SHA256SUMS.txt`, local commit | **STOP at Owner Functional Acceptance Gate** |
