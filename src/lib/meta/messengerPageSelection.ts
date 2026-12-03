import { CredentialEncryption } from '@/lib/security/encryption';

export const MESSENGER_PAGE_SELECTION_COOKIE = 'sf_messenger_page_choices';
const SELECTION_TTL_MS = 10 * 60 * 1000;

export interface PendingMessengerPageChoice {
  pageId: string;
  pageName: string;
  category?: string | null;
  hasInstagram: boolean;
  tasks: string[];
  pageAccessToken: string;
}

export interface SanitizedMessengerPageChoice {
  pageId: string;
  pageName: string;
  category?: string | null;
  hasInstagram: boolean;
  tasks: string[];
}

interface MessengerPageCookieBundle {
  userId: string;
  organizationId: string;
  exp: number;
  pages: PendingMessengerPageChoice[];
}

export function sanitizeMessengerPageChoice(page: PendingMessengerPageChoice): SanitizedMessengerPageChoice {
  return {
    pageId: page.pageId,
    pageName: page.pageName,
    category: page.category ?? null,
    hasInstagram: Boolean(page.hasInstagram),
    tasks: Array.isArray(page.tasks) ? page.tasks : [],
  };
}

export function encryptMessengerPageSelection(params: {
  userId: string;
  organizationId: string;
  pages: PendingMessengerPageChoice[];
}): string {
  const bundle: MessengerPageCookieBundle = {
    userId: params.userId,
    organizationId: params.organizationId,
    exp: Date.now() + SELECTION_TTL_MS,
    pages: params.pages.slice(0, 8),
  };
  return CredentialEncryption.encrypt(bundle);
}

export function decryptMessengerPageSelection(
  rawCookie: string | undefined,
  expected: { userId: string; organizationId: string }
): PendingMessengerPageChoice[] | null {
  if (!rawCookie) return null;
  try {
    const parsed = CredentialEncryption.decrypt<MessengerPageCookieBundle>(rawCookie);
    if (
      !parsed ||
      parsed.userId !== expected.userId ||
      parsed.organizationId !== expected.organizationId ||
      typeof parsed.exp !== 'number' ||
      Date.now() > parsed.exp ||
      !Array.isArray(parsed.pages)
    ) {
      return null;
    }
    return parsed.pages.filter((p) => Boolean(p?.pageId && p?.pageAccessToken));
  } catch {
    return null;
  }
}
