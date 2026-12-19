import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';

const db = new PGlite({ extensions: { btree_gist } });
const migrations = new URL('../supabase/migrations/', import.meta.url);
const owner = randomUUID();
const member = randomUUID();
const outsider = randomUUID();
const workspace = randomUUID();
const sibling = randomUUID();
const agent = randomUUID();
const secondAgent = randomUUID();
const siblingAgent = randomUUID();

type EnqueueResult = {
  code: string;
  id?: string;
  status?: string;
  scheduled_for?: string;
};

async function scalar<T>(sql: string, params: unknown[] = []): Promise<T> {
  const { rows } = await db.query<{ result: T }>(sql, params);
  assert.equal(rows.length, 1);
  return rows[0].result;
}

const due = '2001-01-01T00:00:00.000Z';
const future = new Date(Date.now() + 3_600_000).toISOString();

function enqueue(key: string, options: {
  actor?: string;
  org?: string;
  target?: string;
  scheduledFor?: string;
  limit?: number;
  plan?: string;
} = {}) {
  return scalar<EnqueueResult>(
    "select public.enqueue_fleet_execution($1,$2,$3,'Synthetic task',$4,$5,$6,$7) as result",
    [options.org ?? workspace, options.target ?? agent, options.actor ?? owner,
      options.scheduledFor ?? due, key, options.plan ?? 'starter', options.limit ?? 100],
  );
}

async function claim(worker: string, organization = workspace) {
  const { rows } = await db.query<{ id: string; attempts: number; job_type: string }>(
    'select id, attempts, job_type from public.claim_receptionist_jobs($1,10,60,$2)',
    [worker, organization],
  );
  return rows;
}

function control(action: string, options: { actor?: string; org?: string; agent?: string; job?: string } = {}) {
  return scalar<string>('select public.control_fleet_execution($1,$2,$3,$4,$5) as result',
    [options.org ?? workspace, options.actor ?? owner, action, options.agent ?? null, options.job ?? null]);
}

function configure(status: string) {
  return scalar<string>('select public.configure_fleet_agent($1,$2,$3,$4) as result',
    [workspace, owner, agent, status]);
}

function guard(job: string, worker: string) {
  return scalar<string>('select public.fleet_execution_guard($1,$2) as result', [job, worker]);
}

function begin(job: string, worker: string, limit = 100) {
  return scalar<string>("select public.fleet_begin_execution($1,$2,'starter',$3,$3) as result",
    [job, worker, limit]);
}

function settle(job: string, worker: string, outcome: string, details = {}, error: string | null = null) {
  return scalar<string>('select public.settle_fleet_execution($1,$2,$3,$4,$5) as result',
    [job, worker, outcome, error, JSON.stringify(details)]);
}

async function replayMigrations() {
  // Real PostgreSQL migrations with in-memory shims for hosted Supabase dependencies.
  await db.exec(`
    create extension btree_gist;
    create schema auth;
    create schema cron;
    create schema net;
    create schema vault;
    create schema extensions;
    create role authenticated;
    create role anon;
    create role service_role;
    create role supabase_auth_admin;
    create table auth.users (
      id uuid primary key default gen_random_uuid(), email text unique, created_at timestamptz default now(),
      raw_user_meta_data jsonb, raw_app_meta_data jsonb
    );
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    create function auth.role() returns text language sql stable as $$
      select coalesce(current_setting('request.jwt.claim.role', true), 'anon')
    $$;
    create function uuid_generate_v4() returns uuid language sql as $$ select gen_random_uuid() $$;
    create table cron.job(jobid bigint generated always as identity, jobname text, schedule text, command text);
    create function cron.unschedule(id bigint) returns boolean language sql as $$ select true $$;
    create function cron.schedule(n text, s text, c text) returns bigint language sql as $$
      insert into cron.job(jobname, schedule, command) values(n, s, c) returning jobid
    $$;
  `);
  const files = (await readdir(migrations)).filter(file => file.endsWith('.sql')).sort();
  for (const file of files) {
    const source = await readFile(new URL(file, migrations), 'utf8');
    const compatible = source
      .replace(/create\s+extension\s+if\s+not\s+exists\s+(?:"?(?:btree_gist|uuid-ossp|pgcrypto|pg_cron|pg_net|supabase_vault|vector)"?)\b"?[^;]*;/gi, '')
      .replace(/\bvector\(\d+\)/gi, 'text');
    try {
      await db.exec(compatible);
    } catch (cause) {
      throw new Error(`Migration failed in local replay: ${file}`, { cause });
    }
  }
}

try {
  await replayMigrations();
  await db.query('insert into auth.users(id) values ($1),($2),($3)', [owner, member, outsider]);
  await db.query(`insert into public.organizations(id,name,slug,plan) values
    ($1,'Fixture workspace','fleet-fixture','starter'),
    ($2,'Sibling workspace','fleet-sibling','starter')`, [workspace, sibling]);
  await db.query(`insert into public.organization_members(organization_id,user_id,role) values
    ($1,$3,'owner'),($1,$4,'member'),($2,$5,'owner')`, [workspace, sibling, owner, member, outsider]);
  await db.query(`insert into public.agents(id,organization_id,user_id,name,role,permissions) values
    ($1,$4,$6,'Fleet fixture','Receptionist',array[]::text[]),
    ($2,$4,$6,'Secondary fixture','Receptionist',array[]::text[]),
    ($3,$5,$7,'Sibling fixture','Receptionist',array[]::text[])`,
    [agent, secondAgent, siblingAgent, workspace, sibling, owner, outsider]);

  const scheduled = await enqueue('scheduled', { scheduledFor: future });
  assert.ok(scheduled.id, JSON.stringify(scheduled));
  const duplicate = await enqueue('scheduled', { scheduledFor: future });
  assert.equal(duplicate.id, scheduled.id);
  assert.equal(await scalar<number>('select count(*)::integer as result from receptionist_jobs where id = $1', [scheduled.id]), 1);
  assert.deepEqual(await claim('future-worker'), []);
  assert.equal((await enqueue('different-workspace', { target: siblingAgent })).id, undefined);
  assert.equal((await enqueue('different-actor', { actor: outsider })).id, undefined);
  assert.equal((await enqueue('changed-plan', { plan: 'growth' })).id, undefined);
  assert.equal((await enqueue('no-quota', { limit: 0 })).id, undefined);
  assert.equal(await scalar<string>("select to_char(public.next_fleet_schedule('09:30','Asia/Kolkata','2026-12-03 04:01:00+00') at time zone 'UTC','YYYY-MM-DD HH24:MI') as result"),
    '2026-12-04 04:00');
  console.log('Fleet enqueue passed: scheduling, duplicate resolution, workspace authorization and usage limits.');

  const immediate = await enqueue('immediate', { scheduledFor: future });
  assert.ok(immediate.id, JSON.stringify(immediate));
  assert.equal(await configure('paused'), 'ok');
  const receptionist = await scalar<string>(`insert into public.receptionist_jobs
    (organization_id, job_type, target_id, channel, recipient, scheduled_for, idempotency_key)
    values ($1, 'lead_followup', 'synthetic-target', 'web', 'synthetic-recipient', $2, 'synthetic-legacy')
    returning id as result`, [workspace, due]);
  assert.deepEqual(await claim('legacy-worker'), [{ id: receptionist, attempts: 1, job_type: 'lead_followup' }]);
  assert.equal(await scalar<boolean>("select public.complete_receptionist_job($1,'legacy-worker') as result", [receptionist]), true);
  await db.query('update public.receptionist_jobs set scheduled_for = $2 where id = $1', [immediate.id, due]);
  assert.equal(await configure('enabled'), 'ok');
  assert.deepEqual(await claim('first-worker'), [{ id: immediate.id, attempts: 1, job_type: 'agent_execution' }]);
  assert.deepEqual(await claim('concurrent-worker'), []);
  assert.equal(await guard(immediate.id, 'wrong-worker'), 'lost');
  assert.equal(await guard(immediate.id, 'first-worker'), 'allowed');
  assert.equal(await begin(immediate.id, 'first-worker', 0), 'limit_reached');
  assert.equal(await begin(immediate.id, 'first-worker'), 'allowed');
  const overlapping = await enqueue('overlapping', { target: secondAgent, limit: 100 });
  assert.ok(overlapping.id, JSON.stringify(overlapping));
  await db.query("update public.receptionist_jobs set claim_expires_at = clock_timestamp() - interval '1 second' where id = $1", [immediate.id]);
  assert.equal(await guard(immediate.id, 'first-worker'), 'lost');
  const recovered = await claim('recovery-worker');
  assert.ok(!recovered.some(row => row.id === immediate.id), JSON.stringify(recovered));
  assert.equal(await settle(immediate.id, 'first-worker', 'completed'), 'lost');
  assert.equal(await scalar<string>('select fleet_outcome as result from public.receptionist_jobs where id = $1', [immediate.id]), 'uncertain');
  assert.equal(await scalar<string>('select status as result from public.receptionist_jobs where id = $1', [immediate.id]), 'failed');
  const unsafeRetry = await scalar<EnqueueResult>(
    "select public.enqueue_fleet_execution($1,$2,$3,'ignored',now(),'retry-uncertain','starter',100,NULL,$4) as result",
    [workspace, agent, owner, immediate.id],
  );
  assert.equal(unsafeRetry.code, 'invalid_state', 'uncertain outcomes must not be retried without reconciliation');
  console.log('Fleet claims passed: started unknown outcomes are quarantined and stale workers are fenced.');

  await control('cancel', { actor: outsider, org: sibling, job: scheduled.id });
  assert.equal(await scalar<string>('select status as result from public.receptionist_jobs where id = $1', [scheduled.id]), 'pending');
  await control('cancel', { job: scheduled.id });
  assert.equal(await scalar<string>('select status as result from public.receptionist_jobs where id = $1', [scheduled.id]), 'cancelled');

  const guardJob = await enqueue('guard-test');
  assert.ok(guardJob.id);
  const guarded = await claim('guard-worker');
  assert.ok(guarded.some(row => row.id === guardJob.id));
  await control('stop', { actor: member });
  assert.equal(await guard(guardJob.id, 'guard-worker'), 'allowed');
  await control('stop');
  assert.equal((await enqueue('while-stopped')).id, undefined);
  assert.deepEqual(await claim('stopped-worker'), []);
  assert.equal(await guard(guardJob.id, 'guard-worker'), 'cancelled');
  await control('clear_stop');
  assert.equal(await scalar<string>('select status as result from public.receptionist_jobs where id = $1', [scheduled.id]), 'cancelled');
  const started = await enqueue('after-release');
  assert.ok(started.id, JSON.stringify(started));

  const isolated = await enqueue('sibling-execution', { org: sibling, actor: outsider, target: siblingAgent });
  assert.ok(isolated.id, JSON.stringify(isolated));
  assert.deepEqual(await claim('sibling-worker', sibling), [{ id: isolated.id, attempts: 1, job_type: 'agent_execution' }]);
  assert.equal(await begin(isolated.id, 'sibling-worker'), 'allowed');
  assert.equal(await settle(isolated.id, 'sibling-worker', 'awaiting_approval', { provider: 'nvidia' }), 'waiting_for_approval');
  assert.deepEqual(await claim('sibling-followup', sibling), [], 'approval-pending work must not be claimed again');
  assert.equal(await control('approve', { org: sibling, actor: owner, job: isolated.id }), 'forbidden');
  assert.equal(await control('approve', { org: sibling, actor: outsider, job: isolated.id }), 'ok');
  assert.equal(await scalar<string>('select status as result from public.receptionist_jobs where id = $1', [isolated.id]), 'completed');
  assert.deepEqual(await claim('sibling-after-approval', sibling), []);
  const unstarted = await enqueue('unstarted-recovery', { org: sibling, actor: outsider, target: siblingAgent });
  assert.ok(unstarted.id);
  assert.deepEqual(await claim('unstarted-worker', sibling), [{ id: unstarted.id, attempts: 1, job_type: 'agent_execution' }]);
  await db.query("update public.receptionist_jobs set claim_expires_at = clock_timestamp() - interval '1 second' where id = $1", [unstarted.id]);
  assert.deepEqual(await claim('unstarted-recovery-worker', sibling), [{ id: unstarted.id, attempts: 2, job_type: 'agent_execution' }]);
  await db.query("update public.organization_members set role='member' where organization_id=$1 and user_id=$2", [sibling, outsider]);
  assert.equal(await guard(unstarted.id, 'unstarted-recovery-worker'), 'invalid', 'revoked requester must fail the live guard');
  await db.query("update public.organization_members set role='owner' where organization_id=$1 and user_id=$2", [sibling, outsider]);
  assert.equal(await begin(unstarted.id, 'unstarted-recovery-worker'), 'allowed');
  assert.equal(await settle(unstarted.id, 'unstarted-recovery-worker', 'failed'), 'failed');
  const expiredApproval = await enqueue('expired-approval', { org: sibling, actor: outsider, target: siblingAgent });
  assert.ok(expiredApproval.id);
  assert.deepEqual(await claim('expiry-worker', sibling), [{ id: expiredApproval.id, attempts: 1, job_type: 'agent_execution' }]);
  assert.equal(await begin(expiredApproval.id, 'expiry-worker'), 'allowed');
  assert.equal(await settle(expiredApproval.id, 'expiry-worker', 'awaiting_approval', { provider: 'nvidia' }), 'waiting_for_approval');
  await db.query("update public.receptionist_jobs set fleet_approval_expires_at=clock_timestamp()-interval '1 second' where id=$1", [expiredApproval.id]);
  assert.deepEqual(await claim('expiry-recovery-worker', sibling), []);
  assert.equal(await scalar<string>('select fleet_approval_status as result from public.receptionist_jobs where id=$1', [expiredApproval.id]), 'expired');
  assert.equal(await control('approve', { org: sibling, actor: outsider, job: expiredApproval.id }), 'invalid_state');
  console.log('Fleet controls passed: tenant-scoped cancellation, emergency stop, role checks and terminal-job preservation.');

  const { rows: grants } = await db.query<{ name: string; anon: boolean; authenticated: boolean; worker: boolean }>(`
    select proname as name, has_function_privilege('anon', oid, 'execute') as anon,
      has_function_privilege('authenticated', oid, 'execute') as authenticated,
      has_function_privilege('service_role', oid, 'execute') as worker
    from pg_proc
    where pronamespace = 'public'::regnamespace and proname = any($1::text[])
    order by proname`,
    [['claim_receptionist_jobs', 'configure_fleet_agent', 'control_fleet_execution',
      'enqueue_fleet_execution', 'fleet_begin_execution', 'fleet_execution_guard', 'settle_fleet_execution']],
  );
  assert.equal(grants.length, 9);
  assert.equal(grants.filter(row => row.name === 'fleet_begin_execution').length, 2, 'both execution signatures must be restricted');
  assert.ok(grants.every(row => !row.anon && !row.authenticated && row.worker), JSON.stringify(grants));
  await db.exec('grant usage on schema public to authenticated; grant select on public.organization_members to authenticated; grant select, update on public.agents to authenticated');
  await db.exec(`set role authenticated; set request.jwt.claim.sub = '${owner}';`);
  const { rows: visibleJobs } = await db.query<{ id: string }>('select id from public.receptionist_jobs');
  assert.deepEqual(visibleJobs.map(job => job.id), [receptionist]);
  await assert.rejects(db.query('update public.agents set fleet_paused = true where id = $1', [agent]),
    /Fleet configuration requires the server API/);
  await db.exec(`set request.jwt.claim.sub = '${member}';`);
  assert.equal((await db.query('update public.agents set is_active = false where id = $1', [agent])).affectedRows, 0);
  await db.exec('reset role; reset request.jwt.claim.sub;');
  console.log('Fleet worker and control RPCs are reserved for service_role.');
} finally {
  await db.close();
}
