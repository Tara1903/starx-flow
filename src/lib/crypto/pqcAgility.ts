/**
 * StarX Flow — Post-Quantum Cryptographic Agility Foundation (Server-Only)
 *
 * Implements standardized NIST FIPS 203 (ML-KEM-768), NIST FIPS 204 (ML-DSA-65),
 * and RFC 8032 (Ed25519) via native Node.js OpenSSL 3.5+ `node:crypto` APIs.
 *
 * Security invariants:
 *   - Server-only: throws immediately if imported or invoked inside a browser context.
 *   - No hand-rolled math or legacy Kyber/Dilithium drafts.
 *   - Explicit algorithm allowlists reject unknown/downgrade algorithm identifiers.
 *   - Distinguishes key establishment (ML-KEM-768 + X25519) from authentication/signatures.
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
  mlDsa65: boolean;
  mlKem768: boolean;
  slhDsaSha2_128s: boolean;
  hybridSignaturesReady: boolean;
  hybridKemReady: boolean;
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
  kemCiphertextB64u: string;
  ephemeralX25519SpkiB64u: string;
  ivB64u: string;
  tagB64u: string;
  ciphertextB64u: string;
}

let cachedCapabilities: PqcRuntimeCapabilities | null = null;
let overrideCapabilitiesForTest: PqcRuntimeCapabilities | null = null;

export function __setRuntimeCapabilitiesForTest(caps: PqcRuntimeCapabilities | null): void {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Cannot override PQC runtime capabilities in production.');
  }
  overrideCapabilitiesForTest = caps;
}

function probeAlgorithmKeyGen(alg: string): boolean {
  try {
    const kp = crypto.generateKeyPairSync(alg as any);
    if (alg.startsWith('ml-kem')) {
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

export function detectPqcRuntimeCapabilities(forceRefresh = false): PqcRuntimeCapabilities {
  if (overrideCapabilitiesForTest) {
    return overrideCapabilitiesForTest;
  }
  if (cachedCapabilities && !forceRefresh) {
    return cachedCapabilities;
  }

  const ed25519 = probeAlgorithmKeyGen('ed25519');
  const mlDsa65 = probeAlgorithmKeyGen('ml-dsa-65');
  const mlKem768 = probeAlgorithmKeyGen('ml-kem-768');
  const slhDsaSha2_128s = probeAlgorithmKeyGen('slh-dsa-sha2-128s');

  const reasons: string[] = [];
  if (!ed25519) reasons.push('ed25519 unavailable');
  if (!mlDsa65) reasons.push('ml-dsa-65 (FIPS 204) unavailable in runtime OpenSSL');
  if (!mlKem768) reasons.push('ml-kem-768 (FIPS 203) unavailable in runtime OpenSSL');

  cachedCapabilities = {
    nodeVersion: process.versions.node,
    opensslVersion: process.versions.openssl || 'unknown',
    ed25519,
    mlDsa65,
    mlKem768,
    slhDsaSha2_128s,
    hybridSignaturesReady: ed25519 && mlDsa65,
    hybridKemReady: mlKem768 && ed25519,
    probedAt: new Date().toISOString(),
    ...(reasons.length ? { unavailableReason: reasons.join('; ') } : {}),
  };

  return cachedCapabilities;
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
  if (privKey.asymmetricKeyType !== checkedAlg) {
    throw new Error(`KEY_ALGORITHM_MISMATCH: expected private key "${checkedAlg}", got "${privKey.asymmetricKeyType}"`);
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
    if (pubKey.asymmetricKeyType !== checkedAlg) {
      return false;
    }
    const payload = typeof message === 'string' ? Buffer.from(message, 'utf8') : message;
    return crypto.verify(null, payload, pubKey, signature);
  } catch {
    return false;
  }
}

/**
 * Hybrid Key Establishment (X25519 + NIST FIPS 203 ML-KEM-768 -> HKDF-SHA256 -> AES-256-GCM).
 * Used exclusively for data encryption / key wrapping (NOT authentication).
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
  const ephXSpki = ephX.publicKey.export({ type: 'spki', format: 'der' });
  const kemSpki = kemPub.export({ type: 'spki', format: 'der' });

  const combinedIkm = Buffer.concat([mlkemSecret, x25519Secret]);
  const info = Buffer.concat([
    Buffer.from(`${HYBRID_KEM_SUITE_V1}:`, 'utf8'),
    crypto.createHash('sha256').update(kemSpki).digest(),
    crypto.createHash('sha256').update(ephXSpki).digest(),
  ]);

  const aesKey = Buffer.from(crypto.hkdfSync('sha256', combinedIkm, Buffer.alloc(0), info, 32));
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', aesKey, iv, { authTagLength: 16 });
  const aad = Buffer.from(`${HYBRID_KEM_SUITE_V1}:${params.aadContext || ''}`, 'utf8');
  cipher.setAAD(aad);

  const plainBuf = typeof params.plaintext === 'string' ? Buffer.from(params.plaintext, 'utf8') : params.plaintext;
  const ct = Buffer.concat([cipher.update(plainBuf), cipher.final()]);
  const tag = cipher.getAuthTag();

  return {
    version: 'v1',
    suite: HYBRID_KEM_SUITE_V1,
    recipientKeyFingerprint: recipientFingerprint,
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

  const kemCt = Buffer.from(envelope.kemCiphertextB64u, 'base64url');
  if (kemCt.length !== EXACT_ML_KEM_768_CIPHERTEXT_BYTES) {
    throw new Error('INVALID_KEM_CIPHERTEXT_LENGTH');
  }

  const ephXSpki = Buffer.from(envelope.ephemeralX25519SpkiB64u, 'base64url');
  const ephXPub = crypto.createPublicKey({ key: ephXSpki, format: 'der', type: 'spki' });
  if (ephXPub.asymmetricKeyType !== 'x25519') {
    throw new Error('INVALID_EPHEMERAL_KEY_TYPE');
  }

  const mlkemSecret = (crypto as any).decapsulate(kemPriv, kemCt) as Buffer;
  const x25519Secret = crypto.diffieHellman({ privateKey: xPriv, publicKey: ephXPub });

  const recipientKemPubSpki = crypto.createPublicKey(kemPriv).export({ type: 'spki', format: 'der' });
  const combinedIkm = Buffer.concat([mlkemSecret, x25519Secret]);
  const info = Buffer.concat([
    Buffer.from(`${HYBRID_KEM_SUITE_V1}:`, 'utf8'),
    crypto.createHash('sha256').update(recipientKemPubSpki).digest(),
    crypto.createHash('sha256').update(ephXSpki).digest(),
  ]);

  const aesKey = Buffer.from(crypto.hkdfSync('sha256', combinedIkm, Buffer.alloc(0), info, 32));
  const iv = Buffer.from(envelope.ivB64u, 'base64url');
  const tag = Buffer.from(envelope.tagB64u, 'base64url');
  const ct = Buffer.from(envelope.ciphertextB64u, 'base64url');

  const decipher = crypto.createDecipheriv('aes-256-gcm', aesKey, iv, { authTagLength: 16 });
  decipher.setAuthTag(tag);
  decipher.setAAD(Buffer.from(`${HYBRID_KEM_SUITE_V1}:${params.aadContext || ''}`, 'utf8'));

  return Buffer.concat([decipher.update(ct), decipher.final()]);
}
