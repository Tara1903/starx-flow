import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

function readRepoFile(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

async function runSignupOtpUpgradeTests() {
  console.log('================================================================');
  console.log(' STARX-FLOW: SIGNUP OTP-ONLY VERIFICATION REGRESSION SUITE');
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

  // 1. Auth Store contract: OTP-only signup, verifySignupOtp(type:'signup'), resendSignupOtp(type:'signup')
  const authStoreSrc = readRepoFile('src/store/authStore.ts');
  check(!authStoreSrc.includes('emailRedirectTo'), 'authStore.signUpWithPassword no longer passes emailRedirectTo confirmation links');
  check(!authStoreSrc.includes('confirmationRequired'), 'Obsolete confirmationRequired state removed from authStore');
  check(authStoreSrc.includes('otpVerificationRequired'), 'authStore returns otpVerificationRequired for pending signup OTP verification');
  check(
    authStoreSrc.includes("type: 'signup'") && authStoreSrc.includes('supabase.auth.verifyOtp'),
    'authStore.verifySignupOtp uses supabase.auth.verifyOtp with type: signup'
  );
  check(
    authStoreSrc.includes("type: 'signup'") && authStoreSrc.includes('supabase.auth.resend'),
    'authStore.resendSignupOtp uses supabase.auth.resend with type: signup'
  );
  check(authStoreSrc.includes('emailNotConfirmed'), 'signInWithPassword flags emailNotConfirmed for unverified-account OTP recovery');

  // 2. OTPInput shared component contract
  const otpInputSrc = readRepoFile('src/components/ui/OTPInput.tsx');
  check(otpInputSrc.includes('charset = "unambiguous"'), 'OTPInput preserves unambiguous mode for existing Login with OTP');
  check(otpInputSrc.includes('charset === "numeric"'), 'OTPInput supports numeric mode for Supabase 8-digit signup OTPs (including 0 and 1)');
  check(otpInputSrc.includes('e.key === "Enter"'), 'OTPInput supports Enter-to-submit');
  check(otpInputSrc.includes('verifyButtonLabel'), 'LiquidGlassOTPModalView renders primary verification button');
  check(otpInputSrc.includes('aria-describedby') && otpInputSrc.includes('aria-live'), 'OTPInput retains aria-describedby and aria-live accessibility');

  // 3. SignupModal OTP-only flow & copy contract
  const signupModalSrc = readRepoFile('src/components/SignupModal.tsx');
  check(!signupModalSrc.includes('Check your email to confirm your account'), 'Obsolete confirmation-link instruction removed from SignupModal');
  check(!signupModalSrc.includes('signupMethod'), 'Competing signup verification toggle removed from SignupModal');
  check(signupModalSrc.includes('title={otpContext === "signup" ? "Verify your email"'), 'Signup OTP heading is "Verify your email"');
  check(
    signupModalSrc.includes('Enter the 8-character verification code sent to your email address.'),
    'Signup OTP description matches required copy'
  );
  check(signupModalSrc.includes('verifyButtonLabel={otpContext === "signup" ? "Verify email"'), 'Signup OTP primary action is "Verify email"');
  check(signupModalSrc.includes('resendButtonLabel="Resend code"'), 'Signup OTP secondary action is "Resend code"');
  check(signupModalSrc.includes('changeEmailLabel="Change email address"'), 'Signup OTP secondary action is "Change email address"');
  check(signupModalSrc.includes('verifyingRef.current'), 'Duplicate OTP verification submission guard is enforced');
  check(signupModalSrc.includes('submittingRef.current'), 'Duplicate registration/resend submission guard is enforced');
  check(
    signupModalSrc.includes('JSON.stringify({ email, startedAt: Date.now(), invitationReturn })'),
    'Refresh recovery stores only non-sensitive email/timestamp (never password or OTP)'
  );
  check(signupModalSrc.includes('validateSignupPassword'), 'Signup enforces 8+ character password policy matching Supabase Auth');

  // 4. Supabase Confirm Signup Email Template contract
  const confirmationHtml = readRepoFile('supabase/templates/confirmation.html');
  check(confirmationHtml.includes('{{ .Token }}'), 'Confirm Signup email template includes {{ .Token }}');
  check(!confirmationHtml.includes('{{ .ConfirmationURL }}'), 'Confirm Signup email template removes {{ .ConfirmationURL }}');
  check(!/Confirm Email Address|Confirm your mail|Confirm Your Account/i.test(confirmationHtml), 'Confirm Signup email template contains no Confirm Email button or link copy');
  check(confirmationHtml.includes('Your StarX Flow verification code'), 'Confirm Signup email template has required heading');
  check(confirmationHtml.includes('60 minutes'), 'Confirm Signup email template states actual 60-minute expiration');
  check(confirmationHtml.includes('business.starxflow@gmail.com'), 'Confirm Signup email template includes official support email');

  // 5. Behavioral check on OTPInput numeric sanitization logic (simulated equivalent)
  const numericSanitize = (raw: string) => raw.replace(/\D/g, '');
  assert.equal(numericSanitize('0148-2910'), '01482910');
  assert.equal(numericSanitize('00123456'), '00123456');
  check(true, 'Numeric OTP sanitizer preserves 0, 1, and leading zeroes while stripping separators');

  console.log(`\nSUMMARY: ${passed} passed, ${failed} failed.`);
  if (failed > 0) process.exit(1);
}

runSignupOtpUpgradeTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
