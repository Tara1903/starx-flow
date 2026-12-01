import { NextRequest, NextResponse } from 'next/server';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { CalendarSyncService } from '@/lib/integrations/calendar/calendarSyncService';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { z } from 'zod';

export async function GET(req: NextRequest) {
  const auth = await authenticateStaffRequest(req);
  if (!auth.authenticated) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { organizationId } = auth.session;
  const connections = await CalendarSyncService.getActiveConnections(organizationId);

  return NextResponse.json({
    connected: connections.length > 0,
    calendars: connections.map((c) => ({
      provider: c.provider,
      accountIdentifier: c.accountIdentifier,
      accountName: c.accountName,
      calendarName: c.calendarName,
      syncEnabled: c.syncEnabled,
    })),
  });
}

export async function POST(req: NextRequest) {
  const auth = await authenticateStaffRequest(req);
  if (!auth.authenticated) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { organizationId } = auth.session;
  const body = await req.json().catch(() => ({}));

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
