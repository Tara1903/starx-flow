# StarX Flow Phase 7, Stage 4 — Release Readiness Gate

Classifications distinguish **Internally Testable Release Candidate** from **Public Production Release**:
- **Local Engineering Quality:** Assessed independently under §36 (11 weighted dimensions, target `9.70/10`).
- **Hard Gates Required for Public Production Release (NOT yet satisfied locally):**
  1. Production signing certificates (Play App Signing upload key, Windows EV Authenticode, Apple Developer ID).
  2. Hosted staging Supabase migration + `pgvector` HNSW rollout & authenticated E2E.
  3. Physical device verification (Samsung S22, TCL Android 11 TV, tablet/foldable, Wear OS, Linux, Chromebook).
  4. macOS/Xcode compilation, signing, and Metal runtime QA for Apple `#4,#5,#7,#11,#13`.
  5. Provisioned malware scanner (`ClamAV` / cloud AV) before enabling attachments, and TTS provider before enabling speech output.
  6. Formal owner release authorization for merge, push, and production deploy.
