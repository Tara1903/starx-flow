import { createHmac, timingSafeEqual } from 'node:crypto';
import { isValidUuid } from '@/lib/crm/organizationHelper';

export function bookingManagementToken(workspaceId: string, id: string): string | null {
  const secret = process.env.BOOKING_MANAGEMENT_SECRET || process.env.WEB_CHAT_SESSION_SECRET;
  if (!secret || !isValidUuid(workspaceId) || !isValidUuid(id)) return null;
  const digest = createHmac('sha256', secret).update(`booking-management-v1:${workspaceId}:${id}`).digest('hex');
  return `${id}.${digest}`;
}

export function authorizedBookingId(workspaceId: string, token: string): string | null {
  const [id] = token.split('.', 1);
  const expected = bookingManagementToken(workspaceId, id);
  if (!expected || token.length !== expected.length) return null;
  const actual = Buffer.from(token);
  const target = Buffer.from(expected);
  return actual.length === target.length && timingSafeEqual(actual, target) ? id : null;
}
