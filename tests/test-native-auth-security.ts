import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  NATIVE_CLIENT_REGISTRY,
  validateNativeAuthRequest,
  validateNativeRedirectUri,
  derivePkceChallengeS256,
  signNativeConsentToken,
  verifyNativeConsentToken,
  NativeAuthError,
} from '../src/lib/auth/nativeAuth';

// L1: prototype-property lookup rejected cleanly with NativeAuthError(400), never TypeError(500)
for (const protoId of ['toString', 'constructor', '__proto__', 'hasOwnProperty']) {
  assert.throws(
    () => validateNativeRedirectUri(protoId as keyof typeof NATIVE_CLIENT_REGISTRY, 'https://starx-flow.runs-on.dev/auth/native/callback'),
    (err: unknown) => err instanceof NativeAuthError && err.status === 400 && err.code === 'invalid_client',
    `expected invalid_client for ${protoId}`
  );
  assert.throws(
    () =>
      validateNativeAuthRequest({
        clientId: protoId,
        redirectUri: 'https://starx-flow.runs-on.dev/auth/native/callback',
        responseType: 'code',
        codeChallenge: derivePkceChallengeS256('a'.repeat(43)),
        codeChallengeMethod: 'S256',
        state: 's'.repeat(24),
      }),
    (err: unknown) => err instanceof NativeAuthError && err.status === 400 && err.code === 'invalid_client'
  );
}

// Valid verified App Link redirect works for Android & iOS
assert.equal(
  validateNativeRedirectUri('starx-android', 'https://starx-flow.runs-on.dev/auth/native/callback'),
  'https://starx-flow.runs-on.dev/auth/native/callback'
);
assert.equal(
  validateNativeRedirectUri('starx-ios', 'https://starx-flow.runs-on.dev/auth/native/callback'),
  'https://starx-flow.runs-on.dev/auth/native/callback'
);

// Consent token HMAC round-trip + tamper rejection
const tok = signNativeConsentToken({
  userId: '11111111-1111-4111-8111-111111111111',
  clientId: 'starx-android',
  redirectUri: 'https://starx-flow.runs-on.dev/auth/native/callback',
  stateHash: 'a'.repeat(64),
  codeChallenge: derivePkceChallengeS256('v'.repeat(43)),
  exp: Date.now() + 60_000,
});
const verified = verifyNativeConsentToken(tok);
assert.equal(verified.clientId, 'starx-android');
assert.throws(() => verifyNativeConsentToken(tok.slice(0, -1) + (tok.endsWith('A') ? 'B' : 'A')));

// Static security invariants across H1, M1-M7, L2, L4, L9
const supaSrc = fs.readFileSync('src/lib/supabase.ts', 'utf8');
assert.match(supaSrc, /flowType:\s*'pkce'/);

const modalSrc = fs.readFileSync('src/components/SignupModal.tsx', 'utf8');
assert.ok(modalSrc.includes('!normalized.startsWith("//")') && modalSrc.includes('!normalized.startsWith("/\\\\")'));

const nativeAuthClientSrc = fs.readFileSync('src/components/auth/NativeAuthClient.tsx', 'utf8');
assert.ok(nativeAuthClientSrc.includes("hashParams.has('access_token')"));

const refreshSrc = fs.readFileSync('src/app/api/auth/native/refresh/route.ts', 'utf8');
assert.ok(refreshSrc.includes("rpc('check_native_session_device_status'"));
assert.ok(refreshSrc.includes('revokeSupabaseSessionLocal(tokens.access_token)'));
assert.ok(refreshSrc.includes('x-device-id'));

const tokenSrc = fs.readFileSync('src/app/api/auth/native/token/route.ts', 'utf8');
assert.ok(tokenSrc.includes('assertNativeDeviceNotRevoked'));
assert.ok(tokenSrc.includes('revokeSupabaseSessionLocal(tokens.accessToken)'));

const authzSrc = fs.readFileSync('src/app/api/auth/native/authorize/route.ts', 'utf8');
assert.ok(authzSrc.includes("status === 'suspended'") && authzSrc.includes('WORKSPACE_SUSPENDED'));

const nativeAuthSrc = fs.readFileSync('src/lib/auth/nativeAuth.ts', 'utf8');
assert.ok(nativeAuthSrc.includes('Object.hasOwn(NATIVE_CLIENT_REGISTRY'));
assert.ok(nativeAuthSrc.includes('WORKSPACE_SUSPENDED'));
assert.ok(nativeAuthSrc.includes('ACCOUNT_SUSPENDED'));
assert.ok(nativeAuthSrc.includes('DEVICE_ORG_CONFLICT'));

const sessionSrc = fs.readFileSync('src/app/api/auth/native/session/route.ts', 'utf8');
assert.ok(sessionSrc.includes('checkNativeRateLimit'));

const proxySrc = fs.readFileSync('src/proxy.ts', 'utf8');
assert.ok(proxySrc.includes("'Referrer-Policy', 'no-referrer'"));

const callbackSrc = fs.readFileSync('src/app/auth/native/callback/page.tsx', 'utf8');
assert.ok(
  callbackSrc.includes('starxflow://auth/callback') &&
    callbackSrc.includes('^sxna_[A-Za-z0-9_-]{32,123}$') &&
    !callbackSrc.includes('access_token')
);

console.log('PASS: native auth security hardening assertions verified');
