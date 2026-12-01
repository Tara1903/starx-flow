import { createHash, randomUUID } from 'node:crypto';
import type { Appointment } from '@/types/database';
import { isValidUuid } from '@/lib/crm/organizationHelper';
import { CalendarSyncService } from '@/lib/integrations/calendar/calendarSyncService';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';

const offlineAppointments: Appointment[] = [];
const offlineIdempotencyMap = new Map<string, { requestHash: string; appointment: Appointment }>();

export function clearOfflineReservations(): void {
  offlineAppointments.length = 0;
  offlineIdempotencyMap.clear();
}

type Reservation = {
  userId: string;
  organizationId: string;
  leadId?: string | null;
  customerName: string;
  customerPhone?: string | null;
  customerEmail?: string | null;
  serviceName: string;
  startTime: string;
  endTime: string;
  timezone?: string;
  notes?: string | null;
  status: 'scheduled' | 'confirmed';
  request?: { key: string; digest: string };
};

type ReservationResult =
  | { appointment: Appointment; deduplicated: boolean }
  | { code: 'SLOT_CONFLICT' | 'INVALID_RESERVATION' | 'IDEMPOTENCY_KEY_REUSED' | 'BOOKING_UNAVAILABLE'; error: string };

function hash(value: string) {
  return createHash('sha256').update(value).digest('hex');
}

export function appointmentConfirmationCode(id: string): string {
  return `SF-${id.replace(/-/g, '').slice(0, 12).toUpperCase()}`;
}

export async function readAppointmentReplay(organizationId: string, request: NonNullable<Reservation['request']>) {
  if (!isSupabaseAdminConfigured) {
    if (process.env.NODE_ENV === 'production') return null;
    const hit = offlineIdempotencyMap.get(`${organizationId}:${hash(request.key)}`);
    if (!hit) return null;
    return hit.requestHash === hash(request.digest) ? { appointment: hit.appointment } : { keyReused: true };
  }
  const { data, error } = await supabaseAdmin.from('appointments')
    .select('id,status,start_time,end_time,service_name,booking_request_hash')
    .eq('organization_id', organizationId).eq('booking_request_key', hash(request.key)).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return data.booking_request_hash === hash(request.digest) ? { appointment: data } : { keyReused: true };
}

export async function reserveAppointment(input: Reservation): Promise<ReservationResult> {
  const start = Date.parse(input.startTime);
  const end = Date.parse(input.endTime);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
    return { code: 'INVALID_RESERVATION', error: 'End time must be after start time.' };
  }

  const unavailable = { code: 'BOOKING_UNAVAILABLE', error: 'Could not reserve this appointment. Try again shortly.' } as const;
  if (!isSupabaseAdminConfigured) {
    if (process.env.NODE_ENV === 'production') return unavailable;
    const orgId = input.organizationId || input.userId;
    if (input.request) {
      const idemKey = `${orgId}:${hash(input.request.key)}`;
      const hit = offlineIdempotencyMap.get(idemKey);
      if (hit) {
        if (hit.requestHash !== hash(input.request.digest)) {
          return { code: 'IDEMPOTENCY_KEY_REUSED', error: 'This booking request key was already used with different details.' };
        }
        return { appointment: hit.appointment, deduplicated: true };
      }
    }
    const conflict = offlineAppointments.some(
      (a) =>
        a.organization_id === orgId &&
        a.status !== 'cancelled' &&
        start < Date.parse(a.end_time) &&
        end > Date.parse(a.start_time)
    );
    if (conflict) {
      return { code: 'SLOT_CONFLICT', error: 'An active appointment already occupies this time window.' };
    }
    const nowIso = new Date().toISOString();
    const appointment: Appointment = {
      id: randomUUID(),
      user_id: input.userId,
      organization_id: orgId,
      lead_id: input.leadId || null,
      customer_name: input.customerName,
      customer_phone: input.customerPhone || null,
      customer_email: input.customerEmail || null,
      service_name: input.serviceName,
      start_time: new Date(start).toISOString(),
      end_time: new Date(end).toISOString(),
      timezone: input.timezone || 'UTC',
      status: input.status,
      notes: input.notes || null,
      reminder_sent: false,
      created_at: nowIso,
      updated_at: nowIso,
    };
    offlineAppointments.push(appointment);
    if (input.request) {
      offlineIdempotencyMap.set(`${orgId}:${hash(input.request.key)}`, {
        requestHash: hash(input.request.digest),
        appointment,
      });
    }
    return { appointment, deduplicated: false };
  }

  if (!isValidUuid(input.userId) || !isValidUuid(input.organizationId)) {
    return unavailable;
  }

  try {
    const { data, error } = await supabaseAdmin.rpc('book_appointment_atomic', {
      p_user_id: input.userId,
      p_org_id: input.organizationId,
      p_lead_id: isValidUuid(input.leadId) ? input.leadId : null,
      p_customer_name: input.customerName,
      p_customer_phone: input.customerPhone || null,
      p_customer_email: input.customerEmail || null,
      p_service_name: input.serviceName,
      p_start_time: new Date(start).toISOString(),
      p_end_time: new Date(end).toISOString(),
      p_timezone: input.timezone || 'Europe/Berlin',
      p_notes: input.notes || null,
      p_status: input.status,
      p_request_key: input.request ? hash(input.request.key) : null,
      p_request_hash: input.request ? hash(input.request.digest) : null,
    });

    if (data?.error === 'SLOT_CONFLICT' || error?.code === '23P01') {
      return { code: 'SLOT_CONFLICT', error: 'An active appointment already occupies this time window.' };
    }
    if (data?.error === 'IDEMPOTENCY_KEY_REUSED') {
      return { code: 'IDEMPOTENCY_KEY_REUSED', error: 'This booking request key was already used with different details.' };
    }
    if (error || data?.success !== true || !isValidUuid(data.appointment?.id)) return unavailable;

    const appointment: Appointment = data.appointment;
    const deduplicated = data.deduplicated === true;
    // External calendars are a follow-up integration. Their errors must not turn
    // a durable reservation into a failed response that invites another write.
    if (!deduplicated) {
      await CalendarSyncService.syncAppointmentToExternal(appointment, input.organizationId).catch((syncError: unknown) => {
        console.warn('[AppointmentReservation] Calendar sync failed:', syncError instanceof Error ? syncError.name : 'unknown');
      });
    }
    return { appointment, deduplicated };
  } catch {
    return unavailable;
  }
}
