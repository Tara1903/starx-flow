-- Lightweight hosted schema-contract preflight (<50ms, zero temp spill, read-only).
-- Verifies only critical Phase 5.1 columns, types, nullability, indexes, and RPC signatures.
WITH expected_cols(tbl, col, req_type, req_nullable) AS (
  VALUES
    ('leads', 'owner_id', 'uuid', true),
    ('conversations', 'assigned_to', 'uuid', true),
    ('conversations', 'unread_count', 'integer', true),
    ('workspace_knowledge_gaps', 'topic_label', 'text', false),
    ('workspace_knowledge_gaps', 'occurrence_count', 'integer', false),
    ('workspace_knowledge_gaps', 'sample_questions', 'ARRAY', false),
    ('workspace_knowledge_gaps', 'latest_question', 'text', false),
    ('workspace_insights', 'organization_id', 'uuid', false),
    ('workspace_insights', 'dedupe_key', 'text', false),
    ('scheduler_dispatch_receipts', 'outcome', 'text', false),
    ('scheduler_health_state', 'scheduler_key', 'text', false),
    ('autopilot_scheduler_state', 'scheduler_key', 'text', false),
    ('developer_api_keys', 'created_by', 'uuid', true)
),
expected_indexes(tbl, idx) AS (
  VALUES
    ('workspace_insights', 'uq_workspace_insights_org_dedupe'),
    ('autopilot_scheduler_state', 'autopilot_scheduler_state_pkey'),
    ('scheduler_health_state', 'scheduler_health_state_pkey'),
    ('workspace_knowledge_gaps', 'uq_workspace_knowledge_gaps_org_topic')
),
expected_rpcs(proname, expected_args) AS (
  VALUES
    ('get_scheduler_due_subsystems', 'p_now timestamp with time zone'),
    ('check_scheduler_fallback_needed', 'p_stale_work_seconds integer, p_heartbeat_stale_seconds integer, p_now timestamp with time zone'),
    ('upsert_workspace_insights_if_changed', 'p_rows jsonb'),
    ('acquire_autopilot_scheduler_lease', 'p_scheduler_key text, p_lease_owner text, p_lease_token text, p_lease_seconds integer'),
    ('get_sxie_workspace_anomaly_counts', 'p_org uuid, p_stale_cutoff timestamp with time zone, p_day_ago timestamp with time zone'),
    ('get_organization_entitlements_snapshot', 'p_organization_id uuid'),
    ('authenticate_and_admit_connect_request', 'p_auth_kind text, p_token_hash text, p_expected_resource text, p_ip_hash text, p_transport text, p_default_rpm integer, p_window_seconds integer')
)
SELECT jsonb_build_object(
  'column_mismatches', COALESCE((
    SELECT jsonb_agg(jsonb_build_object(
      'table', e.tbl, 'column', e.col,
      'actual_type', c.data_type, 'expected_type', e.req_type,
      'actual_nullable', (c.is_nullable = 'YES'), 'expected_nullable', e.req_nullable
    ))
    FROM expected_cols e
    LEFT JOIN information_schema.columns c
      ON c.table_schema = 'public' AND c.table_name = e.tbl AND c.column_name = e.col
    WHERE c.column_name IS NULL
       OR c.data_type <> e.req_type
       OR (c.is_nullable = 'YES') <> e.req_nullable
  ), '[]'::jsonb),
  'missing_indexes', COALESCE((
    SELECT jsonb_agg(e.tbl || '.' || e.idx)
    FROM expected_indexes e
    LEFT JOIN pg_indexes i
      ON i.schemaname = 'public' AND i.tablename = e.tbl AND i.indexname = e.idx
    WHERE i.indexname IS NULL
  ), '[]'::jsonb),
  'rpc_mismatches', COALESCE((
    SELECT jsonb_agg(jsonb_build_object(
      'rpc', e.proname,
      'actual_args', pg_get_function_identity_arguments(p.oid),
      'expected_args', e.expected_args
    ))
    FROM expected_rpcs e
    LEFT JOIN pg_proc p
      ON p.proname = e.proname
     AND p.pronamespace = 'public'::regnamespace
    WHERE p.oid IS NULL
       OR pg_get_function_identity_arguments(p.oid) <> e.expected_args
  ), '[]'::jsonb)
) AS schema_preflight;
