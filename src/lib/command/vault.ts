/**
 * StarX Command 2.0 — Dual-Tier Secure Credential Vault (ADR-006)
 * Tier 1: Encrypted runtime provider credentials (AI/email) in DB using AES-256-GCM
 *         with unique CSPRNG nonces, key separation, key versioning, bounded probe,
 *         atomic swap, and grace rollback.
 * Tier 2: Root infrastructure credentials (DATABASE_URL, SUPABASE_SERVICE_ROLE_KEY,
 *         ENCRYPTION_KEY, VERCEL_TOKEN, GitHub secrets) stay strictly in host secret stores.
 * Zero plaintext secrets are ever returned in API responses or audit records.
 */

import crypto from 'node:crypto';
import { CredentialEncryption } from '@/lib/security/encryption';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

export const TIER1_PROVIDERS = ['nvidia_ai', 'google_gemini', 'resend_email', 'creem_test'] as const;
export type Tier1ProviderKey = (typeof TIER1_PROVIDERS)[number];

export interface Tier2RootSecretDescriptor {
  key: string;
  store: 'vercel_env' | 'github_actions' | 'supabase_platform';
  configured: boolean | null;
  availability: 'verified_present' | 'verified_absent' | 'unknown_external_store';
  classification: 'root_infrastructure';
  mutableFromUi: false;
  note: string;
}

export interface VaultCredentialMetadata {
  id: string;
  provider_key: Tier1ProviderKey;
  slot_label: string;
  version: number;
  key_version: string;
  secret_fingerprint: string;
  last4: string;
  status: string;
  probe_status: string | null;
  probe_latency_ms: number | null;
  last_probed_at: string | null;
  activated_at: string | null;
  grace_expires_at: string | null;
  revoked_at: string | null;
  rotation_note: string | null;
  created_at: string;
}

const PROBE_TIMEOUT_MS = 5000;

/**
 * Computes a deterministic, non-reversible SHA-256 fingerprint prefix + last4 suffix.
 */
export function fingerprintSecret(plaintext: string): { fingerprint: string; last4: string } {
  const trimmed = plaintext.trim();
  const digest = crypto.createHash('sha256').update(trimmed).digest('hex').slice(0, 16);
  const last4 = trimmed.length >= 4 ? trimmed.slice(-4) : '****';
  return { fingerprint: `sha256:${digest}`, last4 };
}

/**
 * Uses dedicated VAULT_ENCRYPTION_KEY if present for key separation, falling back to CredentialEncryption.
 */
export function encryptVaultSecret(plaintext: string): { ciphertext: string; keyVersion: string } {
  const clean = plaintext.trim();
  if (!clean || clean.length < 8) {
    throw new Error('Credential value is too short.');
  }
  const vaultKey = process.env.VAULT_ENCRYPTION_KEY?.trim();
  if (vaultKey) {
    const key = crypto.createHash('sha256').update(vaultKey).digest();
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv, { authTagLength: 16 });
    let encrypted = cipher.update(clean, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    const tag = cipher.getAuthTag().toString('hex');
    return {
      ciphertext: `enc:v2:${iv.toString('hex')}:${tag}:${encrypted}`,
      keyVersion: process.env.VAULT_KEY_VERSION?.trim() || 'v2',
    };
  }
  return {
    ciphertext: CredentialEncryption.encrypt(clean),
    keyVersion: 'v1',
  };
}

export function decryptVaultSecret(ciphertext: string): string {
  if (ciphertext.startsWith('enc:v2:')) {
    const vaultKey = process.env.VAULT_ENCRYPTION_KEY?.trim();
    if (!vaultKey) {
      throw new Error('VAULT_ENCRYPTION_KEY is required to decrypt v2 vault credentials.');
    }
    const parts = ciphertext.split(':');
    if (parts.length !== 5) throw new Error('Malformed v2 vault ciphertext.');
    const key = crypto.createHash('sha256').update(vaultKey).digest();
    const iv = Buffer.from(parts[2], 'hex');
    const tag = Buffer.from(parts[3], 'hex');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv, { authTagLength: 16 });
    decipher.setAuthTag(tag);
    let decrypted = decipher.update(parts[4], 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
  }
  const val = CredentialEncryption.decrypt<string>(ciphertext);
  return typeof val === 'string' ? val : String(val);
}

/**
 * Bounded, read-only connectivity probe against the target provider API.
 */
export async function probeTier1ProviderSecret(
  provider: Tier1ProviderKey,
  plaintext: string
): Promise<{ ok: boolean; status: string; latencyMs: number }> {
  const started = Date.now();
  try {
    let res: Response;
    if (provider === 'nvidia_ai') {
      res = await fetch('https://integrate.api.nvidia.com/v1/models', {
        method: 'GET',
        headers: { Authorization: `Bearer ${plaintext}` },
        signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
      });
    } else if (provider === 'google_gemini') {
      res = await fetch('https://generativelanguage.googleapis.com/v1beta/models', {
        method: 'GET',
        headers: { 'x-goog-api-key': plaintext },
        signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
      });
    } else if (provider === 'resend_email') {
      res = await fetch('https://api.resend.com/domains', {
        method: 'GET',
        headers: { Authorization: `Bearer ${plaintext}` },
        signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
      });
    } else {
      res = await fetch('https://test-api.creem.io/v1/products?limit=1', {
        method: 'GET',
        headers: { 'x-api-key': plaintext },
        signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
      });
    }
    const latencyMs = Date.now() - started;
    if (res.ok) return { ok: true, status: 'verified', latencyMs };
    return { ok: false, status: `http_${res.status}`, latencyMs };
  } catch (err) {
    const latencyMs = Date.now() - started;
    const isTimeout = err instanceof Error && err.name === 'TimeoutError';
    return { ok: false, status: isTimeout ? 'timeout' : 'network_error', latencyMs };
  }
}

export function listTier2RootSecrets(): Tier2RootSecretDescriptor[] {
  const check = (envName: string) => Boolean(process.env[envName]?.trim() && !process.env[envName]?.includes('your-'));
  const envDesc = (key: string, configured: boolean, note: string): Tier2RootSecretDescriptor => ({
    key,
    store: 'vercel_env',
    configured,
    availability: configured ? 'verified_present' : 'verified_absent',
    classification: 'root_infrastructure',
    mutableFromUi: false,
    note,
  });
  return [
    envDesc('SUPABASE_SERVICE_ROLE_KEY', check('SUPABASE_SERVICE_ROLE_KEY'), 'Tier 2 root database authority — rotate strictly via Supabase + Vercel.'),
    envDesc('ENCRYPTION_KEY', check('ENCRYPTION_KEY') || check('ENCRYPTION_SECRET_KEY'), 'Tier 2 customer encryption master key (separate from VAULT_ENCRYPTION_KEY).'),
    envDesc('VAULT_ENCRYPTION_KEY', check('VAULT_ENCRYPTION_KEY'), 'Tier 2 platform Vault master encryption key (separate from ENCRYPTION_KEY).'),
    envDesc('CREEM_API_KEY', check('CREEM_API_KEY'), 'Live Merchant of Record billing secret — protected in Vercel production env.'),
    envDesc('CREEM_WEBHOOK_SECRET', check('CREEM_WEBHOOK_SECRET'), 'Webhook HMAC verification secret — protected in Vercel env.'),
    {
      key: 'HYBRID_CRON_ED25519_PRIVATE_KEY_B64',
      store: 'github_actions',
      // Remediates F-11: Vercel runtime cannot inspect GitHub Actions secrets — report 'unknown_external_store', NEVER fabricate false!
      configured: null,
      availability: 'unknown_external_store',
      classification: 'root_infrastructure',
      mutableFromUi: false,
      note: 'Managed exclusively in GitHub Actions secrets (presence cannot be inspected from Vercel runtime; public key enrolled in Supabase).',
    },
    {
      key: 'HYBRID_CRON_MLDSA65_PRIVATE_KEY_B64',
      store: 'github_actions',
      configured: null,
      availability: 'unknown_external_store',
      classification: 'root_infrastructure',
      mutableFromUi: false,
      note: 'Post-quantum signing key managed exclusively in GitHub Actions secrets (presence not inspectable from Vercel runtime).',
    },
  ];
}

export function getEnvFallbackSummary(provider: Tier1ProviderKey): { configured: boolean; envVar: string; last4: string | null } {
  const envMap: Record<Tier1ProviderKey, string> = {
    nvidia_ai: 'NVIDIA_API_KEY',
    google_gemini: 'GEMINI_API_KEY',
    resend_email: 'RESEND_API_KEY',
    creem_test: 'CREEM_TEST_API_KEY',
  };
  const envVar = envMap[provider];
  const raw = process.env[envVar]?.trim();
  const configured = Boolean(raw && !raw.includes('your-'));
  return {
    configured,
    envVar,
    last4: configured && raw && raw.length >= 4 ? raw.slice(-4) : null,
  };
}

export async function listVaultCredentialsMetadata(): Promise<{
  items: VaultCredentialMetadata[];
  unavailable: boolean;
}> {
  const { data, error } = await supabaseAdmin
    .from('platform_provider_credentials')
    .select(
      'id, provider_key, slot_label, version, key_version, secret_fingerprint, last4, status, probe_status, probe_latency_ms, last_probed_at, activated_at, grace_expires_at, revoked_at, rotation_note, created_at'
    )
    .order('created_at', { ascending: false })
    .limit(100);

  if (error) return { items: [], unavailable: true };
  return { items: (data || []) as VaultCredentialMetadata[], unavailable: false };
}
