import { cookies } from 'next/headers';
import { NextResponse, type NextRequest } from 'next/server';
import { SESSION_COOKIE, verifySessionToken } from './auth';

/** Server Component / layout guard: is this request authenticated? */
export async function isAdminRequest(): Promise<boolean> {
  const cookieStore = await cookies();
  return verifySessionToken(cookieStore.get(SESSION_COOKIE)?.value);
}

/**
 * Route-handler guard. Returns a ready-to-send error Response when the request
 * must be rejected, or null when it is a valid, same-origin admin request.
 */
export async function guardAdminApi(req: NextRequest): Promise<NextResponse | null> {
  const token = req.cookies.get(SESSION_COOKIE)?.value;
  if (!(await verifySessionToken(token))) {
    return NextResponse.json({ error: 'Unauthorized. Sign in at /admin/login.' }, { status: 401 });
  }

  const method = req.method.toUpperCase();
  if (method !== 'GET' && method !== 'HEAD') {
    const origin = req.headers.get('origin');
    const host = req.headers.get('host');

    // State-changing admin calls are browser-only. A missing Origin cannot be
    // verified as same-origin, so reject it instead of allowing it through.
    if (!origin || !host) {
      return NextResponse.json({ error: 'Missing Origin header.' }, { status: 403 });
    }

    try {
      if (new URL(origin).host !== host) {
        return NextResponse.json({ error: 'Cross-origin request rejected.' }, { status: 403 });
      }
    } catch {
      return NextResponse.json({ error: 'Invalid Origin header.' }, { status: 403 });
    }
  }

  return null;
}
