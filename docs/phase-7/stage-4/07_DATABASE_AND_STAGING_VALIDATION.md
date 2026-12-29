# StarX Flow Phase 7, Stage 4 — Database & Staging Validation Record

- **Local PG `17.12` Replay:** `129` additive migrations replayed cleanly on isolated loopback PostgreSQL `17.12` (`127.0.0.1:55437`). Zero production or hosted staging DB mutations occurred.
- **Stage 4 Migration (`supabase/migrations/20261229010000_phase7_stage4_durable_step_up.sql`):**
  - `public.autopilot_step_up_grants` (`UNIQUE(proof_id)`, RLS ON, `service_role` only, `42501` denied to `PUBLIC`/`anon`/`authenticated`).
  - `public.consume_autopilot_step_up_receipt(...)`: `SECURITY DEFINER`, `SET search_path = ''`, schema-qualified `pg_catalog.*`, explicit `IS NULL` rejection, `IS DISTINCT FROM` on all 6 binding fields, `FOR UPDATE` + `AND consumed_at IS NULL`.
  - `public.verify_and_consume_step_up_otp(...)`: `SECURITY DEFINER`, `SET search_path = ''`, `service_role` only, constant-time hash verify strictly matching `metadata.scope = 'class_c_step_up'`, `approval_id`, `organization_id` (zero `generateLink` side effect).
- **Scale Benchmark (`docs/phase-7/evidence/stage-4/db-scale-warm-comparison.json`):** `VACUUM ANALYZE`, 10 tenants, `10,000` leads, `2,000` approvals, `200` devices (`indexBuildMs = 61.27ms`). `Q2` `1.603 → 0.043ms`, `Q4` `0.235 → 0.145ms`, `Q5` `0.053 → 0.040ms` (`Index Only Scan`), `Q6` `0.323 → 0.295ms` (`Index Only Scan`). Note: `Q4` still picked existing `idx_autopilot_approvals_pending` at `200` pending rows; `5,000` knowledge chunks & insert overhead were NOT benchmarked locally.
- **Hosted Staging Pending:** Applying `20261228180000_phase7_stage3_perf_indexes.sql`, `20261229010000_phase7_stage4_durable_step_up.sql`, and `docs/phase-7/stage-3/pgvector_migration_blueprint.sql` (`HNSW m=16, ef_construction=64`) requires explicit owner authorization.
