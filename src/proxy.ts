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

  if (pathname.startsWith('/command') || pathname.startsWith('/api/command') || pathname.startsWith('/api/autopilot')) {
    response.headers.set('Cache-Control', 'no-store');
    if (pathname.startsWith('/command') || pathname.startsWith('/api/command')) {
      response.headers.set('X-Frame-Options', 'DENY');
    }
  }

  return response;
}

export const config = {
  matcher: ['/command/:path*', '/admin/:path*', '/api/command/:path*', '/api/autopilot/:path*'],
};
