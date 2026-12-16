# Event Engine & Durable Background Execution Architecture

## 1. Existing Scheduling Inventory
- **Repository scheduling configuration.** Supabase pg_cron, GitHub Actions cron-process-jobs.yml and the Vercel daily cron reference /api/cron/process-jobs. Current hosted schedule execution was not observed in this checkpoint.
- **Existing Durable Queue:** `receptionist_jobs` via `ReceptionistJobScheduler` & `processDueJobBatch` (`DEFAULT_MAX_DURATION_MS = 25000`, `DEFAULT_BATCH_SIZE = 25`, `MAX_BATCH_SIZE = 50`, `DEFAULT_LEASE_SECONDS = 60`).
- **Legacy Contained Split-Brain:** `supabase/functions/ai-processor` & `process-queue` (`job_queue`) remain flagged deprecated (ADR-006).

## 2. Current outbox foundation

The service-only PostgreSQL contracts are sxie_enqueue_event, sxie_claim_events and sxie_settle_event. Enqueue participates in the caller transaction and compares the type, payload version and payload on key reuse. Claims require a workspace and a list of handled event types. Lock skipping and lease tokens guard claims and settlements. Failed or expired final attempts go to dead letter. Explicit failure retries use 5 to 320 seconds of delay.

The knowledge publication path commits a versioned knowledge.published event with the canonical document. The event carries document IDs and version, without document text. The existing authorized process-jobs cron calls sxie_drain_knowledge_publications. A workspace advisory transaction lock coordinates publication with graph work. The worker claims up to three events per workspace per scan and up to 25 per request, bounds graph extraction, and commits graph effects with settlement. A graph failure rolls back the projection and reschedules the event. Scheduled delivery and other event types remain separate.

## 3. Planned runtime and integrations
- **Typed Versioned Events (`workspace_event_outbox`):** `inbound.message`, `knowledge.updated`, `knowledge.conflict_detected`, `customer.updated`, `appointment.changed`, `order.changed`, `workflow.triggered`, `plan.step_due`, `insight.detected`, `handoff.requested`.
- **Required Fields:** `id`, `organization_id`, `event_type`, `payload_version`, `correlation_id`, `idempotency_key`, `status` (`pending|processing|completed|dead_letter|cancelled`), `attempts`, `max_attempts`, `next_attempt_at`, `dead_letter_reason`.
- **Reliability Semantics:**
  - Idempotent enqueue (unique `(organization_id, idempotency_key)` when present).
  - Exponential backoff with bounded jitter (`base * 2^attempts + randomJitter`).
  - Dead-letter transition after `max_attempts`, with manual staff replay & cancellation controls.
  - Round-robin tenant fairness & batch deadline guard inside `processDueJobBatch` (`25s` cap so serverless invocations terminate safely and leave continuation jobs `pending`).
  - No claim of global "exactly-once" across external third-party HTTP webhooks; uses idempotent downstream handlers + deduplication.
