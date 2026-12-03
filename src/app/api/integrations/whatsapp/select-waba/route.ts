import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { apiErrorResponse, internalErrorResponse, zodValidationError } from '@/lib/security/apiError';
import {
  decryptWhatsappWabaSelection,
  sanitizeWhatsappWabaChoice,
  saveWhatsappWabaConnection,
  WHATSAPP_WABA_SELECTION_COOKIE,
} from '@/lib/meta/whatsappWabaSelection';

const SelectWabaSchema = z
  .object({
    wabaId: z.string().trim().regex(/^\d{5,32}$/, 'Valid WhatsApp Business Account ID is required'),
    phoneNumberId: z.string().trim().regex(/^\d{5,32}$/, 'Valid WhatsApp Phone Number ID is required'),
  })
  .strict();

function clearSelectionCookie(res: NextResponse) {
  res.cookies.set(WHATSAPP_WABA_SELECTION_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/api/integrations/whatsapp',
    maxAge: 0,
  });
}

/**
 * GET /api/integrations/whatsapp/select-waba
 * Returns sanitized WhatsApp Business Accounts and numbers discovered via Meta OAuth
 * so workspace administrators explicitly choose which WABA/number to connect.
 */
export async function GET(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, auth.status === 403 ? 'FORBIDDEN' : 'UNAUTHORIZED', auth.error);
    }

    const rawCookie = req.cookies.get(WHATSAPP_WABA_SELECTION_COOKIE)?.value;
    if (!rawCookie) {
      return NextResponse.json(
        { success: true, hasSelection: false, wabas: [] },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const wabas = decryptWhatsappWabaSelection(rawCookie, {
      userId: auth.session.user.id,
      organizationId: auth.session.organizationId,
    });

    if (!wabas) {
      const res = NextResponse.json(
        { success: true, hasSelection: false, expired: true, wabas: [] },
        { headers: { 'Cache-Control': 'no-store' } }
      );
      clearSelectionCookie(res);
      return res;
    }

    return NextResponse.json(
      {
        success: true,
        hasSelection: true,
        wabas: wabas.map(sanitizeWhatsappWabaChoice),
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    return internalErrorResponse(err, 'Failed to read available WhatsApp Business Accounts');
  }
}

/**
 * POST /api/integrations/whatsapp/select-waba
 * Connects the workspace administrator's explicitly chosen WhatsApp Business Account and number.
 */
export async function POST(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, auth.status === 403 ? 'FORBIDDEN' : 'UNAUTHORIZED', auth.error);
    }

    const body = await req.json().catch(() => null);
    const parsed = SelectWabaSchema.safeParse(body);
    if (!parsed.success) {
      return zodValidationError(parsed.error, 'Invalid WhatsApp Business selection payload');
    }

    const rawCookie = req.cookies.get(WHATSAPP_WABA_SELECTION_COOKIE)?.value;
    const wabas = decryptWhatsappWabaSelection(rawCookie, {
      userId: auth.session.user.id,
      organizationId: auth.session.organizationId,
    });

    if (!wabas) {
      const expiredRes = apiErrorResponse(
        409,
        'SELECTION_EXPIRED',
        'Meta WhatsApp selection session expired. Please re-authorize via Meta OAuth.'
      );
      clearSelectionCookie(expiredRes);
      return expiredRes;
    }

    const chosen = wabas.find(
      (w) => w.wabaId === parsed.data.wabaId && w.phoneNumberId === parsed.data.phoneNumberId
    );
    if (!chosen) {
      return apiErrorResponse(
        403,
        'WABA_NOT_AUTHORIZED',
        'Selected WhatsApp Business Account was not part of your Meta authorization.'
      );
    }

    const connected = await saveWhatsappWabaConnection({
      organizationId: auth.session.organizationId,
      userId: auth.session.user.id,
      actorUserId: auth.session.user.id,
      choice: chosen,
    });

    const res = NextResponse.json(
      {
        success: true,
        ...connected,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
    clearSelectionCookie(res);
    return res;
  } catch (err) {
    return internalErrorResponse(err, 'Failed to connect selected WhatsApp Business Account');
  }
}
