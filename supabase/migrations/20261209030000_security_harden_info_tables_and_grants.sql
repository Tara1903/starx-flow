-- StarX Flow Informational RLS Table Audit & Defense-in-Depth Hardening (Phase 4)
-- Audits all 19 tables triggering `rls_enabled_no_policy` (Category A: strictly backend-only / server-mediated).
-- Ensures RLS remains enabled with explicit REVOKE ALL FROM PUBLIC, anon, authenticated
-- and GRANT to service_role only (without introducing permissive client policies).

DO $$
DECLARE
  v_table TEXT;
  v_backend_tables TEXT[] := ARRAY[
    'creem_workspace_checkouts',
    'crm_sequence_email_deliveries',
    'device_tokens',
    'fleet_emergency_stops',
    'job_queue',
    'mail_accounts',
    'mail_attachments',
    'mail_audit_logs',
    'mail_drafts',
    'mail_inboxes',
    'mail_messages',
    'mail_push_tokens',
    'mail_sessions',
    'mail_sync_state',
    'mail_threads',
    'mail_webhook_events',
    'mobile_notification_feed',
    'mobile_push_delivery_logs',
    'mobile_push_devices'
  ];
BEGIN
  FOREACH v_table IN ARRAY v_backend_tables
  LOOP
    IF to_regclass(format('public.%I', v_table)) IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', v_table);
      EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC, anon, authenticated', v_table);
      EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.%I TO service_role', v_table);
      EXECUTE format(
        'COMMENT ON TABLE public.%I IS %L',
        v_table,
        'Intentional Category A backend-only table: RLS enabled default-deny with zero client policies; server access only via service_role.'
      );
    END IF;
  END LOOP;
END $$;
