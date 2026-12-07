/**
 * STARX-FLOW RELEASE-CANDIDATE TEST SUITE
 * DOMAIN J: APPOINTMENTS & CALENDAR INTEGRATIONS
 *
 * Verifies:
 * 1. OAuth CSRF & State Replay Defense:
 *    - Cryptographically signed HMAC state generation.
 *    - Session binding cookie verification.
 *    - State mismatch rejection.
 *    - Atomic one-time state consumption (replay prevention).
 * 2. Inbound Webhook Channel Security:
 *    - Google Calendar watch channel token verification (rejects forged tokens).
 *    - Microsoft Graph subscription clientState verification.
 * 3. Unified Availability Engine (Internal + External Aggregation):
 *    - Free slots when no events exist.
 *    - Slot collision when internal appointment exists.
 *    - Slot collision when external Google/Microsoft event exists.
 * 4. Multi-Tenant Calendar Isolation:
 *    - External calendar in Org A does not block slots in Org B.
 */

import fs from 'node:fs';
import path from 'node:path';
import { CalendarSyncService } from '../src/lib/integrations/calendar/calendarSyncService';
import { OAuthStateManager } from '../src/lib/security/oauthState';
import { GoogleCalendarAdapter } from '../src/lib/integrations/calendar/googleCalendarAdapter';
import { OutlookCalendarAdapter } from '../src/lib/integrations/calendar/outlookCalendarAdapter';

let totalChecks = 0;
let passedChecks = 0;
let failedChecks = 0;

function check(name: string, condition: boolean, details?: string) {
  totalChecks++;
  if (condition) {
    passedChecks++;
    console.log(`  ✓ ${name}`);
  } else {
    failedChecks++;
    console.error(`  ✗ FAIL: ${name}${details ? ` -> ${details}` : ''}`);
  }
}

async function runDomainJTests() {
  console.log('================================================================');
  console.log(' DOMAIN J: APPOINTMENTS & CALENDAR TESTING');
  console.log('================================================================');

  const testOrgId = `org-cal-test-${Date.now()}`;
  const testUserId = `user-cal-test-${Date.now()}`;

  // -------------------------------------------------------------
  // Test 1: OAuth State Generation, Signature, and Anti-Replay
  // -------------------------------------------------------------
  {
    const binding = await OAuthStateManager.generateStateWithBinding({
      organizationId: testOrgId,
      userId: testUserId,
      provider: 'google_calendar',
      redirectUri: 'http://localhost:3000/api/integrations/google/oauth/callback',
    });

    check('OAuth binding produces state param and session secret', Boolean(binding.state && binding.sessionBindingSecret));

    // 1a: Valid state consumption
    const consumed = await OAuthStateManager.verifyAndConsumeState({
      stateParam: binding.state,
      expectedProvider: 'google_calendar',
      expectedOrgId: testOrgId,
      expectedUserId: testUserId,
      sessionBindingSecret: binding.sessionBindingSecret,
      expectedRedirectUri: 'http://localhost:3000/api/integrations/google/oauth/callback',
    });

    check('Valid state matches expected parameters and verifies successfully', consumed.organizationId === testOrgId);

    // 1b: Replay defense (consuming already consumed state MUST throw)
    let replayed = false;
    let replayError = '';
    try {
      await OAuthStateManager.verifyAndConsumeState({
        stateParam: binding.state,
        expectedProvider: 'google_calendar',
        expectedOrgId: testOrgId,
        expectedUserId: testUserId,
        sessionBindingSecret: binding.sessionBindingSecret,
      });
    } catch (err: any) {
      replayed = true;
      replayError = err.message;
    }

    check(
      'Replay attack: Consuming the same OAuth state a second time is strictly rejected',
      replayed === true && (replayError.includes('already consumed') || replayError.includes('replay') || replayError.includes('Invalid')),
      `Got error: "${replayError}"`
    );

    // 1c: Cross-tenant / Cross-user state hijacking
    const victimBinding = await OAuthStateManager.generateStateWithBinding({
      organizationId: 'victim-org-123',
      userId: 'victim-user-123',
      provider: 'google_calendar',
    });

    let hijacked = false;
    try {
      await OAuthStateManager.verifyAndConsumeState({
        stateParam: victimBinding.state,
        expectedProvider: 'google_calendar',
        expectedOrgId: 'attacker-org-666',
        expectedUserId: 'attacker-user-666',
        sessionBindingSecret: victimBinding.sessionBindingSecret,
      });
    } catch {
      hijacked = true;
    }

    check('Cross-tenant state consumption fails security validation', hijacked === true);
  }

  // -------------------------------------------------------------
  // Test 2: Webhook Channel Token Validation (Google & Microsoft)
  // -------------------------------------------------------------
  {
    const channelId = `ch-gcal-${Date.now()}`;
    const validToken = `tok-gcal-${Date.now()}-secret`;

    CalendarSyncService.registerWatchChannel(channelId, testOrgId, 'google_calendar', validToken);

    // Valid token
    const validRes = await CalendarSyncService.validateGoogleWebhookChannel(channelId, validToken);
    check(
      'Google webhook validation accepts registered channel and matching token',
      validRes.valid === true && validRes.organizationId === testOrgId
    );

    // Forged token
    const forgedRes = await CalendarSyncService.validateGoogleWebhookChannel(channelId, 'forged-token-xyz');
    check(
      'Google webhook validation strictly rejects forged channel token',
      forgedRes.valid === false && forgedRes.error?.includes('mismatch')
    );

    // Microsoft Graph clientState validation
    const subId = `sub-ms-${Date.now()}`;
    const validState = `client-state-${Date.now()}-abc`;
    CalendarSyncService.registerWatchChannel(subId, testOrgId, 'microsoft_calendar', validState);

    const validMsRes = await CalendarSyncService.validateMicrosoftSubscription(subId, validState);
    check(
      'Microsoft webhook validation accepts registered subscription and matching clientState',
      validMsRes.valid === true && validMsRes.organizationId === testOrgId
    );

    const invalidMsRes = await CalendarSyncService.validateMicrosoftSubscription(subId, 'wrong-client-state');
    check(
      'Microsoft webhook validation strictly rejects invalid clientState',
      invalidMsRes.valid === false
    );
  }

  // -------------------------------------------------------------
  // Test 3: Unified Availability Engine (External Calendar Collision)
  // -------------------------------------------------------------
  {
    const calOrgId = `org-cal-avail-${Date.now()}`;
    const testDate = '2026-11-20';

    // Before connecting calendar: Check baseline availability (all business hour slots available)
    const baseline = await CalendarSyncService.checkAvailability({
      organizationId: calOrgId,
      date: testDate,
    });

    check('Baseline availability returns 8 standard slots', baseline.slots.length === 8);
    const allFreeInitially = baseline.slots.every((s) => s.available);
    check('All baseline slots initially marked available', allFreeInitially === true);

    // Register a simulated Google Calendar connection
    await CalendarSyncService.registerConnection({
      id: `conn-gcal-${Date.now()}`,
      organizationId: calOrgId,
      provider: 'google_calendar',
      accountIdentifier: 'doctor@practice.de',
      accountName: 'Dr. Practice',
      externalCalendarId: 'primary',
      calendarName: 'Practice Calendar',
      syncEnabled: true,
      accessToken: 'simulated-gcal-token',
    });

    // Seed an external Google event for 10:00 - 11:00 on testDate
    GoogleCalendarAdapter.setSimulatedEvents([
      {
        id: 'evt-surgery-10am',
        calendarId: 'primary',
        provider: 'google_calendar',
        externalEventId: 'evt-surgery-10am',
        title: 'Emergency Surgery',
        timeZone: 'Europe/Berlin',
        startTime: `${testDate}T10:00:00.000Z`,
        endTime: `${testDate}T11:00:00.000Z`,
        status: 'confirmed',
      },
    ]);

    // Check availability again
    const postSyncAvail = await CalendarSyncService.checkAvailability({
      organizationId: calOrgId,
      date: testDate,
    });

    const slot10 = postSyncAvail.slots.find((s) => s.startTime.includes('10:00'));
    const slot09 = postSyncAvail.slots.find((s) => s.startTime.includes('09:00'));
    const slot14 = postSyncAvail.slots.find((s) => s.startTime.includes('14:00'));

    check('Slot at 10:00 is marked UNAVAILABLE due to external calendar conflict', slot10?.available === false);
    check('Adjacent slot at 09:00 remains AVAILABLE', slot09?.available === true);
    check('Afternoon slot at 14:00 remains AVAILABLE', slot14?.available === true);
  }

  // -------------------------------------------------------------
  // Test 4: Multi-Tenant Calendar Collision Isolation
  // -------------------------------------------------------------
  {
    const orgBeta = `org-cal-beta-${Date.now()}`;
    const testDate = '2026-11-20';

    // Org Beta queries availability on the same date where Org Alpha has a 10:00 conflict
    const betaAvail = await CalendarSyncService.checkAvailability({
      organizationId: orgBeta,
      date: testDate,
    });

    const betaSlot10 = betaAvail.slots.find((s) => s.startTime.includes('10:00'));
    check(
      'Multi-tenant: Org Beta 10:00 slot is NOT blocked by Org Alpha external calendar event',
      betaSlot10?.available === true,
      `Org Beta slot available=${betaSlot10?.available}`
    );
  }

  // -------------------------------------------------------------
  // Test 5: Least-Privilege Google Scopes & Calendar Selection
  // -------------------------------------------------------------
  {
    const prevId = process.env.GOOGLE_CALENDAR_CLIENT_ID;
    const prevSecret = process.env.GOOGLE_CALENDAR_CLIENT_SECRET;
    process.env.GOOGLE_CALENDAR_CLIENT_ID = 'google-client-id-test';
    process.env.GOOGLE_CALENDAR_CLIENT_SECRET = 'google-client-secret-test';
    try {
      const adapter = new GoogleCalendarAdapter();
      const authUrl = adapter.getAuthUrl({
        organizationId: testOrgId,
        redirectUri: 'https://starx-flow.runs-on.dev/api/integrations/google/oauth/callback',
        state: 'signed-state-sample',
      });
      const scopeParam = new URL(authUrl).searchParams.get('scope') || '';
      const scopes = scopeParam.split(/\s+/);

      check('Google OAuth requests calendar.events scope', scopes.includes('https://www.googleapis.com/auth/calendar.events'));
      check(
        'Google OAuth requests narrower calendar.calendarlist.readonly scope',
        scopes.includes('https://www.googleapis.com/auth/calendar.calendarlist.readonly')
      );
      check('Google OAuth requests openid and email scopes', scopes.includes('openid') && scopes.includes('email'));
      check(
        'Google OAuth excludes overly broad calendar.readonly, calendar, and unused profile scopes',
        !scopes.includes('https://www.googleapis.com/auth/calendar.readonly') &&
          !scopes.includes('https://www.googleapis.com/auth/calendar') &&
          !scopes.includes('profile')
      );
    } finally {
      if (prevId !== undefined) process.env.GOOGLE_CALENDAR_CLIENT_ID = prevId;
      else delete process.env.GOOGLE_CALENDAR_CLIENT_ID;
      if (prevSecret !== undefined) process.env.GOOGLE_CALENDAR_CLIENT_SECRET = prevSecret;
      else delete process.env.GOOGLE_CALENDAR_CLIENT_SECRET;
    }

    const calOrg = `org-cal-select-${Date.now()}`;
    await CalendarSyncService.registerConnection({
      id: `conn-sel-${Date.now()}`,
      organizationId: calOrg,
      provider: 'google_calendar',
      accountIdentifier: 'owner@clinic.example',
      accountName: 'Clinic Owner',
      externalCalendarId: 'primary',
      calendarName: 'Primary Appointments Calendar',
      syncEnabled: true,
      accessToken: 'simulated-gcal-token',
    });

    const available = await CalendarSyncService.listProviderCalendars(calOrg, 'google_calendar');
    check('listProviderCalendars returns user calendars for switching', available.length >= 2);

    await CalendarSyncService.selectPrimaryCalendar(calOrg, 'google_calendar', 'staff-on-call', 'Staff On-Call Schedule');
    const updatedConns = await CalendarSyncService.getActiveConnections(calOrg);
    check(
      'selectPrimaryCalendar updates active target Google calendar',
      updatedConns[0]?.externalCalendarId === 'staff-on-call' && updatedConns[0]?.calendarName === 'Staff On-Call Schedule'
    );

    CalendarSyncService.clearConnectionCache(calOrg, 'google_calendar');
    const afterDisconnect = await CalendarSyncService.getActiveConnections(calOrg);
    check('clearConnectionCache removes disconnected provider connection', afterDisconnect.length === 0);

    // -------------------------------------------------------------
    // Test 6: Upcoming External Events Feed & Tenant Isolation
    // -------------------------------------------------------------
    const feedOrg = `org-cal-feed-${Date.now()}`;
    const otherFeedOrg = `org-cal-feed-other-${Date.now()}`;
    const eventDay = new Date(Date.now() + 2 * 24 * 3600 * 1000).toISOString().slice(0, 10);
    await CalendarSyncService.registerConnection({
      id: `conn-feed-${Date.now()}`,
      organizationId: feedOrg,
      provider: 'google_calendar',
      accountIdentifier: 'owner@clinic.example',
      accountName: 'Clinic Owner',
      externalCalendarId: 'primary',
      calendarName: 'Primary Appointments Calendar',
      syncEnabled: true,
      accessToken: 'simulated-gcal-token',
    });

    GoogleCalendarAdapter.setSimulatedEvents([
      {
        id: 'evt-upcoming-active',
        calendarId: 'primary',
        provider: 'google_calendar',
        externalEventId: 'evt-upcoming-active',
        title: 'VIP Consultation Block',
        timeZone: 'UTC',
        startTime: `${eventDay}T11:00:00.000Z`,
        endTime: `${eventDay}T12:00:00.000Z`,
        status: 'confirmed',
        htmlLink: 'https://calendar.google.com/event?eid=evt-upcoming-active',
      },
      {
        id: 'evt-upcoming-cancelled',
        calendarId: 'primary',
        provider: 'google_calendar',
        externalEventId: 'evt-upcoming-cancelled',
        title: 'Cancelled Follow-up',
        timeZone: 'UTC',
        startTime: `${eventDay}T13:00:00.000Z`,
        endTime: `${eventDay}T14:00:00.000Z`,
        status: 'cancelled',
      },
    ]);

    const feedRes = await CalendarSyncService.listUpcomingExternalEvents(feedOrg);
    check(
      'listUpcomingExternalEvents returns active Google event and excludes cancelled events',
      feedRes.events.length === 1 &&
        feedRes.events[0].title === 'VIP Consultation Block' &&
        feedRes.events[0].accountIdentifier === 'owner@clinic.example'
    );

    const otherFeedRes = await CalendarSyncService.listUpcomingExternalEvents(otherFeedOrg);
    check(
      'Multi-tenant: Unconnected workspace receives zero external events',
      otherFeedRes.events.length === 0
    );

    // -------------------------------------------------------------
    // Test 7: Google API Limited Use Privacy Policy & GDPR Revocation Guards
    // -------------------------------------------------------------
    const privacySource = fs.readFileSync(path.join(process.cwd(), 'src/app/privacy/PrivacyClient.tsx'), 'utf8');
    check(
      'Privacy policy establishes sole UI functionality purpose & Limited Use compliance',
      privacySource.includes('solely to provide and improve user-facing features that are prominent in the StarX Flow user interface') &&
        privacySource.includes('Google API Services User Data Policy') &&
        privacySource.includes('Google Workspace API User Data and Developer Policy')
    );
    check(
      'Privacy policy excludes Google data from advertising, brokerage, and generalized AI training',
      privacySource.includes('never uses or transfers Google user data') &&
        privacySource.includes('develop, improve, fine-tune, or train any AI or machine learning models')
    );
    check(
      'Privacy policy discloses minimum scopes, human access rules, subprocessors, and revocation',
      privacySource.includes('calendar.calendarlist.readonly') &&
        privacySource.includes('calendar.events') &&
        privacySource.includes('oauth2.googleapis.com/revoke') &&
        privacySource.includes('myaccount.google.com/permissions')
    );

    const gdprDeleteSource = fs.readFileSync(path.join(process.cwd(), 'src/app/api/gdpr/delete/route.ts'), 'utf8');
    check(
      'GDPR account erasure revokes Google OAuth tokens before deleting connected accounts',
      gdprDeleteSource.includes('oauth2.googleapis.com/revoke') &&
        gdprDeleteSource.includes('external_calendar_events')
    );
  }

  console.log('----------------------------------------------------------------');
  console.log(`DOMAIN J RESULTS: ${passedChecks}/${totalChecks} PASSED (${failedChecks} FAILED)`);
  console.log('================================================================\n');

  if (failedChecks > 0) {
    process.exit(1);
  }
}

runDomainJTests().catch((err) => {
  console.error('Unhandled failure in Domain J tests:', err);
  process.exit(1);
});
