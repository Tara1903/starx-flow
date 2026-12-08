/**
 * StarX Flow — Local Password Policy & Common-Breach Compensating Check
 *
 * Complements Supabase Auth password complexity rules (`lower_upper_letters_digits_symbols`, min 8)
 * when native HaveIBeenPwned leaked-password protection is unavailable on the current Supabase plan.
 * Strictly local deterministic validation: never transmits plaintext passwords to third-party services.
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
    return 'Choose a stronger password that is not commonly used or compromised.';
  }

  const normalizedAlphaNum = normalized.replace(/[^a-z0-9]/g, '');
  if (COMMON_WEAK_PASSWORDS.has(normalizedAlphaNum)) {
    return 'Choose a stronger password that is not commonly used or compromised.';
  }

  const localPart = email?.split('@')[0]?.trim().toLowerCase();
  if (localPart && localPart.length >= 4 && normalized.includes(localPart)) {
    return 'Password must not contain your email address.';
  }

  return null;
}
