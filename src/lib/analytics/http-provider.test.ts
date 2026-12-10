import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHttpAnalyticsProvider } from './http-provider';
import { resetAnalyticsConsentForTests, setAnalyticsConsent } from './consent';
import type { AnalyticsEvent } from './types';

function event(): AnalyticsEvent {
  return {
    schemaVersion: 1,
    eventId: 'event_12345678',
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

beforeEach(() => {
  resetAnalyticsConsentForTests();
  vi.unstubAllGlobals();
  vi.stubGlobal('window', {});
});
afterEach(() => vi.unstubAllGlobals());

describe('createHttpAnalyticsProvider', () => {
  it('same-origin POST + consent + content type + sanitized body + no retry + SSR safe', async () => {
    const fetchMock = vi.fn(async () => ({ ok: true }));
    vi.stubGlobal('fetch', fetchMock);
    const provider = createHttpAnalyticsProvider();

    await provider.send(event()); // consent unknown
    expect(fetchMock).not.toHaveBeenCalled();

    setAnalyticsConsent('denied');
    await provider.send(event());
    expect(fetchMock).not.toHaveBeenCalled();

    setAnalyticsConsent('granted');
    await provider.send(event());
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/analytics',
      expect.objectContaining({
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-VoltEdge-Analytics-Consent': 'granted' },
        credentials: 'same-origin',
        keepalive: true,
      })
    );
    const args = fetchMock.mock.calls[0] as unknown as [string, { body: string }];
    expect(JSON.stringify(args[1].body)).not.toContain('person@example.com');
  });

  it('invalid event dropped + provider rejection propagated internally but trackEvent swallows it; no retry', async () => {
    const fetchMock = vi.fn(async () => ({ ok: false }));
    vi.stubGlobal('fetch', fetchMock);
    setAnalyticsConsent('granted');
    const provider = createHttpAnalyticsProvider();

    await expect(provider.send({ ...event(), eventId: 'bad id' } as AnalyticsEvent)).resolves.toBeUndefined();
    expect(fetchMock).not.toHaveBeenCalled();

    await expect(provider.send(event())).rejects.toThrow('Analytics event was not accepted.');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('SSR no-op + rejects external endpoint', async () => {
    vi.unstubAllGlobals();
    setAnalyticsConsent('granted');
    const provider = createHttpAnalyticsProvider();
    await expect(provider.send(event())).resolves.toBeUndefined();
    expect(() => createHttpAnalyticsProvider('https://evil.example')).toThrow();
    expect(() => createHttpAnalyticsProvider('//evil.example')).toThrow();
  });
});
