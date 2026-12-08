/**
 * StarX Flow — Local Client-Side Password Quality Check
 *
 * Supplements Supabase Auth server-side complexity rules (`lower_upper_letters_digits_symbols`, min 8)
 * with a lightweight client-side check against a small built-in common-password list and email reuse.
 *
 * IMPORTANT: This local helper is a defense-in-depth UX guard only and is NOT equivalent to
 * server-side leaked-password protection (HaveIBeenPwned corpus verification on Supabase Pro+).
 * Never transmits plaintext passwords to third-party services.
 */

const COMMON_WEAK_PASSWORDS = new Set([
  'password',
  'password1',
  'password123',
  'password123!',
  'p@ssw0rd',
  'p@ssword1',
  'admin123!',
  'welcome123!',
  'qwerty123!',
  'letmein123!',
  'changeme1!',
  'changeme123!',
  'iloveyou1!',
  '12345678',
  '123456789',
  'starxflow1!',
  'starxflow123!',
  'test1234!',
  'demo1234!',
  'pass@123',
  'pass@1234',
]);

export function validateStrongPassword(password: string, email?: string): string | null {
  if (!password || password.length < 8) {
    return 'Password must be at least 8 characters.';
  }
  if (
    !/[a-z]/.test(password) ||
    !/[A-Z]/.test(password) ||
    !/[0-9]/.test(password) ||
    !/[^A-Za-z0-9]/.test(password)
  ) {
    return 'Password must include uppercase, lowercase, a number, and a symbol.';
  }

  const normalized = password.trim().toLowerCase();
  if (COMMON_WEAK_PASSWORDS.has(normalized)) {
    return 'Choose a stronger password that is not a commonly used weak password.';
  }

  const normalizedAlphaNum = normalized.replace(/[^a-z0-9]/g, '');
  if (COMMON_WEAK_PASSWORDS.has(normalizedAlphaNum)) {
    return 'Choose a stronger password that is not a commonly used weak password.';
  }

  const localPart = email?.split('@')[0]?.trim().toLowerCase();
  if (localPart && localPart.length >= 4 && normalized.includes(localPart)) {
    return 'Password must not contain your email address.';
  }

  return null;
}
