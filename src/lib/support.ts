/**
 * Canonical public customer support address configuration for StarX Flow.
 */

export const DEFAULT_SUPPORT_EMAIL = 'starx-flow@aisilalune.resend.app';

const envSupport = process.env.NEXT_PUBLIC_SUPPORT_EMAIL?.trim();
export const SUPPORT_EMAIL: string =
  envSupport && envSupport.includes('@') ? envSupport : DEFAULT_SUPPORT_EMAIL;

export function getSupportMailto(subject?: string): string {
  if (!subject) return `mailto:${SUPPORT_EMAIL}`;
  return `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}`;
}
