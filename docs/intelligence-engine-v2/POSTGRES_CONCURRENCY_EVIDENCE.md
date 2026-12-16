# PostgreSQL Concurrency, Process Crash & Durability Evidence

## 1. Local Tooling Inventory & Verification Boundaries
- Checked Windows host binaries directly: `psql`, `postgres`, `docker` are **MISSING** (`supabase` CLI v3.0.0-beta.12 and `node` v26.4.0 present).
- Therefore:
  - **Independent multi-connection TCP PostgreSQL server contention & distributed lock scheduling** (`postgres.exe` / hosted Postgres 17.6 cluster): **UNVERIFIED locally** until pre-release staging rehearsal.
  - **Single-host PGlite SQL locking (`FOR UPDATE SKIP LOCKED`, `pg_try_advisory_xact_lock`), expired-lease recovery, concurrent replay race, AND real OS process termination crash recovery across persisted disk PGlite**: **PASS**.

## 2. Executed Concurrency & Crash Suites
1. **[test-sxie-concurrency.ts](file:///c:/Web%20Apps/starx-flow/tests/test-sxie-concurrency.ts) (`PASS`):**
   - 3 concurrent `sxie_claim_events` calls across 6 queued events + 2 Org B events -> strictly 6 disjoint claims for Org A, zero cross-tenant leakage.
   - Expired lease fencing: stale crashed worker lease token returns `NULL` on `sxie_settle_event`; healthy worker re-claims increment `attempts: 2` and completes.
   - Backoff & DLQ: failed settle reschedules `next_attempt_at` exponentially; exhausted `attempts >= max_attempts` transitions to `dead_letter`.
   - Active-lease cancellation guard: `sxie_cancel_outbox_event` rejects active `processing` events (`55000`), allows `dead_letter`/`pending`.
   - Concurrent `sxie_replay_knowledge_publication` race (`adminA` + `adminA2`): exactly 1 succeeds, second rejected cleanly.
   - `ActionRegistry` side-effect idempotency & external uncertainty: repeated identical `bookAppointment` executes external mutation once (`sideEffectsCount === 1`); external timeout explicitly marked `status: 'uncertain'` (does not claim impossible universal exactly-once across non-idempotent third-party HTTP destinations).
2. **[test-sxie-crash-recovery.ts](file:///c:/Web%20Apps/starx-flow/tests/test-sxie-crash-recovery.ts) (`PASS`):**
   - Worker Process A (`child_process.execFileSync` over OS-disk `PGlite(dataDir)`) enqueues and claims `booking.confirm`, persists claim to disk, simulates lease expiry, and **abruptly exits with code `42`** mid-job without settling.
   - Fresh independent Worker Process B reopens `PGlite(dataDir)` from disk, confirms Worker A's stale `lease_token` is rejected (`NULL`), re-claims with `attempts = 2`, settles `completed`, and confirms DB unique constraint `(organization_id, idempotency_key)` blocks any duplicate `bookAppointment` row.
3. **[test-customer-erasure-retry.mjs](file:///c:/Web%20Apps/starx-flow/tests/test-customer-erasure-retry.mjs) (`PASS`) & [test-database-security-remediation.ts](file:///c:/Web%20Apps/starx-flow/tests/test-database-security-remediation.ts) (`PASS 10/10`):**
   - Verified partial erasure outage returns `503`, leaves `leads` intact for safe retry, and succeeds cleanly (`200`) on same-workspace admin retry.
