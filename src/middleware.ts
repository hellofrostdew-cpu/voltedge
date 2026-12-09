import { NextResponse, type NextRequest } from 'next/server';
import { SESSION_COOKIE, verifySessionToken } from '@/lib/auth';

/**
 * Security headers for every document/function response.
 *
 * Cloudflare's `public/_headers` covers static assets; middleware covers the
 * edge-rendered pages, API routes, sitemap and robots, where `_headers` does not
 * apply. The full CSP is report-only until it has been validated on every page;
 * the enforced subset only locks framing/base/form targets.
 */
const SECURITY_HEADERS: Record<string, string> = {
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  'Strict-Transport-Security': 'max-age=63072000; includeSubDomains; preload',
  'Content-Security-Policy': "frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
  'Content-Security-Policy-Report-Only':
    "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval' https://static.cloudflareinsights.com; " +
    "style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; " +
    "font-src 'self' data:; connect-src 'self' https:; media-src 'self' https:; " +
    "object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
};

function applySecurityHeaders(response: NextResponse): NextResponse {
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
    response.headers.set(key, value);
  }
  return response;
}

function isProtectedAdminPath(pathname: string): boolean {
  return (
    pathname === '/admin' ||
    (pathname.startsWith('/admin/') && pathname !== '/admin/login')
  );
}

export async function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;

  if (isProtectedAdminPath(pathname)) {
    const authenticated = await verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value);
    if (!authenticated) {
      const loginUrl = req.nextUrl.clone();
      loginUrl.pathname = '/admin/login';
      loginUrl.search = `?next=${encodeURIComponent(pathname + search)}`;
      return applySecurityHeaders(NextResponse.redirect(loginUrl));
    }
  }

  return applySecurityHeaders(NextResponse.next());
}

export const config = {
  // Exclude immutable build assets and large media; everything else (pages,
  // APIs, sitemap, robots) gets the headers. Media is covered by `_headers`.
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico|mp4|webm)$).*)',
  ],
};
