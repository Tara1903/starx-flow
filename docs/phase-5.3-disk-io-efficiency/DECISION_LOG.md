# Decision Log — Phase 5.3

- **D-5301 — Reuse existing toolchains:** Use `C:/Users/taras/AppData/Local/StarX-SXIE-v3` (PG 17.12, `rustc`/`cargo` 1.100.1, MSVC SDK, `xwin`, WSL2 `StarX-SXIE-Verify`). Zero installs, `₹0` spend.
- **D-5302 — Separate §1 closure from Phase 5.3 savings:** Commit Section 1 fixes (`enforceEntitlement` invalid-UUID, IG `secondaryAccountIds` + Messenger ambiguity, `connected_channels` dual-write stop + additive column `20261225030000`, Meta App Review doc update) as their own recoverable baseline checkpoint before applying Phase 5.3 optimizations.
- **D-5303 — Stop customer `connected_channels` dual-writes (preserve `INTERNAL_PLATFORM_ORG_ID`):** Zero customer runtime readers remain; `admin/support` and `adminStore` only monitor platform support (`INTERNAL_PLATFORM_ORG_ID`). Eliminates cross-workspace clobber + 1 redundant DB write/WAL per customer channel mutation.
- **D-5304 — Predicate-gate idle Tier B timers rather than removing 1-minute Tier A gate:** Keeps urgent jobs/outbox/CMS sub-minute responsive while slashing completely-idle dispatches from `~96/day` to `~1–4/day`.
- **D-5305 — Rust promotion strictly evidence-gated:** Promote `crates/sxie-wave1` engines only when total system cost (DB + net + RAM + CPU + serialization) beats TS and PG; always retain TS fallback.
- **D-5306 — No speculative `connected_channels` / index drops or global `work_mem` raises:** Preserve backward compatibility, uniqueness, RLS, and durability; document drop candidates strictly for owner review.
