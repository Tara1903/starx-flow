import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { apiErrorResponse, internalErrorResponse, zodValidationError } from '@/lib/security/apiError';
import {
  decryptMessengerPageSelection,
  MESSENGER_PAGE_SELECTION_COOKIE,
  sanitizeMessengerPageChoice,
} from '@/lib/meta/messengerPageSelection';
import { saveMessengerPageConnection } from '@/lib/meta/pageEngagement';

const SelectPageSchema = z
  .object({
    pageId: z.string().trim().regex(/^\d{3,32}$/, 'Valid Facebook Page ID is required'),
  })
  .strict();

function clearSelectionCookie(res: NextResponse) {
  res.cookies.set(MESSENGER_PAGE_SELECTION_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/api/integrations/messenger',
    maxAge: 0,
  });
}

/**
 * GET /api/integrations/messenger/select-page
 * Returns sanitized Facebook Pages discovered via OAuth (`/me/accounts`, `pages_show_list`)
 * so the workspace admin can explicitly select which Page to connect without exposing tokens.
 */
export async function GET(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, auth.status === 403 ? 'FORBIDDEN' : 'UNAUTHORIZED', auth.error);
    }

    const rawCookie = req.cookies.get(MESSENGER_PAGE_SELECTION_COOKIE)?.value;
    if (!rawCookie) {
      return NextResponse.json(
        { success: true, hasSelection: false, pages: [] },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const pages = decryptMessengerPageSelection(rawCookie, {
      userId: auth.session.user.id,
      organizationId: auth.session.organizationId,
    });

    if (!pages) {
      const res = NextResponse.json(
        { success: true, hasSelection: false, expired: true, pages: [] },
        { headers: { 'Cache-Control': 'no-store' } }
      );
      clearSelectionCookie(res);
      return res;
    }

    return NextResponse.json(
      {
        success: true,
        hasSelection: true,
        pages: pages.map(sanitizeMessengerPageChoice),
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    return internalErrorResponse(err, 'Failed to read available Messenger Pages');
  }
}

/**
 * POST /api/integrations/messenger/select-page
 * Connects the workspace administrator's explicitly chosen Facebook Page from the pending OAuth selection.
 */
export async function POST(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, auth.status === 403 ? 'FORBIDDEN' : 'UNAUTHORIZED', auth.error);
    }

    const body = await req.json().catch(() => null);
    const parsed = SelectPageSchema.safeParse(body);
    if (!parsed.success) {
      return zodValidationError(parsed.error, 'Invalid Facebook Page selection payload');
    }

    const rawCookie = req.cookies.get(MESSENGER_PAGE_SELECTION_COOKIE)?.value;
    const pages = decryptMessengerPageSelection(rawCookie, {
      userId: auth.session.user.id,
      organizationId: auth.session.organizationId,
    });

    if (!pages) {
      const expiredRes = apiErrorResponse(
        409,
        'PAGE_SELECTION_EXPIRED',
        'Pending Facebook Page selection has expired or belongs to another workspace. Please restart Messenger OAuth.'
      );
      clearSelectionCookie(expiredRes);
      return expiredRes;
    }

    const chosen = pages.find((p) => p.pageId === parsed.data.pageId);
    if (!chosen) {
      return apiErrorResponse(
        404,
        'PAGE_NOT_IN_OAUTH_GRANT',
        'Selected Facebook Page was not part of the authorized OAuth Page list.'
      );
    }

    const saved = await saveMessengerPageConnection({
      organizationId: auth.session.organizationId,
      userId: auth.session.user.id,
      actorUserId: auth.session.user.id,
      pageId: chosen.pageId,
      pageName: chosen.pageName,
      pageAccessToken: chosen.pageAccessToken,
    });

    const res = NextResponse.json(
      {
        success: true,
        provider: 'messenger',
        ...saved,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
    clearSelectionCookie(res);
    return res;
  } catch (err) {
    return internalErrorResponse(err, 'Failed to connect selected Facebook Messenger Page');
  }
}
