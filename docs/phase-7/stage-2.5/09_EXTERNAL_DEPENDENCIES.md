# StarX Flow Phase 7, Stage 2.5 — External Dependencies & Honest Blockers

| Dependency | Status | Impact & Exact Action Required |
|---|---|---|
| **macOS + Xcode host (Apple `#4,#5,#7,#11,#13`)** | **Externally blocked** | `mobile/apple/` stays `Source-ready only — no macOS/Xcode host`. Requires Apple hardware to compile, test Metal shaders, sign, and submit. (`₹0` policy prohibits paid cloud Mac.) |
| **Live AI Provider Keys in Local Test Env** | **Not exercised locally** | Automated tests use deterministic mock/fake engines & synthetic fixtures; live NVIDIA (`NVIDIA_API_KEY`) / Gemini (`GEMINI_API_KEY`) production calls require authorized runtime env keys. Never claim mock tests prove live LLM accuracy. |
| **Text-to-Speech (TTS) Provider** | **Missing / Blocked** | Zero TTS engine exists in `src/lib/`. Voice output remains fail-closed `Not enabled` until founder approves a zero/low-cost TTS provider. |
| **File / Image Malware-Scan Upload Pipeline** | **Blocked** | Safe quarantine/AV scan & signed storage lifecycle not provisioned; attachments remain fail-closed `Not enabled`. |
| **Meta Embedded Signup Configuration ID** | **Pending Meta/Owner Config** | `META_EMBEDDED_SIGNUP_ENABLED` stays disabled (`11/11` live perms & `4/4` webhooks remain approved & active). |
| **Meta 7-Day `HUMAN_AGENT` Reply Tag** | **Pending Separate Meta Review** | `NEXT_PUBLIC_META_HUMAN_AGENT_ENABLED` stays disabled; 24h care window remains enforced. |
| **Live Authorized Meta Test Account** | **Pending Owner Account** | Live end-to-end WhatsApp/IG/Messenger customer delivery is NOT claimed from webhook health alone. |
| **Rust `starx-sxie-wave1` `.node` Binary** | **Unbuilt in Worktree** | Crate source complete in `crates/sxie-wave1/`; production/dev runtime safely falls back to TypeScript (`SXIE_NATIVE_MODE=typescript`). |
| **pgvector HNSW/IVFFlat Index Migration** | **Deferred to Stage 3** | `knowledge_chunks.embedding` is `jsonb` (JS cosine over `<=120` chunks + FTS GIN). |
| **Step-Up OTP/Biometric Token for Class C Approvals** | **Follow-up Hardening** | S2.5 adds `expires_at` (`409`) check & human-only enforcement; cryptographic step-up token awaits dedicated UX/security approval. |
| **Mobile App Check Coverage (8/11 routes)** | **Partial** | Enabled on 3/11 `/api/mobile/v1/**` notification routes; expanding requires Play Integrity/App Attest prod verification across all targets. |
| **Physical Hardware (Tablet, Foldable, TV, Wear, Linux, Chromebook)** | **Pending Owner Hardware** | Tested via desktop CPU/GPU + Android AVD + `wm size/density` sims + APK builds. |
