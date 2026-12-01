import assert from 'node:assert/strict';

// The fixture uses only synthetic connections and replaces both provider calls.
delete process.env.SUPABASE_SERVICE_ROLE_KEY;
const { CalendarSyncService } = await import('../src/lib/integrations/calendar/calendarSyncService');
const orgId = 'fixture-workspace';
const appointmentId = 'fixture-appointment';
const providers = ['google_calendar', 'microsoft_calendar'] as const;
const calls: string[] = [];
const originalGetAdapter = CalendarSyncService.getAdapter;
const originalGetConnections = CalendarSyncService.getActiveConnections;
let microsoftAvailable = false;

try {
  CalendarSyncService.getAdapter = provider => ({
    ...originalGetAdapter.call(CalendarSyncService, provider),
    createEvent: async () => ({ externalEventId: `event-${provider}` }),
    deleteEvent: async (_token: string, calendarId: string, eventId: string) => {
      assert.equal(calendarId, `calendar-${provider}`);
      assert.equal(eventId, `event-${provider}`);
      calls.push(provider);
      return provider === 'google_calendar' || microsoftAvailable;
    },
  }) as ReturnType<typeof originalGetAdapter>;
  for (const provider of providers) {
    await CalendarSyncService.registerConnection({
      id: provider, organizationId: orgId, provider, accountIdentifier: provider,
      externalCalendarId: `calendar-${provider}`, calendarName: provider,
      syncEnabled: true, accessToken: 'synthetic',
    });
  }
  const synced = await CalendarSyncService.syncAppointmentToExternal({
    id: appointmentId, start_time: '2026-12-10T10:00:00Z', end_time: '2026-12-10T11:00:00Z',
    customer_name: 'Fixture Customer',
  }, orgId);
  assert.deepEqual(synced.syncedProviders, [...providers]);
  assert.equal(await CalendarSyncService.cancelExternalAppointment(appointmentId, 'other-workspace'), true);
  assert.deepEqual(calls, []);
  const connections = await CalendarSyncService.getActiveConnections(orgId);
  CalendarSyncService.getActiveConnections = async () => connections.map(connection => ({
    ...connection, externalCalendarId: 'replacement-calendar',
  }));
  assert.equal(await CalendarSyncService.cancelExternalAppointment(appointmentId, orgId), false);
  assert.deepEqual(calls, []);
  CalendarSyncService.getActiveConnections = async () => [
    ...connections.map(connection => ({ ...connection, externalCalendarId: 'replacement-calendar' })),
    ...connections,
  ];
  assert.equal(await CalendarSyncService.cancelExternalAppointment(appointmentId, orgId), false);
  assert.deepEqual(calls, [...providers]);
  microsoftAvailable = true;
  assert.equal(await CalendarSyncService.cancelExternalAppointment(appointmentId, orgId), true);
  assert.deepEqual(calls, [...providers, 'microsoft_calendar']);
  console.log('Calendar cancellation fixture passed: mapped IDs, workspace scope, partial failure, targeted retry.');
} finally {
  CalendarSyncService.getAdapter = originalGetAdapter;
  CalendarSyncService.getActiveConnections = originalGetConnections;
  CalendarSyncService.clearInMemory();
}
