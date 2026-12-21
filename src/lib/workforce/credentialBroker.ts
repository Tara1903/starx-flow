/**
 * StarX Agentic Workforce V1 — Separated Credential Broker (D-02 / F-02 Fix)
 *
 * Security invariants:
 *  1. Platform Vault uses VAULT_ENCRYPTION_KEY (src/lib/command/vault.ts).
 *  2. Customer external connections use ENCRYPTION_KEY with purpose-separated HKDF-SHA256
 *     subkey derivation (`starx-customer-conn-v2`) — ZERO service-role/JWT fallback!
 *  3. AES-256-GCM with 96-bit CSPRNG IV and AAD binding (domainScope | orgId | connectionId | purpose).
 *  4. New writes ALWAYS emit `enc:v2:<iv-hex>:<tag-hex>:<ciphertext-hex>`.
 *  5. Backward-compatible reads of legitimate legacy `enc:v1:` envelopes ONLY (NEVER plaintext!).
 *  6. Failed decryption throws explicitly — NEVER returns raw ciphertext or guesses plaintext.
 *  7. Decrypted credentials stay strictly server-side inside ephemeral callback scope.
 */

import crypto from 'node:crypto';
import { CredentialEncryption } from '@/lib/security/encryption';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;
const TAG_LENGTH = 16;
const HKDF_INFO_CUSTOMER_V2 = 'starx-flow:customer-connection-credentials:v2';
const HKDF_SALT_V2 = 'starx-flow-workforce-v2-salt';

export interface CredentialAadContext {
  domainScope: 'workspace' | 'platform';
  organizationId: string | null;
  connectionId: string;
  purpose: 'external_connection' | 'oauth_pkce' | 'mcp_auth';
}

function getCustomerMasterSecret(): string {
  const secret = process.env.ENCRYPTION_KEY?.trim() || process.env.ENCRYPTION_SECRET_KEY?.trim();
  if (!secret) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('CRITICAL: Dedicated ENCRYPTION_KEY is required for customer connection credentials.');
    }
    return 'starx-flow-local-test-customer-encryption-key-v2-nonprod-only';
  }
  // Ensure customer key domain is strictly separated from platform Vault key when both exist
  if (
    process.env.NODE_ENV === 'production' &&
    process.env.VAULT_ENCRYPTION_KEY?.trim() &&
    secret === process.env.VAULT_ENCRYPTION_KEY.trim()
  ) {
    throw new Error('SECURITY VIOLATION: Customer ENCRYPTION_KEY must differ from platform VAULT_ENCRYPTION_KEY.');
  }
  return secret;
}

function deriveCustomerKeyV2(): Buffer {
  const ikm = Buffer.from(getCustomerMasterSecret(), 'utf8');
  return Buffer.from(
    crypto.hkdfSync('sha256', ikm, Buffer.from(HKDF_SALT_V2, 'utf8'), Buffer.from(HKDF_INFO_CUSTOMER_V2, 'utf8'), 32)
  );
}

function serializeAad(ctx: CredentialAadContext): Buffer {
  return Buffer.from(
    `${ctx.domainScope}|${ctx.organizationId ?? 'platform'}|${ctx.connectionId}|${ctx.purpose}`,
    'utf8'
  );
}

export function fingerprintCredentialMaterial(serialized: string): { fingerprint: string; last4: string } {
  const digest = crypto.createHash('sha256').update(serialized).digest('hex').slice(0, 16);
  const last4 = serialized.length >= 4 ? serialized.slice(-4) : '****';
  return { fingerprint: `sha256:${digest}`, last4 };
}

/**
 * Encrypts customer connection credentials strictly in AAD-bound enc:v2 format.
 */
export function encryptCustomerCredentialV2(
  payload: Record<string, unknown> | string,
  aadCtx: CredentialAadContext
): { ciphertext: string; keyVersion: 'v2'; fingerprint: string; last4: string } {
  const plaintext = typeof payload === 'string' ? payload : JSON.stringify(payload);
  if (!plaintext || plaintext.trim().length === 0) {
    throw new Error('Cannot encrypt empty credential payload.');
  }
  const key = deriveCustomerKeyV2();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv, { authTagLength: TAG_LENGTH });
  cipher.setAAD(serializeAad(aadCtx));

  let ct = cipher.update(plaintext, 'utf8', 'hex');
  ct += cipher.final('hex');
  const tag = cipher.getAuthTag().toString('hex');

  const rawHint =
    typeof payload === 'string'
      ? payload
      : String(payload.apiKey || payload.accessToken || payload.bearerToken || '');
  const fp = fingerprintCredentialMaterial(rawHint || plaintext);

  return {
    ciphertext: `enc:v2:${iv.toString('hex')}:${tag}:${ct}`,
    keyVersion: 'v2',
    fingerprint: fp.fingerprint,
    last4: fp.last4,
  };
}

/**
 * Decrypts enc:v2 (AAD-verified) or legitimate legacy enc:v1 envelopes.
 * NEVER falls back to plaintext! Throws on corrupted/tampered/mismatched-AAD payloads.
 */
export function decryptCustomerCredential<T = Record<string, unknown>>(
  envelope: string | null | undefined,
  aadCtx: CredentialAadContext,
  options?: { allowLegacyV1?: boolean }
): T {
  if (!envelope || typeof envelope !== 'string') {
    throw new Error('CREDENTIAL_MISSING');
  }

  if (envelope.startsWith('enc:v2:')) {
    const parts = envelope.split(':');
    if (parts.length !== 5) {
      throw new Error('CREDENTIAL_MALFORMED_V2');
    }
    const key = deriveCustomerKeyV2();
    const iv = Buffer.from(parts[2], 'hex');
    const tag = Buffer.from(parts[3], 'hex');
    if (iv.length !== IV_LENGTH || tag.length !== TAG_LENGTH) {
      throw new Error('CREDENTIAL_INVALID_PARAMS_V2');
    }
    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv, { authTagLength: TAG_LENGTH });
    decipher.setAAD(serializeAad(aadCtx));
    decipher.setAuthTag(tag);

    let decrypted = decipher.update(parts[4], 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    try {
      return JSON.parse(decrypted) as T;
    } catch {
      return decrypted as unknown as T;
    }
  }

  if (envelope.startsWith('enc:v1:')) {
    if (options?.allowLegacyV1 === false) {
      throw new Error('CREDENTIAL_LEGACY_V1_DISALLOWED');
    }
    // Uses existing CredentialEncryption for legitimate enc:v1 rows ONLY
    return CredentialEncryption.decrypt<T>(envelope);
  }

  // Strictly refuse plaintext fallback! (D-02 requirement)
  throw new Error('CREDENTIAL_PLAINTEXT_OR_UNKNOWN_FORMAT_REJECTED');
}

/**
 * Checks envelope format validity for health diagnostics (fixes F-03: supports v1 & v2).
 */
export function isSupportedEncryptedEnvelope(envelope: string | null | undefined): boolean {
  if (!envelope || typeof envelope !== 'string') return false;
  return envelope.startsWith('enc:v2:') || envelope.startsWith('enc:v1:');
}

export function canDecryptSupportedEnvelope(
  envelope: string | null | undefined,
  aadCtx?: CredentialAadContext
): boolean {
  if (!isSupportedEncryptedEnvelope(envelope)) return false;
  try {
    if (envelope!.startsWith('enc:v2:')) {
      if (!aadCtx) {
        const parts = envelope!.split(':');
        return parts.length === 5 && parts[2].length === 24 && parts[3].length === 32;
      }
      decryptCustomerCredential(envelope, aadCtx);
      return true;
    }
    const val = CredentialEncryption.decrypt<Record<string, unknown>>(envelope!);
    return Boolean(val && typeof val === 'object');
  } catch {
    return false;
  }
}

/**
 * Scrubs any known secret value from error messages/logs/telemetry.
 */
export function scrubCredentialValues(text: string, secretValues: Array<string | undefined | null>): string {
  let clean = text;
  for (const val of secretValues) {
    if (val && val.length >= 6) {
      clean = clean.split(val).join('[REDACTED_CREDENTIAL]');
    }
  }
  return clean;
}

/**
 * Ephemeral server-only credential delivery helper.
 * Ensures secrets never leak out of error strings.
 */
export async function withDecryptedCredential<TResult, TCred extends Record<string, unknown> = Record<string, unknown>>(
  envelope: string,
  aadCtx: CredentialAadContext,
  fn: (cred: TCred) => Promise<TResult>,
  options?: { allowLegacyV1?: boolean }
): Promise<TResult> {
  const cred = decryptCustomerCredential<TCred>(envelope, aadCtx, options);
  const secrets = Object.values(cred).filter((v): v is string => typeof v === 'string' && v.length >= 6);
  try {
    return await fn(cred);
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : 'External request failed.';
    throw new Error(scrubCredentialValues(rawMsg, secrets));
  }
}
