# Rust Offload Strategy (M04)

Existing crate: `crates/sxie-wave1` (`starx-sxie-wave1`, Rust edition `2024`, `napi` v3 / `node-api` 4).
Toolchains reused from `C:/Users/taras/AppData/Local/StarX-SXIE-v3`: `rustc 1.100.1`, `cargo 1.100.1`, MSVC SDK (`win32-x64-msvc`), `xwin` (`linux-x64-gnu` cross-target), WSL2 `StarX-SXIE-Verify`.

Exposed engines in `crates/sxie-wave1/src/lib.rs`:
1. `knowledge-guards` (`slug`, `content_hash`, `is_sensitive`) — **ideal bounded candidate for unchanged-doc hash dedupe & ingestion guard!**
2. `facts` (structured fact & entity extraction)
3. `context` (budgeted context compression)
4. `cognitive` (request assessment)
5. `decision` (policy evaluation)
6. `forecast` / `utilization` (bounded time-series forecasting)

Selection rule (strictly evidence-driven):
- Compare **PostgreSQL vs TypeScript vs Rust** on identical bounded payloads, measuring DB ops, DB bytes read/written, temp bytes, WAL bytes, network transfer, RSS/heap, CPU time, JSON/napi serialization overhead, cold-start load time, and end-to-end latency.
- Keep **TypeScript fallback** always intact.
- Promote **Rust as default only** when total system resource consumption shows a meaningful net win (never force Rust over efficient indexed SQL or faster JS).
- Validate Vercel Linux x64 artifact packaging via `next.config.js` `outputFileTracingIncludes` and `scripts/sxie-native-artifact.mjs`.
