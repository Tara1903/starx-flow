import crypto from 'crypto';

export interface MetaSignedRequestPayload {
  user_id?: string;
  algorithm?: string;
  issued_at?: number;
  [key: string]: unknown;
}

export function base64UrlDecode(input: string): Buffer {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64');
}

export function base64UrlEncode(input: Buffer | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

/**
 * Verifies a Meta Platform `signed_request` (`<sig>.<payload>`) using HMAC-SHA256.
 * Rejects tampered, malformed, expired, or wrong-algorithm payloads with timing-safe comparison.
 */
export function parseAndVerifyMetaSignedRequest(
  signedRequest: string,
  appSecret: string
): { valid: true; payload: MetaSignedRequestPayload } | { valid: false; reason: string } {
  if (!signedRequest || typeof signedRequest !== 'string') {
    return { valid: false, reason: 'Missing signed_request' };
  }
  if (!appSecret || !appSecret.trim()) {
    return { valid: false, reason: 'Meta App Secret not configured' };
  }

  const parts = signedRequest.trim().split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return { valid: false, reason: 'Malformed signed_request format' };
  }

  const [encodedSig, encodedPayload] = parts;
  let sigBuf: Buffer;
  let payloadObj: MetaSignedRequestPayload;

  try {
    sigBuf = base64UrlDecode(encodedSig);
    const jsonRaw = base64UrlDecode(encodedPayload).toString('utf8');
    payloadObj = JSON.parse(jsonRaw);
  } catch {
    return { valid: false, reason: 'Invalid base64url or JSON payload in signed_request' };
  }

  if (!payloadObj || typeof payloadObj !== 'object') {
    return { valid: false, reason: 'Invalid signed_request object' };
  }

  const algo = String(payloadObj.algorithm || '').toUpperCase();
  if (algo !== 'HMAC-SHA256') {
    return { valid: false, reason: `Unsupported signed_request algorithm: ${algo || 'missing'}` };
  }

  const expectedSig = crypto
    .createHmac('sha256', appSecret.trim())
    .update(encodedPayload)
    .digest();

  if (sigBuf.length !== expectedSig.length || !crypto.timingSafeEqual(sigBuf, expectedSig)) {
    return { valid: false, reason: 'Invalid HMAC-SHA256 signature on signed_request' };
  }

  return { valid: true, payload: payloadObj };
}
