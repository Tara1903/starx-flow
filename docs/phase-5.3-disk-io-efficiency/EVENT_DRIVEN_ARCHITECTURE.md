# Event-Driven Architecture (M03)

- **Reuse existing engine:** `workspace_event_outbox` + `receptionist_jobs` + Unified Tool Gateway. Zero competing queue tables or redundant persistence added (Supabase Queues/`pgmq` evaluated conceptually: would add extension-managed queue heap/archive tables and dual-publish overhead vs our existing `workspace_event_outbox` + `SKIP LOCKED` claims).
- **Immediate event-driven paths:** Inbound messages (`WhatsApp`, `Instagram`, `Messenger`, `Email`, `Web`), leads, orders, bookings, webhook events, and knowledge publications commit atomically and execute inline or via outbox wake.
- **Future-due paths:** Appointment reminders, scheduled follow-ups, deferred workflows, delayed retries, and CMS schedule publish/expiry remain on the indexed 1-minute fast-path gate.
- **Recovery/maintenance only:** Expired lease recovery, dead-letter visibility, key maintenance, and bounded retention.
- **Preserved invariants:** Idempotency, lease fencing, lost-acknowledgement recovery, crash recovery, approval gates, tenant isolation, and unknown-outcome quarantine.
