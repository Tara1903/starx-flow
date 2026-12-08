import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { formatPasskeyError, isPasskeySupported } from '../src/lib/auth/passkey';

const ROOT = process.cwd();

async function runPasskeyTests() {
  console.log('================================================================');
  console.log(' STARX-FLOW: PASSKEY AUTHENTICATION & MANAGEMENT TEST SUITE');
  console.log('================================================================\n');

  let passed = 0;
  let failed = 0;

  function check(condition: boolean, label: string) {
    if (condition) {
      console.log(`  ✓ ${label}`);
      passed++;
    } else {
      console.error(`  ✗ FAIL: ${label}`);
      failed++;
    }
  }

  // 1. Browser capability & error mapping checks
  check(isPasskeySupported() === false, 'isPasskeySupported returns false cleanly in Node/non-WebAuthn environment');

  check(
    /not supported/i.test(formatPasskeyError({ message: 'Browser does not support WebAuthn' }, 'signin')),
    'Maps unsupported browser error to friendly guidance'
  );
  check(
    /cancelled/i.test(formatPasskeyError({ name: 'NotAllowedError', message: 'The operation either timed out or was not allowed' }, 'signin')),
    'Maps NotAllowedError on sign-in to graceful cancellation message'
  );
  check(
    /No passkey was saved/i.test(formatPasskeyError({ code: 'ERROR_CEREMONY_ABORTED' }, 'register')),
    'Maps ERROR_CEREMONY_ABORTED on registration without implying saved credential'
  );
  check(
    /already has a passkey/i.test(formatPasskeyError({ code: 'ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED' }, 'register')),
    'Maps duplicate authenticator error cleanly'
  );
  check(
    /No matching StarX Flow account/i.test(formatPasskeyError({ code: 'user_not_found' }, 'signin')),
    'Maps missing passkey / account error cleanly'
  );
  check(
    /timed out/i.test(formatPasskeyError({ code: 'webauthn_challenge_expired' }, 'signin')),
    'Maps expired WebAuthn challenge error cleanly'
  );

  // 2. Auth Store wiring checks
  const authStoreSrc = fs.readFileSync(path.join(ROOT, 'src/store/authStore.ts'), 'utf8');
  check(authStoreSrc.includes('supabase.auth.signInWithPasskey()'), 'authStore uses native supabase.auth.signInWithPasskey()');
  check(authStoreSrc.includes('supabase.auth.registerPasskey()'), 'authStore uses native supabase.auth.registerPasskey()');
  check(authStoreSrc.includes('supabase.auth.passkey.list()'), 'authStore uses native supabase.auth.passkey.list()');
  check(authStoreSrc.includes('supabase.auth.passkey.delete('), 'authStore uses native supabase.auth.passkey.delete()');
  check(authStoreSrc.includes('applyAuthenticatedSession(session'), 'signInWithPasskey reuses shared session hydration & cookie sync');

  // 3. Login Modal & /login UI checks (desktop + mobile)
  const signupModalSrc = fs.readFileSync(path.join(ROOT, 'src/components/SignupModal.tsx'), 'utf8');
  check(signupModalSrc.includes('data-testid="login-passkey-btn"'), 'Desktop login view renders Sign in with Passkey button');
  check(signupModalSrc.includes('data-testid="login-passkey-mobile-btn"'), 'Mobile login view renders Sign in with Passkey button');
  check(signupModalSrc.includes('Sign in with Passkey'), 'Button label matches requirement');
  check(signupModalSrc.includes('<Fingerprint'), 'Uses Fingerprint icon');
  check(signupModalSrc.includes('autoComplete="username webauthn"'), 'Enables WebAuthn autofill compatibility on login input');

  // 4. Account Security Passkey management in SettingsSection
  const settingsSrc = fs.readFileSync(path.join(ROOT, 'src/screens/dashboard/SettingsSection.tsx'), 'utf8');
  check(settingsSrc.includes('Account security · Passkeys'), 'SettingsSection exposes Account security Passkeys panel');
  check(settingsSrc.includes('data-testid="register-passkey-btn"'), 'SettingsSection provides Register passkey control');
  check(settingsSrc.includes('handleDeletePasskey'), 'SettingsSection supports removing registered passkeys');

  // 5. Verify existing auth methods remain intact
  check(signupModalSrc.includes('Continue with Google'), 'Google sign-in preserved');
  check(signupModalSrc.includes('signInWithPassword'), 'Email + password login preserved');
  check(signupModalSrc.includes('Email Code') && signupModalSrc.includes('sendOtp('), 'Login with OTP preserved');
  check(signupModalSrc.includes('verifySignupOtp('), '8-character signup OTP verification preserved');
  check(signupModalSrc.includes('requestPasswordReset('), 'Password recovery preserved');

  assert.equal(failed, 0);
  console.log(`\nSUMMARY: ${passed} passed, ${failed} failed.`);
}

runPasskeyTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
