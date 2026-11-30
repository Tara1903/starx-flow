import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';

const org = '11111111-1111-4111-8111-111111111111';
const otherOrg = '22222222-2222-4222-8222-222222222222';
const owner = '33333333-3333-4333-8333-333333333333';
const teammate = '44444444-4444-4444-8444-444444444444';
const otherOwner = '55555555-5555-4555-8555-555555555555';
const lead = '66666666-6666-4666-8666-666666666666';

const db = new PGlite({ extensions: { btree_gist } });
try {
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role;
    create table public.organization_members (organization_id uuid not null, user_id uuid not null);
    create table public.leads (id uuid primary key, organization_id uuid not null);
    create table public.appointments (
      id uuid primary key default gen_random_uuid(),
      user_id uuid not null, organization_id uuid, lead_id uuid references public.leads(id),
      customer_name text not null, customer_phone text, customer_email text, service_name text not null,
      start_time timestamptz not null, end_time timestamptz not null, timezone text not null,
      status text not null, notes text, reminder_sent boolean not null default false,
      created_at timestamptz not null default now(), updated_at timestamptz not null default now()
    );
  `);
  await db.query('insert into public.organization_members values ($1,$2), ($1,$3), ($4,$5)', [org, owner, teammate, otherOrg, otherOwner]);
  await db.query('insert into public.leads values ($1,$2)', [lead, otherOrg]);
  const migration = await readFile(new URL('../supabase/migrations/20261130161957_reserve_workspace_appointments_atomically.sql', import.meta.url), 'utf8');
  await db.exec(migration);

  const reserve = async (userId: string, orgId: string, startHour: string, endHour: string, leadId?: string, requestKey?: string, requestHash?: string) => {
    const { rows } = await db.query<{ result: { success: boolean; error?: string; deduplicated?: boolean; appointment?: { id: string; status: string; booking_request_key?: string } } }>(`
      select public.book_appointment_atomic(
        $1::uuid, $2::uuid, $3::uuid, 'Fixture', null, null, 'Consultation',
        $4::timestamptz, $5::timestamptz, 'UTC', null, 'scheduled', $6, $7
      ) as result
    `, [userId, orgId, leadId ?? null, `2026-12-05T${startHour}:00Z`, `2026-12-05T${endHour}:00Z`, requestKey ?? null, requestHash ?? null]);
    return rows[0].result;
  };

  const booked = await reserve(owner, org, '10:00', '11:00');
  assert.equal(booked.success, true);
  assert.equal(booked.appointment?.status, 'scheduled');
  assert.ok(booked.appointment?.id);
  assert.equal((await reserve(teammate, org, '10:30', '11:30')).error, 'SLOT_CONFLICT');
  assert.equal((await reserve(teammate, org, '11:00', '12:00')).success, true);
  assert.equal((await reserve(otherOwner, otherOrg, '10:30', '11:30')).success, true);
  assert.equal((await reserve(otherOwner, org, '13:00', '14:00')).error, 'MEMBERSHIP_REQUIRED');
  assert.equal((await reserve(owner, org, '13:00', '14:00', lead)).error, 'INVALID_LEAD');
  assert.equal((await reserve(owner, org, '14:00', '13:00')).error, 'INVALID_RESERVATION');
  const initial = await reserve(owner, org, '13:00', '14:00', undefined, 'request-key', 'payload-a');
  assert.equal(initial.deduplicated, false);
  assert.equal(initial.appointment?.booking_request_key, undefined);
  const replay = await reserve(owner, org, '13:00', '14:00', undefined, 'request-key', 'payload-a');
  assert.equal(replay.deduplicated, true);
  assert.equal(replay.appointment?.id, initial.appointment?.id);
  assert.equal((await reserve(owner, org, '14:00', '15:00', undefined, 'request-key', 'payload-b')).error, 'IDEMPOTENCY_KEY_REUSED');

  await assert.rejects(db.query('update public.appointments set start_time = $1 where organization_id = $2 and user_id = $3', [
    '2026-12-05T10:30:00Z', org, teammate,
  ]), { code: '23P01' });
  await db.query("update public.appointments set status = 'cancelled' where id = $1", [booked.appointment?.id]);
  assert.equal((await reserve(teammate, org, '10:00', '11:00')).success, true);

  const permissions = await db.query<{ anon: boolean; authenticated: boolean; service: boolean }>(`
    select
      has_function_privilege('anon', p.oid, 'execute') as anon,
      has_function_privilege('authenticated', p.oid, 'execute') as authenticated,
      has_function_privilege('service_role', p.oid, 'execute') as service
    from pg_proc p where p.proname = 'book_appointment_atomic'
  `);
  assert.deepEqual(permissions.rows, [{ anon: false, authenticated: false, service: true }]);
  console.log('Atomic appointment migration passed: committed row, workspace overlap, adjacency, tenant isolation, invalid inputs, durable replay, update conflict, released slot, and service-role grants.');
} finally {
  await db.close();
}
