import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

process.env.SUPABASE_URL = 'http://127.0.0.1:9';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'local-disposable-service-role';

const db = new PGlite();
const org = randomUUID();
const neighbor = randomUUID();
const oldFetch = globalThis.fetch;
let rejectAck = false;
const rpcCalls: string[] = [];
try {
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create table receptionist_jobs (
      id uuid default gen_random_uuid() primary key, organization_id uuid, status text default 'pending',
      attempts int default 0, max_attempts int default 3, worker_id text, claim_expires_at timestamptz,
      scheduled_for timestamptz default now(), updated_at timestamptz, completed_at timestamptz, last_error text
    );
  `);
  await db.exec(await readFile(new URL('../supabase/migrations/20261130164600_fence_job_acknowledgements_and_release_unused_claims.sql', import.meta.url), 'utf8'));
  const { rows: inserted } = await db.query<{ id: string }>(`insert into receptionist_jobs(organization_id)
    values ($1), ($1), ($2) returning id`, [org, neighbor]);
  const [first, second, other] = inserted.map(row => row.id);
  const queryValue = async <T>(sql: string, values: unknown[]) =>
    (await db.query<{ result: T }>(sql, values)).rows[0].result;
  const claim = (worker: string, scope: string) =>
    db.query<{ id: string; attempts: number; claim_expires_at: string }>('select * from claim_receptionist_jobs($1, 5, 60, $2)', [worker, scope]);
  assert.deepEqual(new Set((await claim('worker-a', org)).rows.map(row => row.id)), new Set([first, second]));
  assert.equal(await queryValue('select release_unstarted_receptionist_jobs($1, $2) as result', ['worker-b', [second]]), 0);
  assert.equal(await queryValue('select release_unstarted_receptionist_jobs($1, $2) as result', ['worker-a', [second, other]]), 1);

  const reclaimed = (await claim('worker-b', org)).rows[0];
  assert.equal(reclaimed.id, second);
  assert.equal(reclaimed.attempts, 1);
  assert.equal(await queryValue('select complete_receptionist_job($1, $2) as result', [second, 'worker-a']), false);
  assert.equal(await queryValue('select fail_receptionist_job($1, $2, $3, 30) as result', [second, 'worker-a', 'Previous worker']), false);
  assert.equal(await queryValue('select complete_receptionist_job($1, $2) as result', [second, 'worker-b']), true);
  assert.equal(await queryValue('select fail_receptionist_job($1, $2, $3, 30) as result', [second, 'worker-b', 'Already completed']), false);

  globalThis.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input);
    assert.equal(url.origin, 'http://127.0.0.1:9');
    const name = url.pathname.split('/').at(-1)!;
    rpcCalls.push(name);
    if (name === 'appointments') {
      assert.equal(url.searchParams.get('id'), `eq.${first}`);
      assert.equal(url.searchParams.get('organization_id'), `eq.${org}`);
      return Response.json([{ status: 'cancelled' }]);
    }
    if (name === 'receptionist_jobs') return Response.json({ message: 'Storage unavailable' }, { status: 503 });
    const args = JSON.parse(String(init?.body));
    if (name === 'complete_receptionist_job') {
      return Response.json(rejectAck ? false : await queryValue('select complete_receptionist_job($1, $2) as result', [args.p_job_id, args.p_worker_id]));
    }
    if (name === 'fail_receptionist_job') {
      assert.equal(args.p_retry_delay_seconds, 30);
      return Response.json(await queryValue('select fail_receptionist_job($1, $2, $3, $4) as result', [
        args.p_job_id, args.p_worker_id, args.p_error, args.p_retry_delay_seconds,
      ]));
    }
    throw new Error('Unexpected endpoint in local fixture');
  };
  const { ReceptionistJobScheduler: jobs } = await import('../src/lib/jobs/receptionistJobScheduler');
  await assert.rejects(jobs.scheduleJob({
    organizationId: org, jobType: 'appointment_reminder', targetId: 'local', recipient: 'fixture', channel: 'web',
  }), /Could not persist/);
  assert.deepEqual(jobs.getInMemoryJobs(), []);

  const job = {
    id: first, organizationId: org, jobType: 'delivery_retry', targetId: 'test', channel: 'web', recipient: 'fixture',
    payload: {}, status: 'processing', scheduledFor: new Date().toISOString(), claimExpiresAt: new Date(Date.now() + 60_000).toISOString(),
    workerId: 'worker-a', attempts: 1, maxAttempts: 3, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
  } as const;
  rejectAck = true;
  const unacknowledged = await jobs.processJob(job, 'worker-a', async () => ({ success: true }));
  assert.equal(unacknowledged.completed, false);
  assert.deepEqual(rpcCalls, ['receptionist_jobs', 'complete_receptionist_job']);
  const retryable = await jobs.processJob(job, 'worker-a', async () => ({ success: false, error: 'Temporary delivery error' }));
  assert.equal(retryable.terminalFailure, false);
  assert.equal(await queryValue('select status as result from receptionist_jobs where id = $1', [first]), 'pending');

  await db.query('update receptionist_jobs set scheduled_for = now() where id = $1', [first]);
  const [reminderClaim] = (await claim('reminder-worker', org)).rows;
  assert.equal(reminderClaim.id, first);
  rejectAck = false;
  let sends = 0;
  const suppressed = await jobs.processJob({
    ...job, jobType: 'appointment_reminder', targetId: first, workerId: 'reminder-worker',
    claimExpiresAt: reminderClaim.claim_expires_at,
  }, 'reminder-worker', async () => {
    sends++;
    return { success: true };
  });
  assert.equal(suppressed.completed, true);
  assert.equal(sends, 0);
  assert.deepEqual(rpcCalls.slice(-2), ['appointments', 'complete_receptionist_job']);

  await db.query("update receptionist_jobs set status = 'processing', attempts = max_attempts, claim_expires_at = now() - interval '1 minute' where id = $1", [first]);
  assert.equal(await queryValue('select complete_receptionist_job($1, $2) as result', [first, 'worker-a']), false);
  assert.equal((await claim('neighbor-worker', neighbor)).rows[0].id, other);
  assert.equal(await queryValue('select status as result from receptionist_jobs where id = $1', [first]), 'processing');
  assert.equal((await claim('worker-c', org)).rows.length, 0);
  assert.equal(await queryValue('select status as result from receptionist_jobs where id = $1', [first]), 'failed');
  assert.equal(await queryValue("select has_function_privilege('authenticated', 'release_unstarted_receptionist_jobs(text,uuid[])', 'execute') as result", []), false);
  console.log('Queue lease recovery passed: scoped claims, released attempts, stale acknowledgements, storage failures, backoff and expired final attempts.');
} finally {
  globalThis.fetch = oldFetch;
  await db.close();
}
