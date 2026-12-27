import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { isValidCalendarDate, nextWorkspaceDate } from '@/lib/booking/publicSchedule';
import { apiErrorResponse } from '@/lib/security/apiError';

interface DemoBookingState {
  id: string;
  confirmationCode: string;
  serviceName: string;
  startTime: string;
  endTime: string;
  status: 'scheduled' | 'cancelled';
  timezone: string;
  durationMinutes: number;
}

const DEMO_TIMEZONE = 'UTC';

export const DEMO_SERVICES = [
  {
    id: 'demo-walkthrough',
    name: 'Live Product Walkthrough',
    priceEur: 0,
    currency: 'USD',
    durationMinutes: 30,
    description: 'Guided tour of Website Chat, Unified Inbox, AI Receptionist, Playground simulation, CRM, Bookings, Tasks, Orders, and Digital Waivers.',
  },
  {
    id: 'demo-single-platform',
    name: 'Single Platform Rollout ($19/mo · Any 1 Channel)',
    priceEur: 19,
    currency: 'USD',
    durationMinutes: 30,
    description: 'Focused setup on one approved channel (Web Chat, Email, WhatsApp, Instagram, or Messenger) with 2,000 monthly AI credits.',
  },
  {
    id: 'demo-starter',
    name: 'Starter Workspace Onboarding ($29/mo)',
    priceEur: 29,
    currency: 'USD',
    durationMinutes: 45,
    description: 'All 5 platforms, 4,000 monthly AI credits, 5,000 CRM contacts, digital waivers & health intake forms, and conflict-locked scheduling.',
  },
] as const;

const DEMO_SLOT_HOURS = ['09:00', '10:30', '13:30', '15:00', '16:30'] as const;

function demoSecret(): string {
  return process.env.BOOKING_MANAGEMENT_SECRET || process.env.WEB_CHAT_SESSION_SECRET || 'starx-flow-isolated-demo-sandbox';
}

function signDemoToken(payload: DemoBookingState): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = createHmac('sha256', demoSecret()).update(`demo-booking-v1:${encoded}`).digest('hex');
  return `demo.${encoded}.${sig}`;
}

function verifyDemoToken(token: string): DemoBookingState | null {
  if (!token.startsWith('demo.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, encoded, sig] = parts;
  const expected = createHmac('sha256', demoSecret()).update(`demo-booking-v1:${encoded}`).digest('hex');
  const actualBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expected, 'utf8');
  if (actualBuf.length !== expectedBuf.length || !timingSafeEqual(actualBuf, expectedBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as DemoBookingState;
    if (!parsed?.id || !parsed?.startTime || !parsed?.endTime || !parsed?.serviceName) return null;
    return parsed;
  } catch {
    return null;
  }
}

function buildSlotLabel(startHour: string, durationMinutes: number): string {
  const [h, m] = startHour.split(':').map(Number);
  const endTotal = h * 60 + m + durationMinutes;
  const eh = String(Math.floor(endTotal / 60) % 24).padStart(2, '0');
  const em = String(endTotal % 60).padStart(2, '0');
  return `${startHour} - ${eh}:${em}`;
}

function buildIsoBounds(date: string, startHour: string, durationMinutes: number): { startTime: string; endTime: string } {
  const startMs = Date.parse(`${date}T${startHour}:00.000Z`);
  return {
    startTime: new Date(startMs).toISOString(),
    endTime: new Date(startMs + durationMinutes * 60_000).toISOString(),
  };
}

export function handleDemoBookingGet(req: NextRequest): NextResponse {
  const headers = { 'Cache-Control': 'private, no-store' };
  const manageToken = req.headers.get('x-booking-management-token');

  if (manageToken) {
    const state = verifyDemoToken(manageToken);
    if (!state) return apiErrorResponse(404, 'BOOKING_NOT_FOUND', 'Demo management link is invalid or expired.');
    const rescheduleDate = new URL(req.url).searchParams.get('rescheduleDate');
    if (rescheduleDate) {
      if (!isValidCalendarDate(rescheduleDate)) return apiErrorResponse(422, 'VALIDATION_ERROR', 'Choose a valid date.');
      const slots = DEMO_SLOT_HOURS
        .map((startHour) => {
          const bounds = buildIsoBounds(rescheduleDate, startHour, state.durationMinutes);
          return {
            startHour,
            label: buildSlotLabel(startHour, state.durationMinutes),
            startTime: bounds.startTime,
            endTime: bounds.endTime,
            timezone: DEMO_TIMEZONE,
          };
        })
        .filter((s) => s.startTime !== state.startTime);
      return NextResponse.json({ slots, simulated: true }, { headers });
    }
    return NextResponse.json({
      success: true,
      simulated: true,
      ...state,
      externalCancellationComplete: true,
    }, { headers });
  }

  const { searchParams } = new URL(req.url);
  const dateParam = searchParams.get('date') || nextWorkspaceDate(DEMO_TIMEZONE);
  if (!isValidCalendarDate(dateParam)) {
    return apiErrorResponse(422, 'VALIDATION_ERROR', 'date query parameter must be a valid YYYY-MM-DD date');
  }
  const serviceName = searchParams.get('service');
  const selected = serviceName ? DEMO_SERVICES.find((s) => s.name === serviceName) : DEMO_SERVICES[0];
  if (serviceName && !selected) {
    return apiErrorResponse(422, 'INVALID_SERVICE', 'Choose an available demonstration service.');
  }
  const duration = selected?.durationMinutes ?? 30;
  return NextResponse.json({
    success: true,
    isDemo: true,
    simulated: true,
    organizationId: 'demo',
    businessName: 'StarX Flow Interactive Demo Studio',
    businessType: 'AI-powered Business Operating System — Isolated Sandbox',
    location: 'Isolated Browser Simulation · https://starx-flow.runs-on.dev/demo',
    timezone: DEMO_TIMEZONE,
    services: DEMO_SERVICES,
    policies: {
      pricing: 'Plans: $19/mo Single Platform, $29/mo Starter, $59/mo Growth, $99/mo Pro (USD) with a 7-day free trial and 0% booking commission.',
      channels: 'Website Chat, verified Email, WhatsApp Cloud API, Instagram Direct, and Facebook Messenger are approved (Meta App Review live; individual workspaces connect authorized business accounts).',
      sandbox: 'Bookings submitted on /book/demo run purely in stateless simulation and never modify real customer workspaces or internal operations.',
    },
    date: dateParam,
    availableSlots: DEMO_SLOT_HOURS.map((h) => buildSlotLabel(h, duration)),
  });
}

export function handleDemoBookingPost(input: {
  serviceName: string;
  date: string;
  startHour: string;
}): NextResponse {
  const matched = DEMO_SERVICES.find((s) => s.name.toLowerCase() === input.serviceName.toLowerCase()) || DEMO_SERVICES[0];
  if (input.startHour === '12:00') {
    return apiErrorResponse(409, 'BOOKING_CONFLICT', 'Simulated conflict lock: 12:00 is reserved in the demo schedule. Pick another open slot.');
  }
  if (!DEMO_SLOT_HOURS.includes(input.startHour as (typeof DEMO_SLOT_HOURS)[number])) {
    return apiErrorResponse(422, 'INVALID_DATE_TIME', 'Please choose one of the offered demonstration time slots.');
  }
  if (!isValidCalendarDate(input.date)) {
    return apiErrorResponse(422, 'VALIDATION_ERROR', 'Choose a valid YYYY-MM-DD date.');
  }
  const { startTime, endTime } = buildIsoBounds(input.date, input.startHour, matched.durationMinutes);
  const id = randomUUID();
  const state: DemoBookingState = {
    id,
    confirmationCode: `DEMO-${id.slice(0, 6).toUpperCase()}`,
    serviceName: matched.name,
    startTime,
    endTime,
    status: 'scheduled',
    timezone: DEMO_TIMEZONE,
    durationMinutes: matched.durationMinutes,
  };
  return NextResponse.json({
    success: true,
    simulated: true,
    appointmentId: id,
    confirmationCode: state.confirmationCode,
    startTime,
    endTime,
    serviceName: state.serviceName,
    managementToken: signDemoToken(state),
    amountEur: matched.priceEur,
    paymentLink: null,
  }, { status: 201, headers: { 'Cache-Control': 'private, no-store' } });
}

export function handleDemoBookingPatch(
  token: string,
  action: { action: 'cancel' } | { action: 'reschedule'; date: string; startHour: string; expectedStartTime: string },
): NextResponse {
  const current = verifyDemoToken(token);
  if (!current) return apiErrorResponse(404, 'BOOKING_NOT_FOUND', 'Demo management link is unavailable.');
  if (action.action === 'cancel') {
    const next: DemoBookingState = { ...current, status: 'cancelled' };
    return NextResponse.json({
      success: true,
      simulated: true,
      ...next,
      managementToken: signDemoToken(next),
      externalCancellationComplete: true,
    }, { headers: { 'Cache-Control': 'private, no-store' } });
  }
  if (Date.parse(action.expectedStartTime) !== Date.parse(current.startTime)) {
    return apiErrorResponse(409, 'BOOKING_CHANGED', 'This demo appointment changed. Reload and try again.');
  }
  if (!isValidCalendarDate(action.date) || !DEMO_SLOT_HOURS.includes(action.startHour as (typeof DEMO_SLOT_HOURS)[number])) {
    return apiErrorResponse(409, 'BOOKING_CONFLICT', 'Choose another available demo slot.');
  }
  const bounds = buildIsoBounds(action.date, action.startHour, current.durationMinutes);
  const next: DemoBookingState = { ...current, startTime: bounds.startTime, endTime: bounds.endTime, status: 'scheduled' };
  return NextResponse.json({
    success: true,
    simulated: true,
    ...next,
    managementToken: signDemoToken(next),
  }, { headers: { 'Cache-Control': 'private, no-store' } });
}
