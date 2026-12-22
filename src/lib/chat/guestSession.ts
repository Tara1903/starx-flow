import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';

const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
/**
 * Explicit bounded transition end for legacy v1 guest tokens signed with SUPABASE_SERVICE_ROLE_KEY.
 * Active v1 tokens have a max 30-day TTL, so 2027-01-31T23:59:59Z cleanly covers rollout + natural expiry.
 * Override only via explicit ISO timestamp env WEB_CHAT_LEGACY_SECRET_UNTIL (never indefinite).
 */
export const DEFAULT_LEGACY_GUEST_TRANSITION_END_ISO = '2027-01-31T23:59:59Z';
const MAX_TRANSITION_WINDOW_MS = 45 * 24 * 60 * 60 * 1000;

interface GuestPayloadV1 {
  v: 1;
  org: string;
  id: string;
  exp: number;
}

interface GuestPayloadV2 {
  v: 2;
  org: string;
  id: string;
  exp: number;
}

export interface GuestSessionTransitionOptions {
  /** Legacy verification key (read-only! NEVER used to mint or re-sign tokens). */
  legacyVerificationKey?: string;
  /** Explicit epoch ms cutoff after which legacy v1 tokens are unconditionally rejected. */
  legacyTransitionEndsAtMs?: number;
  now?: number;
}

function signV1(encoded: string, key: string): Buffer {
  return createHmac('sha256', key).update('starx-web-chat-v1:').update(encoded).digest();
}

function signV2(encoded: string, key: string): Buffer {
  return createHmac('sha256', key).update('starx-web-chat-v2:').update(encoded).digest();
}

function resolveLegacyCutoffMs(overrideMs: number | undefined, now: number): number {
  const configuredIso = process.env.WEB_CHAT_LEGACY_SECRET_UNTIL;
  const parsed = overrideMs ?? (configuredIso ? Date.parse(configuredIso) : Date.parse(DEFAULT_LEGACY_GUEST_TRANSITION_END_ISO));
  if (!Number.isSafeInteger(parsed)) return 0;
  // Guard against accidental indefinite transition (cap at 45 days beyond current time).
  return Math.min(parsed, now + MAX_TRANSITION_WINDOW_MS);
}

function isValidPayloadBase(payload: unknown, organizationId: string, now: number): payload is { v: number; org: string; id: string; exp: number } {
  if (!payload || typeof payload !== 'object') return false;
  const p = payload as Record<string, unknown>;
  return (
    p.org === organizationId &&
    typeof p.id === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(p.id) &&
    typeof p.exp === 'number' &&
    Number.isSafeInteger(p.exp) &&
    p.exp > now &&
    p.exp <= now + SESSION_TTL_MS
  );
}

function mintV2Token(organizationId: string, id: string, dedicatedKey: string, now: number, exp?: number): string {
  const nextExp = exp && exp > now && exp <= now + SESSION_TTL_MS ? exp : now + SESSION_TTL_MS;
  const encoded = Buffer.from(
    JSON.stringify({ v: 2, org: organizationId, id, exp: nextExp } satisfies GuestPayloadV2)
  ).toString('base64url');
  return `${encoded}.${signV2(encoded, dedicatedKey).toString('base64url')}`;
}

/**
 * Verifies/resumes or issues a workspace-bound anonymous Web Chat guest session token.
 *
 * Security contract:
 *  - NEW tokens are ALWAYS minted as v2 using the dedicated WEB_CHAT_SESSION_SECRET (never SUPABASE_SERVICE_ROLE_KEY!).
 *  - Legacy v1 tokens are accepted ONLY for read/resume during the bounded transition window
 *    (`now <= legacyTransitionEndsAtMs`) and immediately UPGRADED to a v2 token when returned.
 *  - Legacy verification key can NEVER be used to issue a new v1 or v2 session.
 */
export function createOrResumeGuestSession(
  organizationId: string,
  presentedToken: unknown,
  dedicatedSigningKey: string | undefined,
  optionsOrNow?: number | GuestSessionTransitionOptions
): { id: string; token: string | null; resumed: boolean; version: 2 | null; upgradedFromLegacy: boolean } {
  const opts: GuestSessionTransitionOptions =
    typeof optionsOrNow === 'number' ? { now: optionsOrNow } : (optionsOrNow || {});
  const now = opts.now ?? Date.now();
  const hasDedicatedKey = Boolean(dedicatedSigningKey && dedicatedSigningKey.length >= 16);

  if (typeof presentedToken === 'string' && presentedToken.length <= 512) {
    const [encoded, signature, extra] = presentedToken.split('.');
    if (encoded && signature && !extra) {
      let decoded: unknown = null;
      try {
        decoded = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
      } catch {
        decoded = null;
      }

      // 1. Verify v2 strictly with dedicated secret
      if (hasDedicatedKey && dedicatedSigningKey && isValidPayloadBase(decoded, organizationId, now) && decoded.v === 2) {
        const expected = signV2(encoded, dedicatedSigningKey);
        const received = Buffer.from(signature, 'base64url');
        if (received.length === expected.length && timingSafeEqual(received, expected)) {
          return { id: decoded.id, token: presentedToken, resumed: true, version: 2, upgradedFromLegacy: false };
        }
      }

      // 2. Bounded read-only legacy v1 verification (auto-upgrades to v2 when dedicated key exists!)
      // Supports existing v1 cookies signed with EITHER the preserved WEB_CHAT_SESSION_SECRET
      // (already deployed prior to v2) OR legacy SUPABASE_SERVICE_ROLE_KEY fallback!
      const legacyCutoff = resolveLegacyCutoffMs(opts.legacyTransitionEndsAtMs, now);
      if (
        now <= legacyCutoff &&
        isValidPayloadBase(decoded, organizationId, now) &&
        decoded.v === 1 &&
        decoded.exp <= legacyCutoff
      ) {
        const received = Buffer.from(signature, 'base64url');
        const v1CandidateKeys = [
          hasDedicatedKey && dedicatedSigningKey ? dedicatedSigningKey : null,
          opts.legacyVerificationKey || null,
        ].filter((k): k is string => Boolean(k));
        const matched = v1CandidateKeys.some((candidateKey) => {
          const expectedLegacy = signV1(encoded, candidateKey);
          return received.length === expectedLegacy.length && timingSafeEqual(received, expectedLegacy);
        });
        if (matched) {
          const v1 = decoded as GuestPayloadV1;
          const upgradedToken = hasDedicatedKey && dedicatedSigningKey
            ? mintV2Token(organizationId, v1.id, dedicatedSigningKey, now, v1.exp)
            : null;
          return {
            id: v1.id,
            token: upgradedToken,
            resumed: true,
            version: upgradedToken ? 2 : null,
            upgradedFromLegacy: Boolean(upgradedToken),
          };
        }
      }
    }
  }

  // 3. New issuance strictly requires dedicated WEB_CHAT_SESSION_SECRET (zero legacy fallback!)
  const id = randomUUID();
  if (!hasDedicatedKey || !dedicatedSigningKey) {
    return { id, token: null, resumed: false, version: null, upgradedFromLegacy: false };
  }
  return {
    id,
    token: mintV2Token(organizationId, id, dedicatedSigningKey, now),
    resumed: false,
    version: 2,
    upgradedFromLegacy: false,
  };
}
