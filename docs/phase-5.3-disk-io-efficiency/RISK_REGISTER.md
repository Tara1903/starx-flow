# Risk Register — Phase 5.3

| ID | Risk | Owner | Mitigation |
|---|---|---|---|
| R-5301 | Original prod temp-IO incident (`6.52–6.65 GiB/day`) unattributed | Provider / Supabase | Keep incident OPEN; do not claim closure from local wins |
| R-5302 | `pg_net` 0.20.0 stats flush bug prevents autovacuum stats | Provider / Supabase | No extension table mutations; await supported upgrade path |
| R-5303 | Idle-gated `sxieSweep` / `autopilot` misses an active org | App | Check real tables (`EXISTS` predicates) + preserve hourly/6h safety tick + unit/PG17 tests |
| R-5304 | Unchanged-doc SHA-256 skip leaks existence across tenants | App | Strictly filter by caller `organization_id` (zero cross-tenant dedupe) |
| R-5305 | Native Rust addon unavailable/crashes in Vercel serverless | App | Always catch & fall back to TS; trace `.node` via `next.config.js`; test `linux-x64-gnu` |
| R-5306 | Additive indexes slow writes more than they speed reads | App | Measure read + write/WAL cost in PG17 before keeping any index |
| R-5307 | Local Windows NTFS laptop benchmarks mislead Nano capacity | Measurement | Clearly label simulated workspaces & keep hosted/provider scores separate |
| R-5308 | Meta production onboarding / Advanced Access / webhooks unverified | External / Owner | Document truthfully; do not regenerate tokens or alter live Meta configs |
