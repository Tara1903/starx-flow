import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { openStandalonePg } from './fixtures/sxie-standalone-pg.mjs';
import { supabaseAdmin } from '../src/lib/supabaseAdmin.ts';
import { runSchedulerRetention } from '../src/lib/jobs/schedulerRetention.ts';

const db = await openStandalonePg();
const originalRpc = supabaseAdmin.rpc;
const batches = [];
const run = sql => db.query(sql);
try {
  await db.exec(`
    CREATE SCHEMA cron;
    CREATE ROLE anon;
    CREATE ROLE authenticated;
    CREATE ROLE service_role;
    CREATE TABLE cron.job_run_details (
      runid bigserial PRIMARY KEY, status text, end_time timestamptz
    );
    CREATE TABLE public.scheduler_dispatch_receipts (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), outcome text, dispatched_at timestamptz
    );
    INSERT INTO cron.job_run_details(status, end_time)
      SELECT 'succeeded', now() - interval '8 days' FROM generate_series(1,64596);
    INSERT INTO cron.job_run_details(status, end_time) VALUES
      ('running',null),('failed',now()-interval '9 days'),('succeeded',now()-interval '6 days');
    INSERT INTO public.scheduler_dispatch_receipts(outcome, dispatched_at)
      SELECT state, now()-interval '15 days' FROM unnest(ARRAY['accepted','dispatched','failed','completed']) state;
    INSERT INTO public.scheduler_dispatch_receipts(outcome, dispatched_at) VALUES ('completed',now()-interval '13 days');
  `);
  await db.exec(await readFile('supabase/migrations/20261225010000_phase522_scheduler_retention.sql','utf8'));
  const grants = (await run("SELECT has_function_privilege('authenticated','public.phase522_prune_scheduler_batch(boolean)','execute') AS allowed")).rows[0];
  assert.equal(grants.allowed, false);
  supabaseAdmin.rpc = (name, args) => ({
    async abortSignal(signal) {
      assert.equal(name, 'phase522_prune_scheduler_batch');
      assert.ok(!signal.aborted);
      const include = args.p_include_receipts;
      const plan = (await run('EXPLAIN (ANALYZE, WAL, FORMAT JSON) SELECT public.phase522_prune_scheduler_batch('+include+')')).rows[0]['QUERY PLAN'][0].Plan;
      batches.push({ wal: plan['WAL Bytes'], rows: plan['WAL Records'], include });
      // EXPLAIN executes the batch. Recover the exact row counts from before/after totals.
      const counts = (await run("SELECT (SELECT count(*) FROM cron.job_run_details) cron, (SELECT count(*) FROM public.scheduler_dispatch_receipts) receipts")).rows[0];
      const next = { cron: Number(counts.cron), receipts: Number(counts.receipts) };
      const data = { busy: false, cronDeleted: previous.cron - next.cron, receiptsDeleted: previous.receipts - next.receipts };
      previous = next;
      return { data, error: null };
    },
  });
  let previous = { cron: 64599, receipts: 5 };
  let cleared = null;
  let total = 0;
  let maximum = 0;
  const days = [];
  for (let day = 1; day <= 65; day++) {
    await run("INSERT INTO cron.job_run_details(status,end_time) SELECT 'succeeded', now()-interval '8 days' FROM generate_series(1,1440)");
    previous.cron += 1440;
    const start = batches.length;
    const result = await runSchedulerRetention(Date.now() + 20000);
    const count = batches.length - start;
    const remaining = previous.cron - 3;
    if (remaining === 0 && !cleared) cleared = day;
    assert.ok(count <= 3 && result.cronDeleted <= 3000);
    assert.equal(result.pruned, remaining === 0);
    assert.equal(result.receiptsDeleted, day === 1 ? 1 : 0);
    assert.equal(batches.slice(start).filter(b => b.include).length, 1);
    if (day > cleared && cleared) assert.equal(count, 2);
    total += result.cronDeleted;
    const wal = batches.slice(start).reduce((sum, b) => sum + b.wal, 0);
    maximum = Math.max(wal, maximum);
    days.push({day, remaining, count, wal});
  }
  assert.equal(cleared, 42);
  assert.equal(total, 64596 + 65 * 1440);
  assert.equal(previous.cron, 3);
  assert.equal(previous.receipts, 4);
  assert.equal((await run("SELECT count(*) FROM cron.job_run_details WHERE status='failed' OR status='running'")).rows[0].count, '2');
  assert.equal((await run("SELECT count(*) FROM public.scheduler_dispatch_receipts WHERE outcome IN ('accepted','dispatched','failed')")).rows[0].count, '3');
  assert.equal((await run("SELECT count(*) FROM public.scheduler_dispatch_receipts WHERE outcome='completed'")).rows[0].count, '1');
  assert.equal((await run("SELECT count(*) FROM cron.job_run_details WHERE status='succeeded'")).rows[0].count, '1');
  assert.equal((await runSchedulerRetention(Date.now())).pruned, false);
  console.log(JSON.stringify({ cleared, total, maximum, batches: batches.length, days: [days[0], days[40], days[41], days[42], days.at(-1)] }));
} finally {
  supabaseAdmin.rpc = originalRpc;
  await db.close();
}
