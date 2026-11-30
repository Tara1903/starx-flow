import type { BusinessReceptionistProfile, WeekOpeningHours } from '@/lib/ai/businessProfileService';

const minute = 60_000;
const day = 24 * 60 * minute;
const weekdays: (keyof WeekOpeningHours)[] = [
  'sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday',
];
type PublicSlot = { startHour: string; label: string; startTime: string; endTime: string };

export function isValidCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function localFormatter(timeZone: string) {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone, calendar: 'iso8601', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });
}

function localDateTime(formatter: Intl.DateTimeFormat, timestamp: number): string {
  const parts = Object.fromEntries(formatter.formatToParts(timestamp).map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

export function nextWorkspaceDate(timeZone: string, now = Date.now()): string {
  const localDate = localDateTime(localFormatter(timeZone), now).slice(0, 10);
  return new Date(Date.parse(`${localDate}T00:00:00Z`) + day).toISOString().slice(0, 10);
}

function clockMinutes(value?: string): number {
  if (!value || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)) return NaN;
  return Number(value.slice(0, 2)) * 60 + Number(value.slice(3));
}

export function serviceDuration(duration?: number): number {
  return typeof duration === 'number' && Number.isInteger(duration) && duration > 0 ? duration : 45;
}

export function publicSchedule(
  profile: Pick<BusinessReceptionistProfile, 'openingHours' | 'timezone'>,
  date: string,
  duration: number,
  now = Date.now(),
): PublicSlot[] {
  if (!isValidCalendarDate(date)) return [];
  const midnight = Date.parse(`${date}T00:00:00Z`);
  const schedule = profile.openingHours[weekdays[new Date(midnight).getUTCDay()]];
  if (!schedule || schedule.closed) return [];
  const open = clockMinutes(schedule.open);
  const close = clockMinutes(schedule.close);
  if (!Number.isFinite(open) || !Number.isFinite(close)) return [];

  const formatter = localFormatter(profile.timezone);
  const offsets = new Set<number>();
  // Collect both offsets near a clock change, then verify each possible instant.
  for (let hours = -36; hours <= 36; hours += 6) {
    const sample = midnight + hours * 60 * minute;
    offsets.add(Date.parse(`${localDateTime(formatter, sample)}Z`) - sample);
  }

  const slots: PublicSlot[] = [];
  for (let start = open; start + duration <= close; start += 60) {
    const wallTime = midnight + start * minute;
    const localStart = new Date(wallTime).toISOString().slice(0, 16);
    const matches = [...offsets].map((offset) => wallTime - offset)
      .filter((instant) => localDateTime(formatter, instant) === localStart);
    // The HH:MM request contract cannot distinguish duplicated local start times.
    if (matches.length !== 1 || matches[0] <= now) continue;
    const instant = matches[0];
    const end = instant + duration * minute;
    const expectedEnd = new Date(wallTime + duration * minute).toISOString().slice(0, 16);
    if (localDateTime(formatter, end) !== expectedEnd) continue;
    slots.push({
      startHour: localStart.slice(11),
      label: `${localStart.slice(11)} - ${expectedEnd.slice(11)}`,
      startTime: new Date(instant).toISOString(),
      endTime: new Date(end).toISOString(),
    });
  }
  return slots;
}
