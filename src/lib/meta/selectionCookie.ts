import { CredentialEncryption } from '@/lib/security/encryption';

export const SCOPED_SELECTION_TTL_MS = 10 * 60 * 1000;

interface ScopedSelectionBundle<T> {
  userId: string;
  organizationId: string;
  exp: number;
  items: T[];
}

export function encryptScopedSelection<T>(params: {
  userId: string;
  organizationId: string;
  items: T[];
  maxItems?: number;
}): string {
  const bundle: ScopedSelectionBundle<T> = {
    userId: params.userId,
    organizationId: params.organizationId,
    exp: Date.now() + SCOPED_SELECTION_TTL_MS,
    items: params.items.slice(0, params.maxItems ?? 8),
  };
  return CredentialEncryption.encrypt(bundle);
}

export function decryptScopedSelection<T>(
  rawCookie: string | undefined,
  expected: { userId: string; organizationId: string },
  isValidItem: (item: T) => boolean
): T[] | null {
  if (!rawCookie) return null;
  try {
    const parsed = CredentialEncryption.decrypt<ScopedSelectionBundle<T>>(rawCookie);
    if (
      !parsed ||
      parsed.userId !== expected.userId ||
      parsed.organizationId !== expected.organizationId ||
      typeof parsed.exp !== 'number' ||
      Date.now() > parsed.exp ||
      !Array.isArray(parsed.items)
    ) {
      return null;
    }
    return parsed.items.filter(isValidItem);
  } catch {
    return null;
  }
}
