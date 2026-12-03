import { createHmac, timingSafeEqual } from 'node:crypto';
import { isValidUuid } from './organizationHelper';

function key(): string {
  return process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.RESEND_API_KEY || '';
}

export function createSequenceUnsubscribeToken(organizationId: string, leadId: string): string {
  const secret = key();
  if (!secret || !isValidUuid(organizationId) || !isValidUuid(leadId)) throw new Error('Email unsubscribe is unavailable.');
  const payload = Buffer.from(JSON.stringify({ organizationId, leadId, channel: 'email' })).toString('base64url');
  const signature = createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${signature}`;
}

export function verifySequenceUnsubscribeToken(token: string): { organizationId: string; leadId: string } | null {
  const secret = key();
  const [payload, signature, extra] = token.split('.');
  if (!secret || !payload || !signature || extra || payload.length > 512 || signature.length > 128) return null;
  const expected = createHmac('sha256', secret).update(payload).digest();
  let received: Buffer;
  try { received = Buffer.from(signature, 'base64url'); } catch { return null; }
  if (received.length !== expected.length || !timingSafeEqual(received, expected)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (data.channel !== 'email' || !isValidUuid(data.organizationId) || !isValidUuid(data.leadId)) return null;
    return { organizationId: data.organizationId, leadId: data.leadId };
  } catch { return null; }
}
