# StarX Flow Phase 7, Stage 2.6 — Remaining Owner Actions & External Dependencies

| Item | Status | Exact Action Required |
|---|---|---|
| **Independent Dual-Agent Audit Re-run** | Optional (Quota) | Delegated subagents hit HTTP `429` (`RESOURCE_EXHAUSTED`). Re-run a fresh `research` / `code-reviewer` subagent after quota resets if dual-agent sign-off is required before Stage 3. |
| **Gemini Prompt Tightening (Model Tuning)** | Non-Blocking | `gemini-flash-lite-latest` returned `HTTP 200` (`1,734ms`) and flagged the conflict, whereas raw probe regex checked `[Source 1]` / explicit refusal phrasing. Re-verify system-prompt grounding wording against dedicated non-prod staging workspace. |
| **ClamAV / Cloud Malware Scanner Provisioning** | External / Security | Provision `ATTACHMENT_AV_SCANNER_URL` before enabling file/image chat uploads. Current `src/lib/security/attachmentQuarantine.ts` stays fail-closed (`SCANNER_UNAVAILABLE`, `signedUrl: null`). |
| **WebAuthn / Passkey Step-Up Enrollment UI** | Follow-up | Server-side Class C HMAC step-up verifier (`428`/`403`) is implemented; native biometric/passkey challenge issuance UI requires owner UX sign-off + `APPROVAL_STEP_UP_SECRET` in Vercel Production. |
| **macOS + Xcode Host (Apple `#4,#5,#7,#11,#13`)** | Externally Blocked | Remains `Source-ready only — no macOS/Xcode host` under `₹0` policy. |
| **TTS Provider Selection** | External / Product | No paid cloud TTS configured; voice output remains fail-closed `Not enabled` (local OS TTS optional later). |
| **Meta `Embedded Signup` & 7-Day `HUMAN_AGENT`** | External Meta Config | Remain disabled; `11/11` live perms & `4/4` active webhooks stay preserved. |
| **Physical Hardware Verification** | Pending Hardware | Tablet, foldable, Chromebook, Linux, Wear OS, and Android TV hardware tests pending owner devices. |
| **Stage 3 Scope (DO NOT START YET)** | Gated | Performance tuning, pgvector HNSW migration, Rust `crates/sxie-wave1/` build, and GPU frame pacing await explicit owner sign-off on Stage 2.6. |
