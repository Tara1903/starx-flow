-- StarX Flow Phase 5.1 — Zero-Temp-Spill Read-Only Telemetry Snapshot
-- IMPORTANT: Intentionally avoids sorting/selecting wide query text from pg_stat_statements
-- so the monitoring query itself emits 0 temp files under work_mem = 2184kB!
-- Never calls pg_stat_reset() or mutates any data.
SELECT jsonb_build_object(
  'observed_at_utc', clock_timestamp(),
  'db_size_bytes', pg_database_size(current_database()),
  'pg_stat_database', (
    SELECT jsonb_build_object(
      'xact_commit', xact_commit,
      'xact_rollback', xact_rollback,
      'blks_read', blks_read,
      'blks_hit', blks_hit,
      'tup_inserted', tup_inserted,
      'tup_updated', tup_updated,
      'tup_deleted', tup_deleted,
      'temp_files', temp_files,
      'temp_bytes', temp_bytes,
      'deadlocks', deadlocks,
      'stats_reset', stats_reset
    )
    FROM pg_stat_database
    WHERE datname = current_database()
  ),
  'pg_stat_wal', (
    SELECT jsonb_build_object(
      'wal_records', wal_records,
      'wal_fpi', wal_fpi,
      'wal_bytes', wal_bytes,
      'wal_buffers_full', wal_buffers_full,
      'wal_write', wal_write,
      'wal_sync', wal_sync,
      'wal_write_time', wal_write_time,
      'wal_sync_time', wal_sync_time,
      'stats_reset', stats_reset
    )
    FROM pg_stat_wal
  ),
  'pg_stat_checkpointer', (
    SELECT jsonb_build_object(
      'num_timed', num_timed,
      'num_requested', num_requested,
      'buffers_written', buffers_written,
      'write_time', write_time,
      'sync_time', sync_time,
      'stats_reset', stats_reset
    )
    FROM pg_stat_checkpointer
  ),
  'key_relations', (
    SELECT jsonb_object_agg(
      n.nspname || '.' || c.relname,
      jsonb_build_object(
        'total_bytes', pg_total_relation_size(c.oid),
        'relation_bytes', pg_relation_size(c.oid),
        'toast_bytes', CASE WHEN c.reltoastrelid <> 0 THEN pg_total_relation_size(c.reltoastrelid) ELSE 0 END,
        'index_bytes', pg_indexes_size(c.oid),
        'n_live_tup', s.n_live_tup,
        'n_dead_tup', s.n_dead_tup,
        'n_tup_ins', s.n_tup_ins,
        'n_tup_upd', s.n_tup_upd,
        'n_tup_del', s.n_tup_del,
        'autovacuum_count', s.autovacuum_count
      )
    )
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    LEFT JOIN pg_stat_all_tables s ON s.relid = c.oid
    WHERE (n.nspname = 'net' AND c.relname IN ('_http_response', 'http_request_queue'))
       OR (n.nspname = 'cron' AND c.relname = 'job_run_details')
       OR (n.nspname = 'public' AND c.relname IN (
            'scheduler_dispatch_receipts',
            'workspace_insights',
            'autopilot_scheduler_state',
            'developer_api_keys',
            'meta_catalogs'
          ))
  ),
  'pg_net_version', (SELECT extversion FROM pg_extension WHERE extname = 'pg_net'),
  'temp_query_counters', (
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'queryid', queryid::text,
      'calls', calls,
      'temp_blks_written', temp_blks_written,
      'temp_blks_read', temp_blks_read
    )), '[]'::jsonb)
    FROM pg_stat_statements
    WHERE temp_blks_written > 0
  )
) AS phase51_snapshot;
