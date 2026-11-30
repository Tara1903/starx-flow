// Uses only the disposable Supabase HTTP fixture and a local Next production build.
import assert from 'node:assert/strict';
import { email, failures, password, personalWorkspace, startFixture, tables } from './fixture.mjs';

const origin = 'http://127.0.0.1:3243';
const fixture = await startFixture();
try {
  const login = await fetch('http://127.0.0.1:3242/auth/v1/token?grant_type=password', {
    method: 'POST', body: JSON.stringify({ email, password }),
  });
  assert.equal(login.status, 200);
  const headers = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (await login.json()).access_token };
  const configuration = await fetch(origin + '/api/receptionist/settings', {
    method: 'PUT', headers, body: JSON.stringify({ businessName: 'QA Reception', timezone: 'UTC' }),
  });
  assert.equal(configuration.status, 200);
  assert.equal(tables.get('business_receptionist_profiles')?.[0]?.business_name, 'QA Reception');
  const invite = email => fetch(origin + '/api/team', {
    method: 'POST', headers, body: JSON.stringify({ email, role: 'member' }),
  });
  const newInvite = await invite('colleague@example.test');
  assert.equal(newInvite.status, 201);
  assert.equal((await newInvite.json()).emailDispatched, false);
  assert.equal((await invite('COLLEAGUE@example.test')).status, 409);
  assert.equal((await invite('another@example.test')).status, 201);
  assert.equal((await invite('over-limit@example.test')).status, 402);

  const sendIntake = () => fetch(origin + '/api/chat', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ organizationId: personalWorkspace.id, message: 'Please let me speak to a human.' }),
  });
  failures.add('POST rpc/admit_workspace_web_chat');
  try {
    assert.equal((await sendIntake()).status, 503);
    assert.equal(tables.get('conversations')?.length || 0, 0);
  } finally {
    failures.delete('POST rpc/admit_workspace_web_chat');
  }
  const intake = await sendIntake();
  assert.equal(intake.status, 200);
  const conversation = await intake.json();
  assert.equal(conversation.requiresHandoff, true);
  assert.ok(tables.get('messages')?.some(row => row.conversation_id === conversation.conversationId && row.direction === 'inbound'));
  const stored = tables.get('conversations')?.find(row => row.id === conversation.conversationId);
  assert.equal(stored?.organization_id, personalWorkspace.id);
  assert.equal(stored?.control_mode, 'human');
  const usage = await fetch(origin + '/api/usage/summary', { headers });
  assert.equal(usage.status, 200);
  assert.equal((await usage.json()).summary.metrics.web_chat_messages.currentUsage, 1);

  const appointmentDraft = {
    customer_name: 'QA Visitor', service_name: 'Consultation', timezone: 'UTC',
    start_time: new Date(Date.now() + 86400000).toISOString(),
    end_time: new Date(Date.now() + 88200000).toISOString(),
  };
  const booking = await fetch(origin + '/api/appointments', {
    method: 'POST', headers, body: JSON.stringify(appointmentDraft),
  });
  assert.equal(booking.status, 201);
  const appointment = (await booking.json()).appointment;
  const calendar = await fetch(origin + '/api/appointments', { headers });
  assert.equal(calendar.status, 200);
  assert.ok((await calendar.json()).appointments.some(row => row.id === appointment.id && row.organization_id === personalWorkspace.id));
  console.log('Primary fixture journey passed: receptionist activation, guest handoff, durable booking and calendar readback.');
} finally {
  fixture.closeAllConnections();
  await new Promise(resolve => fixture.close(resolve));
}
