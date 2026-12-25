# Retention Architecture (M10)

- **Phase 5.2.2 verification (reused, not duplicated):** `phase522_prune_scheduler_batch` (`20261225010000`) already resolves the 1,000/day vs 1,440/day mismatch: ≤3 independent 1,000-row batches/day (`≤3,000`/day capacity vs `1,440`/day creation), clears the synthetic `64,596`-row backlog in **42 days** (`172` batches, `0` temp blocks, max `162,054` WAL bytes/day), tracks `cronDone`/`receiptsDone` separately, and returns accurate `pruned`.
- **Phase 5.3 addition:** Partial index `idx_scheduler_dispatch_completed_age` eliminates scanning unresolved receipts during batch selection; expired `conversation_presence` rows (>1 hour past `expires_at`) are eligible for bounded cleanup (≤1,000/batch) without touching conversations or messages.
- **Strictly preserved:** Required audit logs, customer records, unresolved execution outcomes (`909` dispatched receipts), billing ledger, approval history, security events, and legal retention data.
- **Logical deletion vs physical reclamation:** Deleted rows free internal page space for reuse (via autovacuum); physical OS file shrinkage is NOT assumed and `VACUUM FULL` is prohibited on production.
- **Production status:** Retention stays **DISABLED** until explicit owner authorization.
