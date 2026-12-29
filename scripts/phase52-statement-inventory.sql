-- On-demand inventory only. Can spill even with showtext=false.
-- Compare counter samples around this diagnostic to estimate observer overhead.
BEGIN READ ONLY;
SET LOCAL statement_timeout = '5s';
SET LOCAL lock_timeout = '500ms';
WITH s AS MATERIALIZED (
  SELECT queryid::text id, userid, toplevel, calls, round(total_exec_time::numeric,1) ms,
         round(mean_exec_time::numeric,3) mean_ms, round(max_exec_time::numeric,2) max_ms, rows,
         shared_blks_hit hits, shared_blks_read reads, shared_blks_written writes,
         temp_blks_read temp_reads, temp_blks_written temp_writes, wal_bytes
  FROM extensions.pg_stat_statements(false)
  WHERE dbid=(SELECT oid FROM pg_database WHERE datname=current_database())
)
SELECT clock_timestamp() utc, count(*) entries, sum(temp_writes) temp_blocks, sum(calls) calls,
       (SELECT json_agg(t)
        FROM (SELECT id, userid, toplevel, calls, ms, mean_ms, max_ms, rows, hits, reads, writes, temp_reads, temp_writes, wal_bytes
              FROM s ORDER BY ms DESC LIMIT 12) t) top_time,
       (SELECT json_agg(t)
        FROM (SELECT id, userid, toplevel, calls, ms, mean_ms, max_ms, rows, hits, reads, writes, temp_reads, temp_writes, wal_bytes
              FROM s ORDER BY calls DESC LIMIT 8) t) top_calls,
       (SELECT json_agg(t)
        FROM (SELECT id, userid, toplevel, calls, temp_reads, temp_writes
              FROM s WHERE temp_writes>0 ORDER BY temp_writes DESC LIMIT 20) t) spills,
       (SELECT json_agg(t)
        FROM (SELECT userid, sum(calls) calls, sum(temp_writes) temp_writes FROM s GROUP BY userid) t) roles FROM s;
COMMIT;
