import { decryptScopedSelection, encryptScopedSelection } from './selectionCookie';

export const MESSENGER_PAGE_SELECTION_COOKIE = 'sf_messenger_page_choices';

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
  return encryptScopedSelection({
    userId: params.userId,
    organizationId: params.organizationId,
    items: params.pages,
    maxItems: 8,
  });
}

export function decryptMessengerPageSelection(
  rawCookie: string | undefined,
  expected: { userId: string; organizationId: string }
): PendingMessengerPageChoice[] | null {
  return decryptScopedSelection<PendingMessengerPageChoice>(
    rawCookie,
    expected,
    (p) => Boolean(p?.pageId && p?.pageAccessToken)
  );
}
