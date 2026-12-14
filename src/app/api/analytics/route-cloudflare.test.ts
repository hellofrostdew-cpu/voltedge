import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AnalyticsEvent } from '@/lib/analytics/types';

const mocks = vi.hoisted(() => ({
  checkRateLimit: vi.fn(() => ({ allowed: true, remaining: 1, retryAfterSeconds: 0 })),
  sha256Hex: vi.fn(async () => 'hashed_ip'),
  getCloudflareAnalyticsEngineBinding: vi.fn(),
  sendCloudflareAnalyticsEngineEvent: vi.fn(),
}));

vi.mock('@/lib/rate-limit', () => ({ checkRateLimit: mocks.checkRateLimit }));
vi.mock('@/lib/auth', () => ({ sha256Hex: mocks.sha256Hex }));
vi.mock('@/lib/analytics/providers/cloudflare-analytics-engine', () => ({
  getCloudflareAnalyticsEngineBinding: mocks.getCloudflareAnalyticsEngineBinding,
  sendCloudflareAnalyticsEngineEvent: mocks.sendCloudflareAnalyticsEngineEvent,
}));

function event(eventId = 'event_cf_12345'): AnalyticsEvent {
  return {
    schemaVersion: 2,
    eventId,
    eventName: 'affiliate_click',
    eventTime: new Date().toISOString(),
    page: { path: '/catalog/p', locale: 'en', currency: 'USD' },
    payload: {
      productSlug: 'p',
      productName: 'Product',
      category: 'desk-setup',
      offerStoreName: 'Merchant',
      network: 'aliexpress',
      inStock: true,
      placement: 'card',
      clickref: 've_p_merchant_card',
      currency: 'USD',
    },
  } as AnalyticsEvent;
}

function req(body: AnalyticsEvent): NextRequest {
  return new NextRequest('http://localhost/api/analytics', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-VoltEdge-Analytics-Consent': 'granted',
      Origin: 'http://localhost',
      'Sec-Fetch-Site': 'same-origin',
    },
    body: JSON.stringify(body),
  });
}

beforeEach(async () => {
  vi.clearAllMocks();
  mocks.checkRateLimit.mockReturnValue({ allowed: true, remaining: 1, retryAfterSeconds: 0 });
  delete process.env.ANALYTICS_UPSTREAM_URL;
  delete process.env.ANALYTICS_UPSTREAM_TOKEN;
  const { resetAnalyticsServerDiagnostics } = await import('@/lib/analytics/server-diagnostic');
  resetAnalyticsServerDiagnostics();
});
afterEach(() => vi.unstubAllGlobals());

describe('Cloudflare Analytics Engine route integration', () => {
  it('uses native `writeDataPoint` binding first + no HTTP provider call + no retry + consent preserved', async () => {
    const writeDataPoint = vi.fn();
    mocks.getCloudflareAnalyticsEngineBinding.mockReturnValue({ writeDataPoint });
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const { POST } = await import('./route');

    const response = await POST(req(event()));
    expect(response.status).toBe(204);
    expect(mocks.getCloudflareAnalyticsEngineBinding).toHaveBeenCalledTimes(1);
    expect(mocks.sendCloudflareAnalyticsEngineEvent).toHaveBeenCalledTimes(1);

    const [safeEvent, binding] = mocks.sendCloudflareAnalyticsEngineEvent.mock.calls[0] as unknown as [
      AnalyticsEvent,
      { writeDataPoint: (point: unknown) => void }
    ];
    expect(safeEvent.eventName).toBe('affiliate_click');
    expect(safeEvent.attribution).toEqual({ country: 'unknown', trafficSource: 'direct' });
    expect(binding).toEqual({ writeDataPoint });
    expect(JSON.stringify(safeEvent)).not.toContain('person@example.com');
    expect(fetchMock).not.toHaveBeenCalled(); // no external HTTP call when native binding exists

    // Even if an HTTP fallback env exists, native binding takes precedence.
    process.env.ANALYTICS_UPSTREAM_URL = 'https://fallback.example/events';
    process.env.ANALYTICS_UPSTREAM_TOKEN = 'SECRET';
    await POST(req(event('event_cf_12346')));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(mocks.sendCloudflareAnalyticsEngineEvent).toHaveBeenCalledTimes(2); // second event; no per-event retry
  });

  it('provider `writeDataPoint` synchronous throw → safe provider_unavailable; no retry + no PII/secret response', async () => {
    mocks.getCloudflareAnalyticsEngineBinding.mockReturnValue({ writeDataPoint: vi.fn() });
    mocks.sendCloudflareAnalyticsEngineEvent.mockImplementation(() => { throw new Error('SECRET raw payload person@example.com'); });
    const { POST } = await import('./route');

    const response = await POST(req(event('event_cf_12347')));
    expect(response.status).toBe(503);
    const responseText = await response.text();
    expect(responseText).toContain('provider_unavailable');
    expect(responseText).not.toContain('SECRET');
    expect(responseText).not.toContain('person@example.com');
    expect(mocks.sendCloudflareAnalyticsEngineEvent).toHaveBeenCalledTimes(1);
  });
});
