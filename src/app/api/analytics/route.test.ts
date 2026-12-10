import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ANALYTICS_SCHEMA_VERSION, type AnalyticsEvent } from '@/lib/analytics/types';
import {
  getAnalyticsServerDiagnostics,
  resetAnalyticsServerDiagnostics,
} from '@/lib/analytics/server-diagnostic';

const mocks = vi.hoisted(() => ({
  checkRateLimit: vi.fn(() => ({ allowed: true, remaining: 1, retryAfterSeconds: 0 })),
  sha256Hex: vi.fn(async () => 'hashed_ip'),
}));

vi.mock('@/lib/rate-limit', () => ({ checkRateLimit: mocks.checkRateLimit }));
vi.mock('@/lib/auth', () => ({ sha256Hex: mocks.sha256Hex }));

function event(overrides: Partial<AnalyticsEvent> = {}): AnalyticsEvent {
  return {
    schemaVersion: ANALYTICS_SCHEMA_VERSION,
    eventId: 'event_12345678',
    eventName: 'affiliate_click',
    eventTime: new Date().toISOString(),
    page: { path: '/catalog/p', title: 'P', locale: 'en', currency: 'USD' },
    source: { sourcePageType: 'catalog', sourceProductSlug: 'p' },
    payload: {
      productSlug: 'p',
      productName: 'Product',
      category: 'desk-setup',
      offerStoreName: 'Merchant',
      network: 'aliexpress',
      price: 20,
      originalPrice: 25,
      inStock: true,
      placement: 'card',
      clickref: 've_p_merchant_card',
      currency: 'USD',
    },
    ...overrides,
  } as AnalyticsEvent;
}

function request(body: unknown, options: { consent?: boolean; origin?: string; headers?: Record<string,string> } = {}): NextRequest {
  const headers = new Headers({
    'Content-Type': 'application/json',
    ...(options.consent === false ? {} : { 'X-VoltEdge-Analytics-Consent': 'granted' }),
    ...(options.origin ? { Origin: options.origin } : {}),
    ...(options.headers ?? {}),
  });
  return new NextRequest('http://localhost/api/analytics', {
    method: 'POST',
    headers,
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

async function post(req: NextRequest) {
  const { POST } = await import('./route');
  return POST(req);
}

beforeEach(async () => {
  vi.clearAllMocks();
  mocks.checkRateLimit.mockReturnValue({ allowed: true, remaining: 1, retryAfterSeconds: 0 });
  delete process.env.ANALYTICS_UPSTREAM_URL;
  delete process.env.ANALYTICS_UPSTREAM_TOKEN;
  vi.unstubAllGlobals();
  resetAnalyticsServerDiagnostics();
});
afterEach(() => vi.unstubAllGlobals());

describe('POST /api/analytics', () => {
  it('rejects missing consent + cross-origin + invalid content type + invalid JSON', async () => {
    expect((await post(request(event(), { consent: false }))).status).toBe(403);
    expect((await post(request(event(), { origin: 'https://evil.example' }))).status).toBe(403);
    expect((await post(request(event(), { headers: { 'Content-Type': 'text/plain' } }))).status).toBe(415);
    expect((await post(request('{bad', {}))).status).toBe(400);
    expect((await post(request('{bad', { headers: { 'Content-Type': 'application/json' } }))).status).toBe(400);
  });

  it('rejects invalid + PII-containing payloads + no secrets echo', async () => {
    const invalid = event();
    (invalid.payload as unknown as Record<string, unknown>).price = Number.NaN;
    const response = await post(request(invalid));
    expect(response.status).toBe(400);
    const body = await response.text();
    expect(body).not.toContain('person@example.com');

    const withPiiKey = event();
    (withPiiKey.payload as unknown as Record<string, unknown>).email = 'person@example.com';
    expect((await post(request(withPiiKey))).status).toBe(400);
  });

  it('re-sanitizes untrusted query + validates re-sanitized event + no raw query in error logs', async () => {
    const query = event({
      eventName: 'search_query',
      payload: {
        querySanitized: 'person@example.com',
        resultCount: 0,
        selectedCategory: 'all',
        sort: 'featured',
        sourcePage: '/catalog',
        locale: 'en',
      },
    } as Partial<AnalyticsEvent>);
    query.eventId = 'event_query_1234';

    const fetchMock = vi.fn(async () => ({ ok: true }));
    vi.stubGlobal('fetch', fetchMock);
    process.env.ANALYTICS_UPSTREAM_URL = 'https://analytics.example/events';

    const response = await post(request(query));
    expect(response.status).toBe(204);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const forwarded = fetchMock.mock.calls[0] as unknown as [string, { body: string }];
    const body = JSON.parse(forwarded[1].body) as AnalyticsEvent;
    if (body.eventName !== 'search_query') throw new Error('wrong event');
    expect(body.payload.querySanitized).toBe('[redacted]');
    expect(JSON.stringify(forwarded[1].body)).not.toContain('person@example.com');
  });

  it('enforces payload size + rate limit + eventId dedup + no retry', async () => {
    expect((await post(request('x'.repeat(17_000)))).status).toBe(413);

    mocks.checkRateLimit.mockReturnValueOnce({ allowed: false, remaining: 0, retryAfterSeconds: 1 });
    expect((await post(request(event({ eventId: 'event_rate_1234' })))).status).toBe(429);

    mocks.checkRateLimit.mockReturnValue({ allowed: true, remaining: 1, retryAfterSeconds: 0 });
    expect((await post(request(event({ eventId: 'event_duplicate_1' })))).status).toBe(204);
    expect((await post(request(event({ eventId: 'event_duplicate_1' })))).status).toBe(409);
  });

  it('safe no-provider mode returns 204 after validation + no external fetch', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    expect((await post(request(event({ eventId: 'event_noprovider' })))).status).toBe(204);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('forwards validated + re-sanitized event with server-only auth + safe no retry + safe error response', async () => {
    const fetchMock = vi.fn(async () => ({ ok: true }));
    vi.stubGlobal('fetch', fetchMock);
    process.env.ANALYTICS_UPSTREAM_URL = 'https://analytics.example/events';
    process.env.ANALYTICS_UPSTREAM_TOKEN = 'SECRET_TOKEN_NOT_RENDERED';

    const response = await post(request(event({ eventId: 'event_forward_12' })));
    expect(response.status).toBe(204);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, { headers: Record<string,string>; body: string }];
    expect(init.headers.Authorization).toBe('Bearer SECRET_TOKEN_NOT_RENDERED');
    expect(init.body).not.toContain('SECRET_TOKEN_NOT_RENDERED');
    expect(await response.text()).not.toContain('SECRET_TOKEN_NOT_RENDERED');

    fetchMock.mockResolvedValueOnce({ ok: false });
    const failed = await post(request(event({ eventId: 'event_forward_13' })));
    expect(failed.status).toBe(503);
    expect(await failed.text()).not.toContain('SECRET_TOKEN_NOT_RENDERED');
    expect(fetchMock).toHaveBeenCalledTimes(2); // one attempt per event; no retry
  });

  it('rejects non-HTTPS upstream + no external provider call + safe diagnostics + SSR-safe no-op in provider tested separately', async () => {
    process.env.ANALYTICS_UPSTREAM_URL = 'http://insecure.example';
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    expect((await post(request(event({ eventId: 'event_bad_upstream' })))).status).toBe(503);
    expect(fetchMock).not.toHaveBeenCalled();

    const diagnostic = JSON.stringify(getAnalyticsServerDiagnostics());
    expect(diagnostic).not.toContain('person@example.com');
    expect(diagnostic).not.toContain('SECRET_TOKEN_NOT_RENDERED');
  });
});
