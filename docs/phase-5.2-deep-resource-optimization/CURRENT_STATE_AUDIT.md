# Production and fixture identity

December 24, 2026 UTC. The canonical alias resolved to Ready production deployment dpl_6RmTuvvxRPNvhjvbKNkkigpxGLRY with hnd1 functions. Phase 5.1 maps it to 0058e54. Deployment metadata did not independently establish the Git SHA. Remote main matched that revision. Supabase CLI confirmed the requested project, Tokyo region and ACTIVE_HEALTHY. The project-specific read-only query returned PostgreSQL 17.6, 80 ledger entries, pg_cron 1.6.4, pg_net 0.20.0 and pg_stat_statements 1.11. The local replay set contains 120 SQL files.

The isolated checkout contained only example environment files. Node 26.4.0, Next 16.4.6, PGlite 0.5.14 and a fresh loopback PostgreSQL 17.12 cluster supplied the fixtures. The hosted queries used read-only transactions and five-second statement and 500 ms lock timeouts. No user data or SQL text was exported. See evidence/observations.json.
