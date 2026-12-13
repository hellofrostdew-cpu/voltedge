import { NextRequest, NextResponse } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AnalyticsQueryError,
  emptyAnalyticsSnapshot,
  type AnalyticsSnapshot,
} from '@/lib/analytics/engine-query';

const mocks = vi.hoisted(() => ({
  guardAdminApi: vi.fn(async (): Promise<NextResponse | null> => null),
  getAnalyticsSnapshot: vi.fn(),
}));

vi.mock('@/lib/auth-guard', () => ({ guardAdminApi: mocks.guardAdminApi }));

vi.mock('@/lib/analytics/engine-query', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/analytics/engine-query')>();
  return { ...actual, getAnalyticsSnapshot: mocks.getAnalyticsSnapshot };
});

function request(url = 'http://localhost/api/admin/analytics'): NextRequest {
  return new NextRequest(url);
}

async function get(req: NextRequest): Promise<Response> {
  const { GET } = await import('./route');
  return GET(req);
}

const snapshot: AnalyticsSnapshot = {
  ...emptyAnalyticsSnapshot('24h', true),
  totals: {
    events: 12,
    uniqueEventIds: 12,
    affiliateClicks: 2,
    productViews: 8,
    guideViews: 1,
    ctaClicks: 1,
    searchQueries: 0,
    noResultSearches: 0,
  },
};

beforeEach(() => {
  mocks.guardAdminApi.mockResolvedValue(null);
  mocks.getAnalyticsSnapshot.mockResolvedValue(snapshot);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('GET /api/admin/analytics', () => {
  it('rejects unauthenticated requests', async () => {
    mocks.guardAdminApi.mockResolvedValueOnce(
      NextResponse.json({ error: 'Unauthorized.' }, { status: 401 })
    );

    const response = await get(request());

    expect(response.status).toBe(401);
    expect(mocks.getAnalyticsSnapshot).not.toHaveBeenCalled();
  });

  it('rejects an unknown range', async () => {
    const response = await get(request('http://localhost/api/admin/analytics?range=90d'));

    expect(response.status).toBe(400);
    expect(mocks.getAnalyticsSnapshot).not.toHaveBeenCalled();
  });

  it('defaults to 24h and returns a no-store snapshot', async () => {
    const response = await get(request());

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    expect(mocks.getAnalyticsSnapshot).toHaveBeenCalledWith('24h', { refresh: false });
    await expect(response.json()).resolves.toMatchObject({ configured: true, range: '24h' });
  });

  it('passes the range and refresh flag through', async () => {
    const response = await get(
      request('http://localhost/api/admin/analytics?range=7d&refresh=1')
    );

    expect(response.status).toBe(200);
    expect(mocks.getAnalyticsSnapshot).toHaveBeenCalledWith('7d', { refresh: true });
  });

  it('maps a timeout to 504 without leaking provider details', async () => {
    mocks.getAnalyticsSnapshot.mockRejectedValueOnce(
      new AnalyticsQueryError('timeout', 'Cloudflare analytics request timed out.')
    );

    const response = await get(request());
    const body = await response.json();

    expect(response.status).toBe(504);
    expect(body.code).toBe('timeout');
    expect(JSON.stringify(body)).not.toMatch(/token|bearer|account/i);
  });

  it('maps unexpected failures to a safe 502', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    mocks.getAnalyticsSnapshot.mockRejectedValueOnce(new Error('raw provider detail'));

    const response = await get(request());
    const body = await response.json();

    expect(response.status).toBe(502);
    expect(body.error).toBe('Analytics is unavailable right now.');
    expect(JSON.stringify(body)).not.toContain('raw provider detail');
    expect(consoleError).toHaveBeenCalled();
  });
});
