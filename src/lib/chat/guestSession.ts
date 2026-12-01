import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';

const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

interface GuestPayload {
  v: 1;
  org: string;
  id: string;
  exp: number;
}

function sign(encoded: string, key: string): Buffer {
  return createHmac('sha256', key).update('starx-web-chat-v1:').update(encoded).digest();
}

export function createOrResumeGuestSession(
  organizationId: string,
  presentedToken: unknown,
  signingKey: string | undefined,
  now = Date.now()
): { id: string; token: string | null; resumed: boolean } {
  if (signingKey && typeof presentedToken === 'string' && presentedToken.length <= 512) {
    const [encoded, signature, extra] = presentedToken.split('.');
    if (encoded && signature && !extra) {
      try {
        const expected = sign(encoded, signingKey);
        const received = Buffer.from(signature, 'base64url');
        const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as GuestPayload;
        if (received.length === expected.length && timingSafeEqual(received, expected) &&
            payload.v === 1 && payload.org === organizationId &&
            /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(payload.id) &&
            Number.isSafeInteger(payload.exp) && payload.exp > now && payload.exp <= now + SESSION_TTL_MS) {
          return { id: payload.id, token: presentedToken, resumed: true };
        }
      } catch {
        // Invalid tokens start a new anonymous session; no client identity is trusted.
      }
    }
  }
  const id = randomUUID();
  if (!signingKey) return { id, token: null, resumed: false };
  const encoded = Buffer.from(JSON.stringify({
    v: 1, org: organizationId, id, exp: now + SESSION_TTL_MS,
  } satisfies GuestPayload)).toString('base64url');
  return { id, token: `${encoded}.${sign(encoded, signingKey).toString('base64url')}`, resumed: false };
}
