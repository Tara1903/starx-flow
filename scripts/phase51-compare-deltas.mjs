#!/usr/bin/env node
/**
 * StarX Flow Phase 5.1 — Non-Resetting Database Telemetry Delta Comparator
 *
 * Usage:
 *   node scripts/phase51-compare-deltas.mjs <before.json> <after.json>
 *
 * Supports raw `supabase db query --linked -f scripts/phase51-db-snapshot.sql`
 * outputs (strips PowerShell stderr prefix lines automatically) or unwrapped JSON.
 */
import fs from 'node:fs';

function readTextAutoEncoding(filePath) {
  const buf = fs.readFileSync(filePath);
  if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe) {
    return buf.subarray(2).toString('utf16le');
  }
  if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
    return buf.subarray(3).toString('utf8');
  }
  return buf.toString('utf8');
}

function parseSnapshot(filePath) {
  const raw = readTextAutoEncoding(filePath).replace(/\r\n/g, '\n');
  // Strip PowerShell stderr header lines cleanly by locating the top-level JSON object start
  const match = raw.match(/^\{\s*(?:"boundary"|"observed_at_utc"|"phase51_snapshot")/m);
  const start = match && match.index !== undefined ? match.index : raw.lastIndexOf('\n{');
  const end = raw.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) {
    throw new Error(`No JSON object found in ${filePath}`);
  }
  const parsed = JSON.parse(raw.slice(start, end + 1));
  if (parsed.rows?.[0]?.phase51_snapshot) return parsed.rows[0].phase51_snapshot;
  if (parsed.rows?.[0]?.m03_report) {
    const m = parsed.rows[0].m03_report;
    return {
      observed_at_utc: m.observed_at_utc,
      db_size_bytes: null,
      pg_stat_database: m.t1_db_stats,
      pg_stat_wal: m.t1_wal_stats,
      pg_stat_checkpointer: m.t1_checkpointer_stats,
      key_relations: Object.fromEntries(
        (m.table_storage_and_autovacuum || []).map((t) => [
          `${t.schema}.${t.table}`,
          {
            total_bytes: t.total_bytes,
            relation_bytes: t.relation_bytes,
            toast_bytes: t.toast_bytes,
            index_bytes: t.index_bytes,
            n_live_tup: t.n_live_tup,
            n_dead_tup: t.n_dead_tup,
            n_tup_ins: t.n_tup_ins,
            n_tup_upd: t.n_tup_upd,
            n_tup_del: t.n_tup_del,
            autovacuum_count: t.autovacuum_count,
          },
        ])
      ),
      temp_query_counters: [],
    };
  }
  if (parsed.phase51_snapshot) return parsed.phase51_snapshot;
  if (parsed.rows?.[0]?.incident_snapshot) {
    const s = parsed.rows[0].incident_snapshot;
    return {
      observed_at_utc: s.observed_at_utc,
      db_size_bytes: s.db_size_bytes,
      pg_stat_database: s.db_stats,
      pg_stat_wal: s.wal_stats,
      pg_stat_checkpointer: s.checkpointer_stats,
      key_relations: {},
      temp_query_counters: (s.top_temp_statements || []).map((t) => ({
        queryid: String(t.queryid),
        calls: Number(t.calls || 0),
        temp_blks_written: Number(t.temp_blks_written || 0),
        temp_blks_read: Number(t.temp_blks_read || 0),
      })),
    };
  }
  return parsed;
}

const [, , beforePath, afterPath] = process.argv;
if (!beforePath || !afterPath) {
  console.error('Usage: node scripts/phase51-compare-deltas.mjs <before.json> <after.json>');
  process.exit(1);
}

const a = parseSnapshot(beforePath);
const b = parseSnapshot(afterPath);
const dtSec = Math.max(1, (Date.parse(b.observed_at_utc) - Date.parse(a.observed_at_utc)) / 1000);
const hours = dtSec / 3600;
const days = dtSec / 86400;
const d = (x, y) => (x === null || x === undefined || y === null || y === undefined ? null : Number(y) - Number(x));

const dbTempBytes = d(a.pg_stat_database?.temp_bytes, b.pg_stat_database?.temp_bytes);
const dbTempFiles = d(a.pg_stat_database?.temp_files, b.pg_stat_database?.temp_files);
const walBytes = d(a.pg_stat_wal?.wal_bytes, b.pg_stat_wal?.wal_bytes);

const tempMapA = new Map((a.temp_query_counters || []).map((r) => [String(r.queryid), r]));
const tempQueryDeltas = [];
for (const r of b.temp_query_counters || []) {
  const prev = tempMapA.get(String(r.queryid));
  const dw = d(prev?.temp_blks_written ?? 0, r.temp_blks_written);
  const dc = d(prev?.calls ?? 0, r.calls);
  if (dw > 0 || dc > 0) {
    tempQueryDeltas.push({
      queryid: String(r.queryid),
      delta_calls: dc,
      delta_temp_blks_written: dw,
      delta_temp_mib: +(dw * 8192 / 1048576).toFixed(2),
    });
  }
}

const relationDeltas = {};
for (const [k, bv] of Object.entries(b.key_relations || {})) {
  const av = a.key_relations?.[k];
  if (!av) continue;
  relationDeltas[k] = {
    delta_total_bytes: d(av.total_bytes, bv.total_bytes),
    delta_ins: d(av.n_tup_ins, bv.n_tup_ins),
    delta_upd: d(av.n_tup_upd, bv.n_tup_upd),
    delta_del: d(av.n_tup_del, bv.n_tup_del),
    delta_autovacuum: d(av.autovacuum_count, bv.autovacuum_count),
  };
}

const report = {
  window: {
    before_utc: a.observed_at_utc,
    after_utc: b.observed_at_utc,
    elapsed_seconds: +dtSec.toFixed(1),
    elapsed_hours: +hours.toFixed(3),
  },
  database: {
    delta_size_bytes: d(a.db_size_bytes, b.db_size_bytes),
    delta_xact_commit: d(a.pg_stat_database?.xact_commit, b.pg_stat_database?.xact_commit),
    delta_xact_rollback: d(a.pg_stat_database?.xact_rollback, b.pg_stat_database?.xact_rollback),
    delta_blks_read: d(a.pg_stat_database?.blks_read, b.pg_stat_database?.blks_read),
    delta_tup_inserted: d(a.pg_stat_database?.tup_inserted, b.pg_stat_database?.tup_inserted),
    delta_tup_updated: d(a.pg_stat_database?.tup_updated, b.pg_stat_database?.tup_updated),
    delta_tup_deleted: d(a.pg_stat_database?.tup_deleted, b.pg_stat_database?.tup_deleted),
    delta_temp_files: dbTempFiles,
    delta_temp_bytes: dbTempBytes,
    delta_temp_mib: +(dbTempBytes / 1048576).toFixed(2),
    projected_temp_gib_per_day: +((dbTempBytes / 1073741824) / days).toFixed(2),
  },
  wal: {
    delta_wal_bytes: walBytes,
    delta_wal_mib: +(walBytes / 1048576).toFixed(3),
    projected_wal_mib_per_day: +((walBytes / 1048576) / days).toFixed(2),
    delta_wal_records: d(a.pg_stat_wal?.wal_records, b.pg_stat_wal?.wal_records),
    delta_wal_fpi: d(a.pg_stat_wal?.wal_fpi, b.pg_stat_wal?.wal_fpi),
    delta_wal_buffers_full: d(a.pg_stat_wal?.wal_buffers_full, b.pg_stat_wal?.wal_buffers_full),
    delta_wal_write: d(a.pg_stat_wal?.wal_write, b.pg_stat_wal?.wal_write),
    delta_wal_sync: d(a.pg_stat_wal?.wal_sync, b.pg_stat_wal?.wal_sync),
    bytes_per_wal_buffers_full: d(a.pg_stat_wal?.wal_buffers_full, b.pg_stat_wal?.wal_buffers_full) > 0
      ? +(walBytes / d(a.pg_stat_wal?.wal_buffers_full, b.pg_stat_wal?.wal_buffers_full)).toFixed(1)
      : null,
  },
  checkpointer: {
    delta_num_timed: d(a.pg_stat_checkpointer?.num_timed, b.pg_stat_checkpointer?.num_timed),
    delta_num_requested: d(a.pg_stat_checkpointer?.num_requested, b.pg_stat_checkpointer?.num_requested),
    delta_buffers_written: d(a.pg_stat_checkpointer?.buffers_written, b.pg_stat_checkpointer?.buffers_written),
    delta_write_time_ms: d(a.pg_stat_checkpointer?.write_time, b.pg_stat_checkpointer?.write_time),
  },
  temp_query_deltas: tempQueryDeltas,
  relation_deltas: relationDeltas,
  attribution_warning:
    'pg_stat_statements.track = top avoids double-counting nested SQL, but wide diagnostic SELECTs against pg_stat_statements can themselves spill temp files under work_mem = 2184kB.',
};

console.log(JSON.stringify(report, null, 2));
