import type { NextRequest, NextResponse } from 'next/server';

export const INVITATION_COOKIE = 'starx-pending-invitation';

export function browserCookieOptions(req: NextRequest, maxAge: number) {
  return { httpOnly: true, sameSite: 'lax' as const, secure: req.nextUrl.protocol === 'https:', path: '/', maxAge };
}

export function selectWorkspace(response: NextResponse, req: NextRequest, userId: string, organizationId: string) {
  response.cookies.set('starx-workspace', userId + '.' + organizationId, browserCookieOptions(req, 86400 * 30));
}
