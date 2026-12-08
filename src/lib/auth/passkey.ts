/**
 * Shared browser WebAuthn & Supabase Passkey helpers.
 */

export interface RegisteredPasskey {
  id: string;
  friendlyName: string;
  createdAt: string;
  lastUsedAt?: string | null;
}

export function isPasskeySupported(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return false;
  }
  return Boolean(
    window.isSecureContext &&
      typeof window.PublicKeyCredential !== 'undefined' &&
      navigator.credentials &&
      typeof navigator.credentials.get === 'function' &&
      typeof navigator.credentials.create === 'function'
  );
}

export function formatPasskeyError(
  error: unknown,
  context: 'signin' | 'register' | 'manage' = 'signin'
): string {
  const errObj = error as { message?: string; code?: string; name?: string } | null;
  const code = String(errObj?.code || '');
  const name = String(errObj?.name || '');
  const msg = String(errObj?.message || '');
  const combined = `${code} ${name} ${msg}`.toLowerCase();

  if (
    combined.includes('does not support webauthn') ||
    combined.includes('notsupportederror') ||
    combined.includes('no available authenticator supported')
  ) {
    return 'Passkeys are not supported in this browser or device. Use password, email code, or Google sign-in.';
  }

  if (
    code === 'ERROR_CEREMONY_ABORTED' ||
    name === 'AbortError' ||
    name === 'NotAllowedError' ||
    combined.includes('notallowederror') ||
    combined.includes('timed out or was not allowed') ||
    combined.includes('ceremony was sent an abort') ||
    combined.includes('abort') ||
    combined.includes('cancel')
  ) {
    return context === 'register'
      ? 'Passkey setup was cancelled or timed out. No passkey was saved.'
      : 'Passkey sign-in was cancelled or no matching passkey was selected. Try again or use another sign-in method.';
  }

  if (code === 'webauthn_challenge_expired' || combined.includes('challenge_expired')) {
    return 'Your passkey verification timed out. Please try again.';
  }

  if (code === 'ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED' || name === 'InvalidStateError') {
    return 'This device or security key already has a passkey registered for your account.';
  }

  if (
    code === 'ERROR_INVALID_DOMAIN' ||
    code === 'ERROR_INVALID_RP_ID' ||
    name === 'SecurityError'
  ) {
    return 'Passkeys cannot be used on this domain. Open StarX Flow on its configured HTTPS origin or localhost.';
  }

  if (
    combined.includes('user_not_found') ||
    combined.includes('credential not found') ||
    combined.includes('no passkey') ||
    combined.includes('invalid_credentials')
  ) {
    return 'No matching StarX Flow account was found for that passkey. Sign in with another method and register a passkey in Settings.';
  }

  if (combined.includes('disabled') || combined.includes('not enabled')) {
    return 'Passkey authentication is currently unavailable for this project.';
  }

  if (combined.includes('session_not_found') || combined.includes('auth session missing')) {
    return 'Sign in again before managing your passkeys.';
  }

  if (msg && !/non-webauthn related error/i.test(msg)) {
    return msg;
  }

  return context === 'register'
    ? 'Could not register this passkey. Ensure device unlock (Windows Hello, Touch ID, Face ID, or PIN) is enabled and try again.'
    : 'Passkey authentication could not be completed. Please try again or use another sign-in method.';
}
