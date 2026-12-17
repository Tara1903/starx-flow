# StarX Intelligence Engine 3.0 — Complete 82-Migration Reconciliation Ledger

**Hosted Inspection Source:** Read-only `supabase migration list --linked`, `supabase inspect db table-stats --linked`, and `supabase inspect db index-stats --linked` against `iotuxpcqewdzvqzncpad`.
**Summary:** **82** local SQL files vs **34** hosted ledger entries (**23** matching version + **11** remote-only), **116** hosted tables, **381** hosted indexes.

## 1. Classification Counts
- **REPRESENTED_BY_BASELINE_CONSOLIDATED**: 45
- **APPLIED_MATCHING_VERSION**: 23
- **LOCAL_HISTORICAL_RECONCILED_BY_DEC03_BATCH**: 6
- **UNAPPLIED_GENUINELY_REQUIRED_SXIE**: 8

## 2. Hosted Schema Object Cross-Check (Read-Only)
- **Local public tables absent remotely (10):** `public.kg_edges`, `public.kg_entities`, `public.learning_proposals`, `public.sxie_action_executions`, `public.sxie_execution_plans`, `public.sxie_memories`, `public.sync_change_log`, `public.workspace_event_outbox`, `public.workspace_insights`, `public.workspace_knowledge_conflicts` (100% correspond to the unapplied SXIE migrations `20261211*`–`20261217*`).
- **Hosted public tables absent from local `CREATE TABLE` (12):** `public.device_tokens`, `public.mail_accounts`, `public.mail_attachments`, `public.mail_audit_logs`, `public.mail_drafts`, `public.mail_inboxes`, `public.mail_messages`, `public.mail_push_tokens`, `public.mail_sessions`, `public.mail_sync_state`, `public.mail_threads`, `public.mail_webhook_events` (created by remote-only companion Mail/Device batches `20261111*` / `20261202*` / `20261203*`).
- **Pre-Dec-11 schema parity:** Every local `public.*` table across all 74 pre-SXIE migrations exists on the hosted database.
- **Local Independent PostgreSQL Environment Investigation:** `psql`/`postgres`/`docker` are currently `MISSING`; user-space `scoop install postgresql` (`18.6-5`, Apache/PostgreSQL license, ₹0 cost, non-elevated `pg_ctl`, ~300 MB disk) is available once authorized.

## 3. Remote-Only Hosted Ledger Entries (11)
- `20261111203000` (2026-11-11 20:30:00) — consolidated remote schema/Mail batch
- `20261202000001` (2026-12-02 00:00:01) — consolidated remote schema/Mail batch
- `20261202000002` (2026-12-02 00:00:02) — consolidated remote schema/Mail batch
- `20261202000003` (2026-12-02 00:00:03) — consolidated remote schema/Mail batch
- `20261202000004` (2026-12-02 00:00:04) — consolidated remote schema/Mail batch
- `20261202000005` (2026-12-02 00:00:05) — consolidated remote schema/Mail batch
- `20261202000006` (2026-12-02 00:00:06) — consolidated remote schema/Mail batch
- `20261202000007` (2026-12-02 00:00:07) — consolidated remote schema/Mail batch
- `20261203053258` (2026-12-03 05:32:58) — consolidated remote schema/Mail batch
- `20261203053307` (2026-12-03 05:33:07) — consolidated remote schema/Mail batch
- `20261203073944` (2026-12-03 07:39:44) — consolidated remote schema/Mail batch

## 4. Complete 82-Migration Ledger
| # | Local Migration File | Version | Hosted Match | Classification |
|---|---|---|---|---|
| 1 | `001_initial_schema.sql` | `001` | — | **REPRESENTED_BY_BASELINE_CONSOLIDATED** |
| 2 | `002_production_core_schema.sql` | `002` | — | **REPRESENTED_BY_BASELINE_CONSOLIDATED** |
| 3 | `003_commercial_capabilities.sql` | `003` | — | **REPRESENTED_BY_BASELINE_CONSOLIDATED** |
| 4 | `004_security_integrity_and_remediation.sql` | `004` | — | **REPRESENTED_BY_BASELINE_CONSOLIDATED** |
| 5 | `005_external_integrations_and_sync.sql` | `005` | — | **REPRESENTED_BY_BASELINE_CONSOLIDATED** |
| 6 | `006_oauth_states_and_channel_window_persistence.sql` | `006` | — | **REPRESENTED_BY_BASELINE_CONSOLIDATED** |
| 7 | `007_phase_4b54_security_hardening.sql` | `007` | — | **REPRESENTED_BY_BASELINE_CONSOLIDATED** |
| 8 | `008_workflow_stats_hardening_and_idempotency.sql` | `008` | — | **REPRESENTED_BY_BASELINE_CONSOLIDATED** |
| 9 | `009_receptionist_chat_operations.sql` | `009` | — | **REPRESENTED_BY_BASELINE_CONSOLIDATED** |
| 10 | `010_production_pg_cron_scheduler.sql` | `010` | — | **REPRESENTED_BY_BASELINE_CONSOLIDATED** |
| 11 | `011_demo_requests_and_lead_capture.sql` | `011` | — | **REPRESENTED_BY_BASELINE_CONSOLIDATED** |
| 12 | `012_polar_billing_provider_and_idempotency.sql` | `012` | — | **REPRESENTED_BY_BASELINE_CONSOLIDATED** |
| 13 | `013_auth_otps.sql` | `013` | — | **REPRESENTED_BY_BASELINE_CONSOLIDATED** |
| 14 | `20261122214758_mobile_push_devices.sql` | `20261122214758` | — | **REPRESENTED_BY_BASELINE_CONSOLIDATED** |
| 15 | `20261122214915_workflow_edit_version.sql` | `20261122214915` | — | **REPRESENTED_BY_BASELINE_CONSOLIDATED** |
| 16 | `20261126000000_security_hardening_rls_and_rpcs.sql` | `20261126000000` | — | **REPRESENTED_BY_BASELINE_CONSOLIDATED** |
| 17 | `20261126110000_database_and_backend_hardening.sql` | `20261126110000` | — | **REPRESENTED_BY_BASELINE_CONSOLIDATED** |
| 18 | `20261128000000_flagship_full_stack_crm.sql` | `20261128000000` | — | **REPRESENTED_BY_BASELINE_CONSOLIDATED** |
| 19 | `20261128120000_flagship_ai_intelligence.sql` | `20261128120000` | — | **REPRESENTED_BY_BASELINE_CONSOLIDATED** |
| 20 | `20261129000000_flagship_platform_p1_p2.sql` | `20261129000000` | — | **REPRESENTED_BY_BASELINE_CONSOLIDATED** |
| 21 | `20261130154449_tenant_scoped_receptionist_jobs.sql` | `20261130154449` | — | **REPRESENTED_BY_BASELINE_CONSOLIDATED** |
| 22 | `20261130154515_restrict_booking_payment_link_writes.sql` | `20261130154515` | — | **REPRESENTED_BY_BASELINE_CONSOLIDATED** |
| 23 | `20261130160955_persist_owner_onboarding_progress.sql` | `20261130160955` | — | **REPRESENTED_BY_BASELINE_CONSOLIDATED** |
| 24 | `20261130161143_accept_team_invitation_atomically.sql` | `20261130161143` | — | **REPRESENTED_BY_BASELINE_CONSOLIDATED** |
| 25 | `20261130161957_reserve_workspace_appointments_atomically.sql` | `20261130161957` | — | **REPRESENTED_BY_BASELINE_CONSOLIDATED** |
| 26 | `20261130163100_receive_resend_email_for_staff.sql` | `20261130163100` | — | **REPRESENTED_BY_BASELINE_CONSOLIDATED** |
| 27 | `20261130164600_fence_job_acknowledgements_and_release_unused_claims.sql` | `20261130164600` | — | **REPRESENTED_BY_BASELINE_CONSOLIDATED** |
| 28 | `20261130170800_record_verified_polar_paid_orders.sql` | `20261130170800` | — | **REPRESENTED_BY_BASELINE_CONSOLIDATED** |
| 29 | `20261130172000_scope_persisted_usage_totals.sql` | `20261130172000` | — | **REPRESENTED_BY_BASELINE_CONSOLIDATED** |
| 30 | `20261130173300_record_durable_usage_events.sql` | `20261130173300` | — | **REPRESENTED_BY_BASELINE_CONSOLIDATED** |
| 31 | `20261130174000_reserve_team_invitation_seats.sql` | `20261130174000` | — | **REPRESENTED_BY_BASELINE_CONSOLIDATED** |
| 32 | `20261130193505_admit_workspace_web_chat.sql` | `20261130193505` | — | **REPRESENTED_BY_BASELINE_CONSOLIDATED** |
| 33 | `20261201062931_bind_polar_subscriptions_to_workspaces.sql` | `20261201062931` | — | **REPRESENTED_BY_BASELINE_CONSOLIDATED** |
| 34 | `20261201063343_preserve_inbound_email_subject.sql` | `20261201063343` | — | **REPRESENTED_BY_BASELINE_CONSOLIDATED** |
| 35 | `20261201063451_atomic_crm_lead_deal_creation.sql` | `20261201063451` | — | **REPRESENTED_BY_BASELINE_CONSOLIDATED** |
| 36 | `20261201063916_bind_polar_order_receipts_to_workspaces.sql` | `20261201063916` | — | **REPRESENTED_BY_BASELINE_CONSOLIDATED** |
| 37 | `20261201064951_atomic_crm_deal_stage_updates.sql` | `20261201064951` | — | **REPRESENTED_BY_BASELINE_CONSOLIDATED** |
| 38 | `20261201071450_admit_workspace_ai_turns.sql` | `20261201071450` | — | **REPRESENTED_BY_BASELINE_CONSOLIDATED** |
| 39 | `20261201072311_admit_workspace_outbound_messages.sql` | `20261201072311` | — | **REPRESENTED_BY_BASELINE_CONSOLIDATED** |
| 40 | `20261201080832_workspace_tasks.sql` | `20261201080832` | — | **REPRESENTED_BY_BASELINE_CONSOLIDATED** |
| 41 | `20261201081904_workspace_orders.sql` | `20261201081904` | — | **REPRESENTED_BY_BASELINE_CONSOLIDATED** |
| 42 | `20261201131000_whatsapp_cloud_api_integration.sql` | `20261201131000` | — | **REPRESENTED_BY_BASELINE_CONSOLIDATED** |
| 43 | `20261201144500_autonomous_ai_agent_fleet.sql` | `20261201144500` | — | **REPRESENTED_BY_BASELINE_CONSOLIDATED** |
| 44 | `20261201183000_digital_waivers_and_health_intake.sql` | `20261201183000` | — | **REPRESENTED_BY_BASELINE_CONSOLIDATED** |
| 45 | `20261201190000_mobile_push_notifications.sql` | `20261201190000` | — | **REPRESENTED_BY_BASELINE_CONSOLIDATED** |
| 46 | `20261202100000_creem_billing_architecture.sql` | `20261202100000` | `20261202100000` | **APPLIED_MATCHING_VERSION** |
| 47 | `20261202110000_retire_polar_provider_paths.sql` | `20261202110000` | — | **LOCAL_HISTORICAL_RECONCILED_BY_DEC03_BATCH** |
| 48 | `20261202202000_atomic_intake_retention.sql` | `20261202202000` | `20261202202000` | **APPLIED_MATCHING_VERSION** |
| 49 | `20261202224500_firebase_mobile_complete.sql` | `20261202224500` | `20261202224500` | **APPLIED_MATCHING_VERSION** |
| 50 | `20261203045203_agent_fleet_durable_jobs.sql` | `20261203045203` | — | **LOCAL_HISTORICAL_RECONCILED_BY_DEC03_BATCH** |
| 51 | `20261203090000_fleet_lifecycle.sql` | `20261203090000` | — | **LOCAL_HISTORICAL_RECONCILED_BY_DEC03_BATCH** |
| 52 | `20261203120000_email_threading_and_sequence_archive.sql` | `20261203120000` | — | **LOCAL_HISTORICAL_RECONCILED_BY_DEC03_BATCH** |
| 53 | `20261203160000_creem_billing_finalization.sql` | `20261203160000` | `20261203160000` | **APPLIED_MATCHING_VERSION** |
| 54 | `20261203180000_lead_finder_production.sql` | `20261203180000` | `20261203180000` | **APPLIED_MATCHING_VERSION** |
| 55 | `20261203190000_meta_product_catalog.sql` | `20261203190000` | `20261203190000` | **APPLIED_MATCHING_VERSION** |
| 56 | `20261203200000_meta_data_deletion_requests.sql` | `20261203200000` | — | **LOCAL_HISTORICAL_RECONCILED_BY_DEC03_BATCH** |
| 57 | `20261203210000_allow_messenger_channel_constraints.sql` | `20261203210000` | — | **LOCAL_HISTORICAL_RECONCILED_BY_DEC03_BATCH** |
| 58 | `20261206100000_commercial_architecture_v1.sql` | `20261206100000` | `20261206100000` | **APPLIED_MATCHING_VERSION** |
| 59 | `20261206120000_android_release_management.sql` | `20261206120000` | `20261206120000` | **APPLIED_MATCHING_VERSION** |
| 60 | `20261207100000_sales_ops_and_founding_100.sql` | `20261207100000` | `20261207100000` | **APPLIED_MATCHING_VERSION** |
| 61 | `20261207150000_sales_autonomous_unlimited.sql` | `20261207150000` | `20261207150000` | **APPLIED_MATCHING_VERSION** |
| 62 | `20261207180000_auto_provision_trial_workspace_on_signup.sql` | `20261207180000` | `20261207180000` | **APPLIED_MATCHING_VERSION** |
| 63 | `20261207200000_enable_single_platform_billing.sql` | `20261207200000` | `20261207200000` | **APPLIED_MATCHING_VERSION** |
| 64 | `20261207201000_refresh_command_support_profile.sql` | `20261207201000` | `20261207201000` | **APPLIED_MATCHING_VERSION** |
| 65 | `20261208150000_universal_industry_intelligence.sql` | `20261208150000` | `20261208150000` | **APPLIED_MATCHING_VERSION** |
| 66 | `20261208180000_product_intelligence_experience_upgrade.sql` | `20261208180000` | `20261208180000` | **APPLIED_MATCHING_VERSION** |
| 67 | `20261209010000_security_critical_commercial_rls_and_grants.sql` | `20261209010000` | `20261209010000` | **APPLIED_MATCHING_VERSION** |
| 68 | `20261209020000_security_harden_functions_and_private_helpers.sql` | `20261209020000` | `20261209020000` | **APPLIED_MATCHING_VERSION** |
| 69 | `20261209030000_security_harden_info_tables_and_grants.sql` | `20261209030000` | `20261209030000` | **APPLIED_MATCHING_VERSION** |
| 70 | `20261209040000_security_relocate_supported_extensions.sql` | `20261209040000` | `20261209040000` | **APPLIED_MATCHING_VERSION** |
| 71 | `20261209050000_security_default_privileges_hardening.sql` | `20261209050000` | `20261209050000` | **APPLIED_MATCHING_VERSION** |
| 72 | `20261209060000_security_leads_rls_strict_workspace_isolation.sql` | `20261209060000` | `20261209060000` | **APPLIED_MATCHING_VERSION** |
| 73 | `20261210010000_pqc_hybrid_service_auth.sql` | `20261210010000` | `20261210010000` | **APPLIED_MATCHING_VERSION** |
| 74 | `20261210020000_pqc_service_policies_and_ops.sql` | `20261210020000` | `20261210020000` | **APPLIED_MATCHING_VERSION** |
| 75 | `20261211010000_sxie_v2_core_foundation.sql` | `20261211010000` | — | **UNAPPLIED_GENUINELY_REQUIRED_SXIE** |
| 76 | `20261211020000_sxie_v2_grounded_workspace_search.sql` | `20261211020000` | — | **UNAPPLIED_GENUINELY_REQUIRED_SXIE** |
| 77 | `20261211030000_sxie_v2_outbox_leases.sql` | `20261211030000` | — | **UNAPPLIED_GENUINELY_REQUIRED_SXIE** |
| 78 | `20261216163020_sxie_workspace_knowledge_publication.sql` | `20261216163020` | — | **UNAPPLIED_GENUINELY_REQUIRED_SXIE** |
| 79 | `20261216163152_sxie_knowledge_outbox_projection.sql` | `20261216163152` | — | **UNAPPLIED_GENUINELY_REQUIRED_SXIE** |
| 80 | `20261217010000_sxie_v2_complete_intelligence.sql` | `20261217010000` | — | **UNAPPLIED_GENUINELY_REQUIRED_SXIE** |
| 81 | `20261217020000_sxie_v2_search_tail_latency_opt.sql` | `20261217020000` | — | **UNAPPLIED_GENUINELY_REQUIRED_SXIE** |
| 82 | `20261217030000_sxie_v3_search_accuracy_fix.sql` | `20261217030000` | — | **UNAPPLIED_GENUINELY_REQUIRED_SXIE** |
