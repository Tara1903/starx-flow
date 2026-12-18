import { NextRequest, NextResponse } from 'next/server';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { CalendarSyncService } from '@/lib/integrations/calendar/calendarSyncService';
import { enforceEntitlement } from '@/lib/entitlements/enforceEntitlement';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { z } from 'zod';
import { guardRestrictedSalesAccess } from '@/lib/sales/capabilityProfile';

function serializeConnections(
  connections: Awaited<ReturnType<typeof CalendarSyncService.getActiveConnections>>,
) {
  return connections.map((c) => ({
    provider: c.provider,
    accountIdentifier: c.accountIdentifier,
    accountName: c.accountName,
    externalCalendarId: c.externalCalendarId,
    calendarName: c.calendarName,
    syncEnabled: c.syncEnabled,
  }));
}

export async function GET(req: NextRequest) {
  const auth = await authenticateStaffRequest(req);
  if (!auth.authenticated) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { organizationId } = auth.session;
  const includeEvents = req.nextUrl.searchParams.get('includeEvents') === 'true';

  if (includeEvents) {
    const timeMin = req.nextUrl.searchParams.get('timeMin') || undefined;
    const timeMax = req.nextUrl.searchParams.get('timeMax') || undefined;
    const { events, connections, errors } = await CalendarSyncService.listUpcomingExternalEvents(organizationId, {
      timeMin,
      timeMax,
    });
    return NextResponse.json({
      connected: connections.length > 0,
      calendars: serializeConnections(connections),
      externalEvents: events,
      externalEventsError: errors.length > 0 ? errors.join(' | ') : undefined,
    });
  }

  const connections = await CalendarSyncService.getActiveConnections(organizationId);

  return NextResponse.json({
    connected: connections.length > 0,
    calendars: serializeConnections(connections),
  });
}

export async function POST(req: NextRequest) {
  const auth = await authenticateStaffRequest(req);
  if (!auth.authenticated) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { organizationId } = auth.session;
  const body = await req.json().catch(() => ({}));
  const isMutation =
    body.action === 'sync_external' ||
    body.action === 'select_calendar' ||
    body.action === 'sync_appointment' ||
    body.action === 'cancel_appointment';

  const entCheck = await enforceEntitlement({
    organizationId,
    userId: auth.session.user.id,
    category: 'calendar_ops_per_min',
    requiredFeature:
      body.provider === 'microsoft_calendar'
        ? 'outlook_calendar'
        : body.provider === 'google_calendar'
          ? 'google_calendar'
          : undefined,
    requireWriteAccess: isMutation,
  });
  if (!entCheck.allowed) return entCheck.response;

  if (isMutation) {
    const restrictedDenial = await guardRestrictedSalesAccess(req, auth.session, 'calendar_writes');
    if (restrictedDenial) return restrictedDenial;
  }

  if (body.action === 'list_events' || body.action === 'sync_external') {
    const timeMin = typeof body.timeMin === 'string' ? body.timeMin : undefined;
    const timeMax = typeof body.timeMax === 'string' ? body.timeMax : undefined;
    const connections = await CalendarSyncService.getActiveConnections(organizationId);
    const syncedProviders: string[] = [];
    const syncErrors: string[] = [];

    if (body.action === 'sync_external') {
      for (const conn of connections) {
        const res = await CalendarSyncService.syncFromExternal(organizationId, conn.provider);
        if (res.success) {
          syncedProviders.push(conn.provider);
        } else if (res.errors.length > 0) {
          syncErrors.push(...res.errors);
        }
      }
    }

    const { events, errors } = await CalendarSyncService.listUpcomingExternalEvents(organizationId, {
      timeMin,
      timeMax,
    });
    const combinedErrors = Array.from(new Set([...syncErrors, ...errors]));

    return NextResponse.json({
      success: combinedErrors.length === 0,
      connected: connections.length > 0,
      calendars: serializeConnections(connections),
      syncedProviders,
      events,
      error: combinedErrors.length > 0 ? combinedErrors.join(' | ') : undefined,
    });
  }

  if (body.action === 'list_calendars') {
    const provider = body.provider === 'microsoft_calendar' ? 'microsoft_calendar' : 'google_calendar';
    try {
      const availableCalendars = await CalendarSyncService.listProviderCalendars(organizationId, provider);
      return NextResponse.json({ success: true, provider, calendars: availableCalendars });
    } catch (err: unknown) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : 'Failed to list provider calendars' },
        { status: 502 },
      );
    }
  }

  if (body.action === 'select_calendar') {
    const provider = body.provider === 'microsoft_calendar' ? 'microsoft_calendar' : 'google_calendar';
    const externalCalendarId = typeof body.externalCalendarId === 'string' ? body.externalCalendarId.trim() : '';
    const calendarName = typeof body.calendarName === 'string' ? body.calendarName.trim() : externalCalendarId;
    if (!externalCalendarId) {
      return NextResponse.json({ error: 'externalCalendarId is required' }, { status: 400 });
    }
    try {
      await CalendarSyncService.selectPrimaryCalendar(organizationId, provider, externalCalendarId, calendarName);
      return NextResponse.json({ success: true, provider, externalCalendarId, calendarName });
    } catch (err: unknown) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : 'Failed to update selected calendar' },
        { status: 400 },
      );
    }
  }

  if (body.action === 'sync_appointment') {
    const appointmentId = body.appointment?.id;
    if (!z.uuid().safeParse(appointmentId).success) {
      return NextResponse.json({ error: 'A valid appointment ID is required' }, { status: 400 });
    }
    const { data: apt, error } = await supabaseAdmin.from('appointments')
      .select('id, status, start_time, end_time, customer_name, customer_email, customer_phone')
      .eq('id', appointmentId).eq('organization_id', organizationId).maybeSingle();
    if (error) return NextResponse.json({ error: 'Could not verify the appointment' }, { status: 503 });
    if (!apt) return NextResponse.json({ error: 'Appointment not found in this workspace' }, { status: 404 });
    if (apt.status !== 'scheduled' && apt.status !== 'confirmed') {
      return NextResponse.json({ error: 'Only active appointments can be synced' }, { status: 409 });
    }
    const syncRes = await CalendarSyncService.syncAppointmentToExternal(apt, organizationId);
    return NextResponse.json({
      success: true,
      syncedProviders: syncRes.syncedProviders,
      externalEventIds: syncRes.externalEventIds,
    });
  }

  if (body.action === 'cancel_appointment') {
    const appointmentId = body.appointmentId;
    if (!z.uuid().safeParse(appointmentId).success) {
      return NextResponse.json({ error: 'A valid appointment ID is required' }, { status: 400 });
    }
    const { data: appointment, error } = await supabaseAdmin.from('appointments')
      .select('status').eq('id', appointmentId).eq('organization_id', organizationId).maybeSingle();
    if (error) return NextResponse.json({ error: 'Could not verify the appointment' }, { status: 503 });
    if (!appointment) return NextResponse.json({ error: 'Appointment not found in this workspace' }, { status: 404 });
    if (appointment.status !== 'cancelled') {
      return NextResponse.json({ error: 'Cancel the workspace appointment first' }, { status: 409 });
    }
    const cancelled = await CalendarSyncService.cancelExternalAppointment(appointmentId, organizationId);
    return NextResponse.json({ success: cancelled, cancelled }, { status: cancelled ? 200 : 502 });
  }

  const date = body.date || new Date().toISOString().slice(0, 10);

  const availability = await CalendarSyncService.checkAvailability({
    organizationId,
    date,
  });

  return NextResponse.json({
    success: true,
    availability,
  });
}
