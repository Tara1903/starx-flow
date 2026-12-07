import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { invitedWorkspace, personalWorkspace, startFixture, tables } from './fixture.mjs';

const origin = 'http://127.0.0.1:3243';
const fixture = await startFixture();
let browser;
try {
  const workspace = personalWorkspace.id;
  const other = invitedWorkspace.id;
  const endpoint = `${origin}/api/booking/${workspace}`;
  const date = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
  const weekday = new Intl.DateTimeFormat('en', { timeZone: 'UTC', weekday: 'long' }).format(new Date(date)).toLowerCase();
  const schedule = { [weekday]: { open: '09:30', close: '12:30', closed: false } };
  const services = [{ id: 'short', name: 'Trim', durationMinutes: 30 }, { id: 'long', name: 'Full Treatment', durationMinutes: 90 }];
  const owner = tables.get('organization_members')[0].user_id;
  tables.get('organizations').push(invitedWorkspace);
  tables.get('organization_members').push({ organization_id: other, user_id: owner, role: 'owner' });
  const profiles = [workspace, other].map(organization_id => ({
    organization_id, business_name: 'Fixture Studio', timezone: 'Asia/Kolkata', opening_hours: schedule, services,
  }));
  tables.set('business_receptionist_profiles', profiles);
  tables.set('appointments', [{
    id: '1ac5919c-b158-4454-af85-0bb67be34505', organization_id: workspace, status: 'scheduled',
    start_time: `${date}T03:00:00Z`, end_time: `${date}T04:30:00Z`,
  }]);

  const own = await fetch(`${endpoint}?date=${date}&service=Full%20Treatment`);
  assert.equal(own.status, 200);
  assert.deepEqual((await own.json()).availableSlots, ['10:30 - 12:00']);
  const neighbor = await fetch(`${origin}/api/booking/${other}?date=${date}&service=Full%20Treatment`);
  assert.equal(neighbor.status, 200);
  assert.deepEqual((await neighbor.json()).availableSlots, ['09:30 - 11:00', '10:30 - 12:00']);

  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.goto(`${origin}/book/${workspace}`);
  await page.getByRole('option', { name: /Full Treatment/ }).waitFor({ state: 'attached' });
  await page.getByLabel('Preferred Date').fill(date);
  await page.getByLabel('Service').selectOption('Full Treatment');
  await page.getByRole('button', { name: '10:30 - 12:00', exact: true }).waitFor();
  assert.equal(await page.getByRole('button', { name: '11:30 - 12:00', exact: true }).count(), 0);

  const payload = { customerName: 'Fixture Guest', customerEmail: 'guest@example.test', serviceName: 'Full Treatment', date, startHour: '10:30' };
  const create = (body, key) => fetch(endpoint, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key }, body: JSON.stringify(body),
  });
  assert.equal((await create({ ...payload, startHour: '09:30' }, 'overlap-attempt')).status, 409);
  assert.equal((await create({ ...payload, startHour: '11:30' }, 'outside-hours')).status, 422);
  assert.equal((await create({ ...payload, serviceName: 'Unlisted' }, 'unknown-service')).status, 422);
  const response = await create(payload, 'valid-reservation');
  assert.equal(response.status, 201);
  const appointment = await response.json();
  assert.equal(appointment.startTime, `${date}T05:00:00.000Z`);
  assert.equal(appointment.endTime, `${date}T06:30:00.000Z`);
  assert.equal(tables.get('appointments').find(row => row.id === appointment.appointmentId).timezone, 'Asia/Kolkata');
  profiles[0].opening_hours = { [weekday]: { closed: true } };
  const retry = await create(payload, 'valid-reservation');
  assert.equal(retry.status, 200);
  assert.equal((await retry.json()).appointmentId, appointment.appointmentId);
  assert.equal((await create({ ...payload, customerName: 'Different Guest' }, 'valid-reservation')).status, 422);
  assert.ok(appointment.managementToken);
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  assert.equal((await fetch(`${origin}/api/booking/${other}`, {
    headers: { 'x-booking-management-token': appointment.managementToken },
  })).status, 404);
  assert.equal((await fetch(endpoint, {
    headers: { 'x-booking-management-token': appointment.confirmationCode },
  })).status, 404);
  profiles[0].opening_hours = schedule;
  await page.goto(`${origin}/book/${workspace}#manage=${appointment.managementToken}`);
  await page.getByRole('heading', { name: 'Appointment Confirmed' }).waitFor();
  const nextDate = new Date(Date.parse(date) + 7 * 86400000).toISOString().slice(0, 10);
  await page.getByLabel('New appointment date').fill(nextDate);
  await page.getByRole('button', { name: 'Find available times' }).click();
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: '09:30 - 11:00', exact: true }).click();
  await page.getByRole('status').filter({ hasText: 'Your appointment was rescheduled.' }).waitFor();
  const moved = tables.get('appointments').find(row => row.id === appointment.appointmentId);
  assert.equal(moved.start_time, `${nextDate}T04:00:00.000Z`);
  assert.equal(moved.end_time, `${nextDate}T05:30:00.000Z`);
  assert.equal((await fetch(endpoint, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', 'x-booking-management-token': appointment.managementToken },
    body: JSON.stringify({ action: 'reschedule', date: nextDate, startHour: '10:30', expectedStartTime: appointment.startTime }),
  })).status, 409);
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Cancel appointment' }).click();
  await page.getByRole('heading', { name: 'Appointment Cancelled' }).waitFor();
  await page.reload();
  await page.getByRole('heading', { name: 'Appointment Cancelled' }).waitFor();
  assert.deepEqual((await (await fetch(`${endpoint}?date=${date}&service=Full%20Treatment`)).json()).availableSlots, ['10:30 - 12:00']);
  assert.equal((await create(payload, 'valid-reservation')).status, 409);

  // Isolated /book/demo demonstration flow (stateless, zero DB writes)
  const demoEndpoint = `${origin}/api/booking/demo`;
  const demoGet = await fetch(`${demoEndpoint}?date=${date}`);
  assert.equal(demoGet.status, 200);
  const demoInfo = await demoGet.json();
  assert.equal(demoInfo.isDemo, true);
  assert.equal(demoInfo.organizationId, 'demo');
  assert.equal((await fetch(demoEndpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ customerName: 'Demo Visitor', customerEmail: 'demo@example.test', serviceName: demoInfo.services[0].name, date, startHour: '12:00' }),
  })).status, 409);
  const demoCreate = await fetch(demoEndpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ customerName: 'Demo Visitor', customerEmail: 'demo@example.test', serviceName: demoInfo.services[0].name, date, startHour: '10:30' }),
  });
  assert.equal(demoCreate.status, 201);
  const demoCreated = await demoCreate.json();
  assert.equal(demoCreated.simulated, true);
  assert.ok(demoCreated.managementToken?.startsWith('demo.'));
  await page.goto(`${origin}/book/demo#manage=${demoCreated.managementToken}`);
  await page.getByText('Isolated Interactive Demonstration').waitFor();
  await page.getByRole('heading', { name: 'Appointment Confirmed' }).waitFor();
  console.log('Public booking fixture passed: tenant scoping, overlap, UTC persistence, booking changes, /book/demo sandbox and replay.');
} finally {
  await browser?.close();
  fixture.closeAllConnections();
  await new Promise(resolve => fixture.close(resolve));
}
