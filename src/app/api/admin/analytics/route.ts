import { NextResponse, type NextRequest } from 'next/server';
import { guardAdminApi } from '@/lib/auth-guard';
import {
  AnalyticsQueryError,
  DEFAULT_ANALYTICS_RANGE,
  getAnalyticsSnapshot,
  isAnalyticsRange,
} from '@/lib/analytics/engine-query';

export const runtime = 'edge';
export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'private, no-store' } as const;

export async function GET(req: NextRequest) {
  const denied = await guardAdminApi(req);
  if (denied) return denied;

  const rawRange = req.nextUrl.searchParams.get('range');
  if (rawRange !== null && !isAnalyticsRange(rawRange)) {
    return NextResponse.json(
      { error: 'Invalid range. Use 24h, 7d or 30d.' },
      { status: 400, headers: NO_STORE }
    );
  }

  const range = rawRange ?? DEFAULT_ANALYTICS_RANGE;
  const refresh = req.nextUrl.searchParams.get('refresh') === '1';

  try {
    const snapshot = await getAnalyticsSnapshot(range, { refresh });
    return NextResponse.json(snapshot, { headers: NO_STORE });
  } catch (error) {
    if (error instanceof AnalyticsQueryError) {
      const status = error.code === 'timeout' ? 504 : 502;
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status, headers: NO_STORE }
      );
    }

    console.error('[admin-analytics]', error);
    return NextResponse.json(
      { error: 'Analytics is unavailable right now.', code: 'provider_error' },
      { status: 502, headers: NO_STORE }
    );
  }
}
