import assert from 'node:assert/strict';
import { nextWorkspaceDate, publicSchedule } from '../src/lib/booking/publicSchedule';
import { DEFAULT_WEEK_HOURS } from '../src/lib/ai/businessProfileService';

const timezone = 'Europe/Berlin';
const openingHours = { ...DEFAULT_WEEK_HOURS, sunday: { closed: false, open: '01:00', close: '05:00' } };
const profile = { timezone, openingHours };
assert.equal(nextWorkspaceDate('Pacific/Kiritimati', Date.parse('2026-12-10T14:00:00Z')), '2026-12-12');
assert.deepEqual(publicSchedule(profile, '2026-02-30', 45, 0), []);
assert.deepEqual(publicSchedule({ timezone, openingHours: DEFAULT_WEEK_HOURS }, '2026-12-13', 45, 0), []);
assert.deepEqual(publicSchedule(profile, '2026-12-10', 90, Date.parse('2026-12-10T08:01:00Z')).map(({ label }) => label), [
  '10:00 - 11:30', '11:00 - 12:30', '12:00 - 13:30', '13:00 - 14:30', '14:00 - 15:30', '15:00 - 16:30', '16:00 - 17:30',
]);
assert.equal(publicSchedule(profile, '2026-12-10', 45, 0)[0].startTime, '2026-12-10T08:00:00.000Z');
assert.equal(publicSchedule(profile, '2026-07-09', 45, 0)[0].startTime, '2026-07-09T07:00:00.000Z');
assert.deepEqual(publicSchedule(profile, '2026-03-29', 60, 0).map(({ startHour }) => startHour), ['03:00', '04:00']);
assert.deepEqual(publicSchedule(profile, '2026-10-25', 60, 0).map(({ startHour }) => startHour), ['01:00', '03:00', '04:00']);
console.log('Public booking schedule passed: local tomorrow, closed days, duration, past time, UTC offsets and DST transitions.');
