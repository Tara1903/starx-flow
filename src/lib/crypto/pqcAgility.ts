/**
 * StarX Flow — Post-Quantum Cryptographic Agility Foundation (Server-Only)
 *
 * Implements standardized NIST FIPS 203 (ML-KEM-768), NIST FIPS 204 (ML-DSA-65),
 * and RFC 8032 (Ed25519) via native Node.js OpenSSL 3.5+ `node:crypto` APIs.
 *
 * Security invariants:
 *   - Server-only: throws immediately if imported or invoked inside a browser context.
 *   - Zero synchronous cold-start crypto bloat on health endpoints: uses lightweight
 *     native runtime discovery + lazy cached verification with shared init promise.
 *   - Hybrid KEM combiner binds recipient ML-KEM + X25519 SPKIs, ephemeral X25519 SPKI,
 *     ML-KEM ciphertext digest, and AAD context inside HKDF-SHA256.
 *   - Explicit algorithm allowlists reject unknown/downgrade algorithm identifiers.
 */

import crypto from 'node:crypto';

if (typeof window !== 'undefined') {
  throw new Error('SECURITY_BOUNDARY_VIOLATION: pqcAgility must never execute in browser bundles.');
}

export const SUPPORTED_SIGNATURE_ALGORITHMS = ['ed25519', 'ml-dsa-65'] as const;
export type SupportedSignatureAlgorithm = (typeof SUPPORTED_SIGNATURE_ALGORITHMS)[number];

export const SUPPORTED_KEM_ALGORITHMS = ['ml-kem-768'] as const;
export type SupportedKemAlgorithm = (typeof SUPPORTED_KEM_ALGORITHMS)[number];

export const HYBRID_SIGNATURE_SUITE_V1 = 'ed25519+ml-dsa-65' as const;
export const HYBRID_KEM_SUITE_V1 = 'x25519+ml-kem-768+hkdf-sha256+aes-256-gcm' as const;

export const MAX_SIGNATURE_BYTES: Record<SupportedSignatureAlgorithm, number> = {
  ed25519: 64,
  'ml-dsa-65': 3400, // FIPS 204 ML-DSA-65 exact signature length is 3,309 bytes
};

export const EXACT_ML_DSA_65_SIG_BYTES = 3309;
export const EXACT_ED25519_SIG_BYTES = 64;
export const EXACT_ML_KEM_768_CIPHERTEXT_BYTES = 1088;
export const EXACT_ML_KEM_768_SHARED_SECRET_BYTES = 32;

export interface PqcRuntimeCapabilities {
  nodeVersion: string;
  opensslVersion: string;
  ed25519: boolean;
  x25519: boolean;
  mlDsa65: boolean;
  mlKem768: boolean;
  hybridSignaturesReady: boolean;
  hybridKemReady: boolean;
  probeMethod: 'lightweight_native_discovery' | 'full_cryptographic_self_test' | 'test_override';
  probedAt: string;
  unavailableReason?: string;
}

export interface GeneratedKeyPairPem {
  algorithm: SupportedSignatureAlgorithm | SupportedKemAlgorithm;
  publicKeyPem: string;
  privateKeyPem: string;
  fingerprintSha256: string;
}

export interface HybridKemEnvelope {
  version: 'v1';
  suite: typeof HYBRID_KEM_SUITE_V1;
  recipientKeyFingerprint: string;
  recipientX25519Fingerprint?: string;
  kemCiphertextB64u: string;
  ephemeralX25519SpkiB64u: string;
  ivB64u: string;
  tagB64u: string;
  ciphertextB64u: string;
}

let cachedLightweightCaps: PqcRuntimeCapabilities | null = null;
let cachedVerifiedCaps: PqcRuntimeCapabilities | null = null;
let pendingInitPromise: Promise<PqcRuntimeCapabilities> | null = null;
let overrideCapabilitiesForTest: PqcRuntimeCapabilities | null = null;

export function __setRuntimeCapabilitiesForTest(caps: PqcRuntimeCapabilities | null): void {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Cannot override PQC runtime capabilities in production.');
  }
  overrideCapabilitiesForTest = caps;
}

function parseSemverTuple(ver: string): [number, number, number] {
  const parts = ver.split(/[^0-9]/).filter(Boolean).map((n) => parseInt(n, 10));
  return [parts[0] || 0, parts[1] || 0, parts[2] || 0];
}

function isOpenSsl35OrNewer(opensslVer: string): boolean {
  const [major, minor] = parseSemverTuple(opensslVer);
  return major > 3 || (major === 3 && minor >= 5);
}

/**
 * Inexpensive O(1) runtime capability discovery suitable for health checks.
 * Avoids synchronous key generation on cold public endpoints (eliminating the ~900ms tax).
 */
export function getLightweightPqcReadiness(forceRefresh = false): PqcRuntimeCapabilities {
  if (overrideCapabilitiesForTest) return overrideCapabilitiesForTest;
  if (cachedVerifiedCaps && !forceRefresh) return cachedVerifiedCaps;
  if (cachedLightweightCaps && !forceRefresh) return cachedLightweightCaps;

  const nodeVersion = process.versions.node;
  const opensslVersion = process.versions.openssl || '0.0.0';
  const [nodeMajor] = parseSemverTuple(nodeVersion);
  const openSslOk = isOpenSsl35OrNewer(opensslVersion);
  const kemFnsOk =
    typeof (crypto as any).encapsulate === 'function' &&
    typeof (crypto as any).decapsulate === 'function';
  const ed25519Ok = typeof crypto.generateKeyPairSync === 'function';
  const x25519Ok = typeof crypto.diffieHellman === 'function';
  const mlDsaOk = openSslOk && nodeMajor >= 24;
  const mlKemOk = openSslOk && nodeMajor >= 24 && kemFnsOk;

  const reasons: string[] = [];
  if (!openSslOk) reasons.push(`OpenSSL ${opensslVersion} < 3.5.0`);
  if (!mlDsaOk) reasons.push('ML-DSA-65 requires Node >= 24 + OpenSSL >= 3.5');
  if (!mlKemOk) reasons.push('ML-KEM-768 requires Node >= 24 + OpenSSL >= 3.5 + encapsulate/decapsulate');

  cachedLightweightCaps = {
    nodeVersion,
    opensslVersion,
    ed25519: ed25519Ok,
    x25519: x25519Ok,
    mlDsa65: mlDsaOk,
    mlKem768: mlKemOk,
    hybridSignaturesReady: ed25519Ok && mlDsaOk,
    hybridKemReady: mlKemOk && x25519Ok,
    probeMethod: 'lightweight_native_discovery',
    probedAt: new Date().toISOString(),
    ...(reasons.length ? { unavailableReason: reasons.join('; ') } : {}),
  };

  return cachedLightweightCaps;
}

function probeAlgorithmRoundTrip(alg: 'ed25519' | 'ml-dsa-65' | 'ml-kem-768'): boolean {
  try {
    const kp = crypto.generateKeyPairSync(alg as any);
    if (alg === 'ml-kem-768') {
      if (typeof (crypto as any).encapsulate !== 'function' || typeof (crypto as any).decapsulate !== 'function') {
        return false;
      }
      const { sharedKey, ciphertext } = (crypto as any).encapsulate(kp.publicKey);
      const unwrapped = (crypto as any).decapsulate(kp.privateKey, ciphertext);
      return Buffer.isBuffer(sharedKey) && Buffer.isBuffer(unwrapped) && crypto.timingSafeEqual(sharedKey, unwrapped);
    }
    const sample = Buffer.from('starx-pqc-runtime-probe', 'utf8');
    const sig = crypto.sign(null, sample, kp.privateKey);
    return crypto.verify(null, sample, kp.publicKey, sig);
  } catch {
    return false;
  }
}

/**
 * Performs lazy process-local cryptographic verification for active signing/verification paths.
 * Excludes unused SLH-DSA Sphinx+ keygen (the ~850ms cold-start bottleneck in Phase 1).
 */
export function detectPqcRuntimeCapabilities(forceRefresh = false): PqcRuntimeCapabilities {
  if (overrideCapabilitiesForTest) return overrideCapabilitiesForTest;
  if (cachedVerifiedCaps && !forceRefresh) return cachedVerifiedCaps;

  const ed25519 = probeAlgorithmRoundTrip('ed25519');
  const x25519 = (() => {
    try {
      const a = crypto.generateKeyPairSync('x25519');
      const b = crypto.generateKeyPairSync('x25519');
      return crypto.diffieHellman({ privateKey: a.privateKey, publicKey: b.publicKey }).length === 32;
    } catch {
      return false;
    }
  })();
  const mlDsa65 = probeAlgorithmRoundTrip('ml-dsa-65');
  const mlKem768 = probeAlgorithmRoundTrip('ml-kem-768');

  const reasons: string[] = [];
  if (!ed25519) reasons.push('ed25519 unavailable');
  if (!x25519) reasons.push('x25519 unavailable');
  if (!mlDsa65) reasons.push('ml-dsa-65 (FIPS 204) unavailable in runtime OpenSSL');
  if (!mlKem768) reasons.push('ml-kem-768 (FIPS 203) unavailable in runtime OpenSSL');

  cachedVerifiedCaps = {
    nodeVersion: process.versions.node,
    opensslVersion: process.versions.openssl || 'unknown',
    ed25519,
    x25519,
    mlDsa65,
    mlKem768,
    hybridSignaturesReady: ed25519 && mlDsa65,
    hybridKemReady: mlKem768 && x25519,
    probeMethod: 'full_cryptographic_self_test',
    probedAt: new Date().toISOString(),
    ...(reasons.length ? { unavailableReason: reasons.join('; ') } : {}),
  };

  return cachedVerifiedCaps;
}

/**
 * Shared async initialization promise so concurrent startup verifiers do not duplicate probes.
 */
export async function ensurePqcRuntimeCapabilities(forceRefresh = false): Promise<PqcRuntimeCapabilities> {
  if (overrideCapabilitiesForTest) return overrideCapabilitiesForTest;
  if (cachedVerifiedCaps && !forceRefresh) return cachedVerifiedCaps;
  if (!pendingInitPromise || forceRefresh) {
    pendingInitPromise = Promise.resolve().then(() => detectPqcRuntimeCapabilities(forceRefresh));
  }
  try {
    return await pendingInitPromise;
  } finally {
    if (!cachedVerifiedCaps) pendingInitPromise = null;
  }
}

export function assertSignatureAlgorithmAllowed(alg: string): SupportedSignatureAlgorithm {
  if (!SUPPORTED_SIGNATURE_ALGORITHMS.includes(alg as SupportedSignatureAlgorithm)) {
    throw new Error(`UNSUPPORTED_SIGNATURE_ALGORITHM: "${alg}" is not in the explicit allowlist.`);
  }
  return alg as SupportedSignatureAlgorithm;
}

export function computePublicKeyFingerprint(publicKeyPem: string): string {
  const keyObj = crypto.createPublicKey(publicKeyPem);
  const spkiDer = keyObj.export({ type: 'spki', format: 'der' });
  return crypto.createHash('sha256').update(spkiDer).digest('base64url');
}

export function generateAsymmetricKeyPair(
  algorithm: SupportedSignatureAlgorithm | SupportedKemAlgorithm
): GeneratedKeyPairPem {
  if (
    !SUPPORTED_SIGNATURE_ALGORITHMS.includes(algorithm as SupportedSignatureAlgorithm) &&
    !SUPPORTED_KEM_ALGORITHMS.includes(algorithm as SupportedKemAlgorithm)
  ) {
    throw new Error(`UNSUPPORTED_ALGORITHM: "${algorithm}"`);
  }

  const caps = detectPqcRuntimeCapabilities();
  if (algorithm === 'ml-dsa-65' && !caps.mlDsa65) {
    throw new Error(`RUNTIME_PQC_UNAVAILABLE: ml-dsa-65 is unavailable on Node ${caps.nodeVersion} / OpenSSL ${caps.opensslVersion}`);
  }
  if (algorithm === 'ml-kem-768' && !caps.mlKem768) {
    throw new Error(`RUNTIME_PQC_UNAVAILABLE: ml-kem-768 is unavailable on Node ${caps.nodeVersion} / OpenSSL ${caps.opensslVersion}`);
  }

  const { publicKey, privateKey } = crypto.generateKeyPairSync(algorithm as any);
  const publicKeyPem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
  const privateKeyPem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();

  return {
    algorithm,
    publicKeyPem,
    privateKeyPem,
    fingerprintSha256: computePublicKeyFingerprint(publicKeyPem),
  };
}

export function signPayload(
  algorithm: SupportedSignatureAlgorithm,
  message: Buffer | string,
  privateKeyPem: string
): Buffer {
  const checkedAlg = assertSignatureAlgorithmAllowed(algorithm);
  const caps = detectPqcRuntimeCapabilities();
  if (checkedAlg === 'ml-dsa-65' && !caps.mlDsa65) {
    throw new Error('RUNTIME_PQC_UNAVAILABLE: ml-dsa-65 signing unavailable in current runtime');
  }
  if (checkedAlg === 'ed25519' && !caps.ed25519) {
    throw new Error('RUNTIME_CRYPTO_UNAVAILABLE: ed25519 signing unavailable in current runtime');
  }

  const privKey = crypto.createPrivateKey(privateKeyPem);
  if (String(privKey.asymmetricKeyType) !== checkedAlg) {
    throw new Error(`KEY_ALGORITHM_MISMATCH: expected private key "${checkedAlg}", got "${String(privKey.asymmetricKeyType)}"`);
  }

  const payload = typeof message === 'string' ? Buffer.from(message, 'utf8') : message;
  return crypto.sign(null, payload, privKey);
}

export function verifyPayload(
  algorithm: SupportedSignatureAlgorithm,
  message: Buffer | string,
  publicKeyPem: string,
  signature: Buffer
): boolean {
  const checkedAlg = assertSignatureAlgorithmAllowed(algorithm);
  const caps = detectPqcRuntimeCapabilities();
  if (checkedAlg === 'ml-dsa-65' && !caps.mlDsa65) {
    throw new Error('RUNTIME_PQC_UNAVAILABLE: ml-dsa-65 verification unavailable in current runtime');
  }

  if (!Buffer.isBuffer(signature) || signature.length === 0 || signature.length > MAX_SIGNATURE_BYTES[checkedAlg]) {
    return false;
  }
  if (checkedAlg === 'ed25519' && signature.length !== EXACT_ED25519_SIG_BYTES) {
    return false;
  }
  if (checkedAlg === 'ml-dsa-65' && signature.length !== EXACT_ML_DSA_65_SIG_BYTES) {
    return false;
  }

  try {
    const pubKey = crypto.createPublicKey(publicKeyPem);
    if (String(pubKey.asymmetricKeyType) !== checkedAlg) {
      return false;
    }
    const payload = typeof message === 'string' ? Buffer.from(message, 'utf8') : message;
    return crypto.verify(null, payload, pubKey, signature);
  } catch {
    return false;
  }
}

function deriveHybridKemAesKey(params: {
  mlkemSecret: Buffer;
  x25519Secret: Buffer;
  recipientKemSpki: Buffer;
  recipientX25519Spki: Buffer;
  ephemeralX25519Spki: Buffer;
  kemCiphertext: Buffer;
  aadContext: string;
}): Buffer {
  const combinedIkm = Buffer.concat([params.mlkemSecret, params.x25519Secret]);
  const info = Buffer.concat([
    Buffer.from(`${HYBRID_KEM_SUITE_V1}:`, 'utf8'),
    crypto.createHash('sha256').update(params.recipientKemSpki).digest(),
    crypto.createHash('sha256').update(params.recipientX25519Spki).digest(),
    crypto.createHash('sha256').update(params.ephemeralX25519Spki).digest(),
    crypto.createHash('sha256').update(params.kemCiphertext).digest(),
    crypto.createHash('sha256').update(params.aadContext, 'utf8').digest(),
  ]);

  return Buffer.from(
    crypto.hkdfSync('sha256', combinedIkm, Buffer.from('STARX-HYBRID-KEM-SALT-V1', 'utf8'), info, 32)
  );
}

/**
 * Hybrid Key Establishment (X25519 + NIST FIPS 203 ML-KEM-768 -> HKDF-SHA256 -> AES-256-GCM).
 * Used exclusively for data confidentiality / key wrapping (NOT authentication).
 */
export function sealHybridEnvelope(params: {
  plaintext: Buffer | string;
  recipientMlKemPublicKeyPem: string;
  recipientX25519PublicKeyPem: string;
  aadContext?: string;
}): HybridKemEnvelope {
  const caps = detectPqcRuntimeCapabilities();
  if (!caps.mlKem768) {
    throw new Error('RUNTIME_PQC_UNAVAILABLE: ml-kem-768 unavailable for hybrid key establishment');
  }

  const kemPub = crypto.createPublicKey(params.recipientMlKemPublicKeyPem);
  const xPub = crypto.createPublicKey(params.recipientX25519PublicKeyPem);
  if (String(kemPub.asymmetricKeyType) !== 'ml-kem-768') {
    throw new Error(`KEY_ALGORITHM_MISMATCH: expected ml-kem-768, got ${String(kemPub.asymmetricKeyType)}`);
  }
  if (String(xPub.asymmetricKeyType) !== 'x25519') {
    throw new Error(`KEY_ALGORITHM_MISMATCH: expected x25519, got ${String(xPub.asymmetricKeyType)}`);
  }

  const { sharedKey: mlkemSecret, ciphertext: kemCiphertext } = (crypto as any).encapsulate(kemPub) as {
    sharedKey: Buffer;
    ciphertext: Buffer;
  };
  const ephX = crypto.generateKeyPairSync('x25519');
  const x25519Secret = crypto.diffieHellman({ privateKey: ephX.privateKey, publicKey: xPub });

  const recipientFingerprint = computePublicKeyFingerprint(params.recipientMlKemPublicKeyPem);
  const recipientX25519Fingerprint = computePublicKeyFingerprint(params.recipientX25519PublicKeyPem);
  const ephXSpki = ephX.publicKey.export({ type: 'spki', format: 'der' });
  const kemSpki = kemPub.export({ type: 'spki', format: 'der' });
  const xSpki = xPub.export({ type: 'spki', format: 'der' });
  const aadContext = params.aadContext || '';

  const aesKey = deriveHybridKemAesKey({
    mlkemSecret,
    x25519Secret,
    recipientKemSpki: kemSpki,
    recipientX25519Spki: xSpki,
    ephemeralX25519Spki: ephXSpki,
    kemCiphertext,
    aadContext,
  });

  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', aesKey, iv, { authTagLength: 16 });
  cipher.setAAD(Buffer.from(`${HYBRID_KEM_SUITE_V1}:${aadContext}`, 'utf8'));

  const plainBuf = typeof params.plaintext === 'string' ? Buffer.from(params.plaintext, 'utf8') : params.plaintext;
  const ct = Buffer.concat([cipher.update(plainBuf), cipher.final()]);
  const tag = cipher.getAuthTag();

  return {
    version: 'v1',
    suite: HYBRID_KEM_SUITE_V1,
    recipientKeyFingerprint: recipientFingerprint,
    recipientX25519Fingerprint,
    kemCiphertextB64u: kemCiphertext.toString('base64url'),
    ephemeralX25519SpkiB64u: ephXSpki.toString('base64url'),
    ivB64u: iv.toString('base64url'),
    tagB64u: tag.toString('base64url'),
    ciphertextB64u: ct.toString('base64url'),
  };
}

export function openHybridEnvelope(params: {
  envelope: HybridKemEnvelope;
  recipientMlKemPrivateKeyPem: string;
  recipientX25519PrivateKeyPem: string;
  aadContext?: string;
}): Buffer {
  const caps = detectPqcRuntimeCapabilities();
  if (!caps.mlKem768) {
    throw new Error('RUNTIME_PQC_UNAVAILABLE: ml-kem-768 unavailable for hybrid key decapsulation');
  }
  const { envelope } = params;
  if (envelope.version !== 'v1' || envelope.suite !== HYBRID_KEM_SUITE_V1) {
    throw new Error('UNSUPPORTED_KEM_SUITE');
  }

  const kemPriv = crypto.createPrivateKey(params.recipientMlKemPrivateKeyPem);
  const xPriv = crypto.createPrivateKey(params.recipientX25519PrivateKeyPem);
  if (String(kemPriv.asymmetricKeyType) !== 'ml-kem-768' || String(xPriv.asymmetricKeyType) !== 'x25519') {
    throw new Error('KEY_ALGORITHM_MISMATCH');
  }

  const recipientKemPubSpki = crypto.createPublicKey(kemPriv).export({ type: 'spki', format: 'der' });
  const recipientX25519PubSpki = crypto.createPublicKey(xPriv).export({ type: 'spki', format: 'der' });
  const expectedKemFp = crypto.createHash('sha256').update(recipientKemPubSpki).digest('base64url');
  if (envelope.recipientKeyFingerprint !== expectedKemFp) {
    throw new Error('RECIPIENT_KEM_KEY_MISMATCH');
  }
  if (envelope.recipientX25519Fingerprint) {
    const expectedXFp = crypto.createHash('sha256').update(recipientX25519PubSpki).digest('base64url');
    if (envelope.recipientX25519Fingerprint !== expectedXFp) {
      throw new Error('RECIPIENT_X25519_KEY_MISMATCH');
    }
  }

  const kemCt = Buffer.from(envelope.kemCiphertextB64u, 'base64url');
  if (kemCt.length !== EXACT_ML_KEM_768_CIPHERTEXT_BYTES) {
    throw new Error('INVALID_KEM_CIPHERTEXT_LENGTH');
  }

  const ephXSpki = Buffer.from(envelope.ephemeralX25519SpkiB64u, 'base64url');
  const ephXPub = crypto.createPublicKey({ key: ephXSpki, format: 'der', type: 'spki' });
  if (String(ephXPub.asymmetricKeyType) !== 'x25519') {
    throw new Error('INVALID_EPHEMERAL_KEY_TYPE');
  }

  const iv = Buffer.from(envelope.ivB64u, 'base64url');
  const tag = Buffer.from(envelope.tagB64u, 'base64url');
  if (iv.length !== 12 || tag.length !== 16) {
    throw new Error('INVALID_AEAD_PARAMETERS');
  }

  const mlkemSecret = (crypto as any).decapsulate(kemPriv, kemCt) as Buffer;
  const x25519Secret = crypto.diffieHellman({ privateKey: xPriv, publicKey: ephXPub });
  const aadContext = params.aadContext || '';

  const aesKey = deriveHybridKemAesKey({
    mlkemSecret,
    x25519Secret,
    recipientKemSpki: recipientKemPubSpki,
    recipientX25519Spki: recipientX25519PubSpki,
    ephemeralX25519Spki: ephXSpki,
    kemCiphertext: kemCt,
    aadContext,
  });

  const ct = Buffer.from(envelope.ciphertextB64u, 'base64url');
  const decipher = crypto.createDecipheriv('aes-256-gcm', aesKey, iv, { authTagLength: 16 });
  decipher.setAuthTag(tag);
  decipher.setAAD(Buffer.from(`${HYBRID_KEM_SUITE_V1}:${aadContext}`, 'utf8'));

  return Buffer.concat([decipher.update(ct), decipher.final()]);
}
