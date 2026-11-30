import { NextRequest, NextResponse } from 'next/server';
import { browserCookieOptions, INVITATION_COOKIE } from '@/lib/auth/workspaceCookie';

export function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get('token') ?? '';
  const valid = /^[a-f0-9]{48}$/i.test(token);
  const response = new NextResponse(null, {
    status: 303,
    headers: { Location: valid ? '/signup?invited=1' : '/signup?invited=invalid' },
  });
  response.headers.set('Cache-Control', 'private, no-store');
  response.headers.set('Referrer-Policy', 'no-referrer');
  response.cookies.set(INVITATION_COOKIE, valid ? token : '', browserCookieOptions(req, valid ? 86400 * 7 : 0));
  return response;
}
