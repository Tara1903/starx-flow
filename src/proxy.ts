import { NextResponse, type NextRequest } from 'next/server';

const CORRELATION_RE = /^[0-9a-f-]{8,64}$/i;

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const existingCorr = request.headers.get('x-correlation-id');
  const correlationId =
    existingCorr && CORRELATION_RE.test(existingCorr) ? existingCorr : crypto.randomUUID();

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-correlation-id', correlationId);

  const response = NextResponse.next({
    request: { headers: requestHeaders },
  });

  response.headers.set('x-correlation-id', correlationId);
  response.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');

  if (
    pathname.startsWith('/command') ||
    pathname.startsWith('/api/command') ||
    pathname.startsWith('/api/autopilot') ||
    pathname.startsWith('/api/mcp') ||
    pathname.startsWith('/api/developer') ||
    pathname.startsWith('/api/connect') ||
    pathname.startsWith('/oauth') ||
    pathname.startsWith('/pair') ||
    pathname.startsWith('/auth/native') ||
    pathname.startsWith('/api/auth/native')
  ) {
    response.headers.set('Cache-Control', 'no-store');
    if (
      pathname.startsWith('/command') ||
      pathname.startsWith('/api/command') ||
      pathname.startsWith('/oauth') ||
      pathname.startsWith('/pair') ||
      pathname.startsWith('/auth/native') ||
      pathname.startsWith('/api/auth/native')
    ) {
      response.headers.set('X-Frame-Options', 'DENY');
    }
    if (
      pathname.startsWith('/pair') ||
      pathname.startsWith('/auth/native') ||
      pathname.startsWith('/api/auth/native')
    ) {
      response.headers.set('Referrer-Policy', 'no-referrer');
    }
  }

  return response;
}

export const config = {
  matcher: [
    '/dashboard/:path*',
    '/command/:path*',
    '/admin/:path*',
    '/api/command/:path*',
    '/api/autopilot/:path*',
    '/api/mcp/:path*',
    '/api/developer/:path*',
    '/api/connect/:path*',
    '/oauth/:path*',
    '/pair',
    '/pair/:path*',
    '/auth/native',
    '/auth/native/:path*',
    '/api/auth/native/:path*',
    '/.well-known/:path*',
  ],
};
