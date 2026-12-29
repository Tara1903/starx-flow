-- Routine counter sample. No pg_stat_statements() materialization or query text.
-- Verify project and extension schema first. Capture from a fresh transaction.
BEGIN READ ONLY;
SET LOCAL statement_timeout = '5s';
SET LOCAL lock_timeout = '500ms';
SELECT clock_timestamp() utc, pg_database_size(current_database()) AS database_bytes,
       d.temp_bytes, d.temp_files, d.stats_reset, d.blks_read, d.blks_hit, d.xact_commit, d.xact_rollback,
       d.tup_inserted, d.tup_updated, d.tup_deleted, w.wal_bytes, w.wal_records, w.stats_reset AS wal_reset,
       i.dealloc, i.stats_reset AS statements_reset,
       (SELECT json_agg(json_build_object('type', backend_type,'n', n))
        FROM (SELECT backend_type, count(*) n FROM pg_stat_activity
              WHERE state='active' OR backend_type <> 'client backend'
              GROUP BY backend_type) b) AS active,
       (SELECT json_agg(json_build_object('name', relname,'live', n_live_tup,'dead', n_dead_tup,'inserted', n_tup_ins,'updated', n_tup_upd,'deleted', n_tup_del,'vacuum', last_autovacuum,'bytes', pg_total_relation_size(relid)))
        FROM pg_stat_all_tables
        WHERE (schemaname='net' AND relname IN ('_http_response','http_request_queue'))

           OR (schemaname='public' AND relname='scheduler_dispatch_receipts') OR (schemaname='cron' AND relname='job_run_details')) AS relations,
       (SELECT json_agg(json_build_object('type', backend_type,'reads', reads,'writes', writes,'extends', extends,'bytes_per_op', op_bytes))
        FROM pg_stat_io
        WHERE object='relation' AND context='normal' AND (reads>0 OR writes>0)) AS io
FROM pg_stat_database d
CROSS JOIN pg_stat_wal w
CROSS JOIN extensions.pg_stat_statements_info i
WHERE d.datname=current_database();
COMMIT;
