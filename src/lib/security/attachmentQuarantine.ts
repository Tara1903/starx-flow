/**
 * StarX Flow — Fail-Closed Attachment Validation & Quarantine Contract
 *
 * Enforces strict MIME allowlist, magic-byte inspection, max size (5 MiB),
 * sanitized storage keys (tenant-isolated quarantine prefix), SHA-256 content
 * digest, expiration TTL, and mandatory AV scanner verification.
 *
 * NEVER marks unscanned uploads clean, NEVER issues public signed URLs without
 * a clean scanner verdict, and fails closed when ATTACHMENT_AV_SCANNER_URL is unset.
 */

import crypto from 'node:crypto';

export const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024; // 5 MiB
export const QUARANTINE_TTL_HOURS = 24;

export const ALLOWED_ATTACHMENT_MIMES = new Map<string, string>([
  ['image/png', 'png'],
  ['image/jpeg', 'jpg'],
  ['application/pdf', 'pdf'],
  ['audio/wav', 'wav'],
  ['audio/ogg', 'ogg'],
  ['text/plain', 'txt'],
]);

export function sanitizeAttachmentFilename(raw: string): string {
  const base = raw.replace(/\\/g, '/').split('/').pop() || 'upload.bin';
  const cleaned = base
    .replace(/[\x00-\x1f\x7f<>:"|?*]/g, '_')
    .replace(/\.\.+/g, '.')
    .trim()
    .slice(0, 96);
  return cleaned || 'upload.bin';
}

export function verifyMagicBytes(mime: string, bytes: Uint8Array): boolean {
  if (bytes.byteLength < 4) return mime === 'text/plain' && bytes.byteLength > 0;
  const b = (i: number) => bytes[i];
  switch (mime) {
    case 'image/png':
      return b(0) === 0x89 && b(1) === 0x50 && b(2) === 0x4e && b(3) === 0x47;
    case 'image/jpeg':
      return b(0) === 0xff && b(1) === 0xd8 && b(2) === 0xff;
    case 'application/pdf':
      return b(0) === 0x25 && b(1) === 0x50 && b(2) === 0x44 && b(3) === 0x46; // %PDF
    case 'audio/wav':
      return (
        bytes.byteLength >= 12 &&
        b(0) === 0x52 && b(1) === 0x49 && b(2) === 0x46 && b(3) === 0x46 && // RIFF
        b(8) === 0x57 && b(9) === 0x41 && b(10) === 0x56 && b(11) === 0x45 // WAVE
      );
    case 'audio/ogg':
      return b(0) === 0x4f && b(1) === 0x67 && b(2) === 0x67 && b(3) === 0x53; // OggS
    case 'text/plain': {
      // Reject binary / null bytes in text/plain uploads
      const sampleLen = Math.min(bytes.byteLength, 2048);
      for (let i = 0; i < sampleLen; i++) {
        if (bytes[i] === 0x00) return false;
      }
      return true;
    }
    default:
      return false;
  }
}

export type QuarantineResult =
  | {
      accepted: false;
      quarantined: boolean;
      code: 'INVALID_MIME' | 'EMPTY_FILE' | 'SIZE_EXCEEDED' | 'MAGIC_MISMATCH' | 'INVALID_ORG' | 'SCANNER_UNAVAILABLE' | 'MALWARE_DETECTED';
      reason: string;
      quarantineKey?: string;
      sha256?: string;
      expiresAt?: string;
      signedUrl: null;
    }
  | {
      accepted: true;
      quarantined: false;
      scanVerdict: 'clean';
      quarantineKey: string;
      safeFilename: string;
      sha256: string;
      expiresAt: string;
      signedUrl: null; // Signed download URL issued only by separate authorized storage endpoint
    };

export async function validateAndQuarantineAttachment(input: {
  organizationId: string;
  filename: string;
  mimeType: string;
  bytes: Uint8Array;
  scannerFn?: (sha256: string, bytes: Uint8Array, mimeType: string) => Promise<'clean' | 'infected' | 'unavailable'>;
}): Promise<QuarantineResult> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(input.organizationId)) {
    return { accepted: false, quarantined: false, code: 'INVALID_ORG', reason: 'Valid organization UUID required.', signedUrl: null };
  }
  const mime = input.mimeType.trim().toLowerCase();
  const ext = ALLOWED_ATTACHMENT_MIMES.get(mime);
  if (!ext) {
    return { accepted: false, quarantined: false, code: 'INVALID_MIME', reason: `MIME type '${mime}' is not allowlisted.`, signedUrl: null };
  }
  if (input.bytes.byteLength === 0) {
    return { accepted: false, quarantined: false, code: 'EMPTY_FILE', reason: 'Empty attachment rejected.', signedUrl: null };
  }
  if (input.bytes.byteLength > MAX_ATTACHMENT_BYTES) {
    return { accepted: false, quarantined: false, code: 'SIZE_EXCEEDED', reason: `Attachment exceeds ${MAX_ATTACHMENT_BYTES} bytes limit.`, signedUrl: null };
  }
  if (!verifyMagicBytes(mime, input.bytes)) {
    return { accepted: false, quarantined: false, code: 'MAGIC_MISMATCH', reason: `File bytes do not match declared '${mime}' signature.`, signedUrl: null };
  }

  const sha256 = crypto.createHash('sha256').update(input.bytes).digest('hex');
  const safeFilename = sanitizeAttachmentFilename(input.filename);
  const quarantineKey = `quarantine/${input.organizationId.toLowerCase()}/${sha256}.${ext}`;
  const expiresAt = new Date(Date.now() + QUARANTINE_TTL_HOURS * 60 * 60 * 1000).toISOString();

  let verdict: 'clean' | 'infected' | 'unavailable' = 'unavailable';
  if (input.scannerFn) {
    verdict = await input.scannerFn(sha256, input.bytes, mime);
  } else if (!process.env.ATTACHMENT_AV_SCANNER_URL?.trim()) {
    verdict = 'unavailable';
  }

  if (verdict === 'infected') {
    return {
      accepted: false,
      quarantined: true,
      code: 'MALWARE_DETECTED',
      reason: 'Attachment blocked by malware scanner and held in quarantine.',
      quarantineKey,
      sha256,
      expiresAt,
      signedUrl: null,
    };
  }
  if (verdict === 'unavailable') {
    return {
      accepted: false,
      quarantined: true,
      code: 'SCANNER_UNAVAILABLE',
      reason: 'AV scanning service is not configured; unscanned attachments stay fail-closed.',
      quarantineKey,
      sha256,
      expiresAt,
      signedUrl: null,
    };
  }

  return {
    accepted: true,
    quarantined: false,
    scanVerdict: 'clean',
    quarantineKey,
    safeFilename,
    sha256,
    expiresAt,
    signedUrl: null,
  };
}
