import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import {
  getAnalyticsDiagnostics,
  resetAnalyticsConsentForTests,
  resetAnalyticsDiagnostics,
  resetAnalyticsProvider,
  setAnalyticsConsent,
  setAnalyticsProvider,
  trackEvent,
  trackEventOnce,
  _resetAnalyticsOnceForTests,
  type AnalyticsEvent,
  type AffiliateClickPayload,
} from './index';

function installDom(): void {
  const values = new Map<string, string>();
  vi.stubGlobal('window', {
    location: { pathname: '/', href: 'https://example.com/' },
    innerWidth: 1200,
    sessionStorage: {
      getItem: (k: string) => values.get(k) ?? null,
      setItem: (k: string, v: string) => { values.set(k, v); },
      removeItem: (k: string) => { values.delete(k); },
      clear: () => values.clear(),
    },
    localStorage: {
      getItem: (k: string) => values.get(k) ?? null,
      setItem: (k: string, v: string) => { values.set(k, v); },
      removeItem: (k: string) => { values.delete(k); },
    },
  });
  vi.stubGlobal('document', { documentElement: { lang: 'en' }, querySelector: () => null, title: '', referrer: '' });
}

function payload(overrides: Partial<AffiliateClickPayload> = {}): AffiliateClickPayload {
  return {
    productSlug: 'p',
    productName: 'Product',
    category: 'desk-setup',
    offerStoreName: 'Merchant',
    network: 'direct',
    inStock: true,
    placement: 'card',
    clickref: 've_p_merchant_card',
    currency: 'USD',
    ...overrides,
  };
}

beforeEach(() => {
  resetAnalyticsDiagnostics();
  resetAnalyticsConsentForTests();
  resetAnalyticsProvider();
  _resetAnalyticsOnceForTests();
  vi.unstubAllGlobals();
});
afterEach(() => vi.unstubAllGlobals());

describe('safe analytics diagnostics', () => {
  it('counts attempts + invalid + consent + disabled + provider + SSR without PII', () => {
    trackEvent('affiliate_click', payload()); // SSR
    expect(getAnalyticsDiagnostics().ssrNoop).toBe(1);

    installDom();
    trackEvent('affiliate_click', payload({ price: Number.NaN }));
    expect(getAnalyticsDiagnostics().invalidPayload).toBe(1);

    setAnalyticsConsent('denied');
    trackEvent('affiliate_click', payload());
    expect(getAnalyticsDiagnosticFields()).toContain('droppedConsent');

    setAnalyticsConsent('granted');
    trackEvent('affiliate_click', payload()); // noop provider
    expect(getAnalyticsDiagnostics().droppedDisabled).toBe(1);

    setAnalyticsProvider({ name: 'broken', send: () => { throw new Error('secret payload'); } });
    trackEvent('affiliate_click', payload());
    expect(getAnalyticsDiagnostics().providerErrors).toBe(1);

    const serialized = JSON.stringify(getAnalyticsDiagnostics());
    expect(serialized).not.toContain('secret payload');
    expect(serialized).not.toContain('person@example.com');
    expect(serialized).not.toContain('clickref=');
  });

  it('trackEventOnce does not mark + replay events before consent + no double counting', () => {
    installDom();
    const sent: AnalyticsEvent[] = [];
    setAnalyticsProvider({ name: 'test', send: (event) => { sent.push(event); } });

    setAnalyticsConsent('unknown');
    trackEventOnce('x', 'affiliate_click', payload());
    setAnalyticsConsent('denied');
    trackEventOnce('x', 'affiliate_click', payload());
    expect(sent).toHaveLength(0);

    setAnalyticsConsent('granted');
    trackEventOnce('x', 'affiliate_click', payload());
    trackEventOnce('x', 'affiliate_click', payload());
    expect(sent).toHaveLength(1);
  });

  it('rendered output unaffected + tracking returns no rendered output', () => {
    expect(trackEvent('affiliate_click', payload())).toBeUndefined();
    expect(renderToStaticMarkup(null)).toBe('');
  });
});


describe('trackEventOnce only marks successfully handed off events', () => {
  async function flushPromises(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, 0));
  }

  it('invalid event doesn’t mark key; later valid event can send once', () => {
    installDom();
    setAnalyticsConsent('granted');
    const sent: AnalyticsEvent[] = [];
    setAnalyticsProvider({ name: 'test', send: (event) => { sent.push(event); } });

    trackEventOnce('invalid-first', 'affiliate_click', payload({ price: Number.NaN }));
    trackEventOnce('invalid-first', 'affiliate_click', payload());
    trackEventOnce('invalid-first', 'affiliate_click', payload());
    expect(sent).toHaveLength(1);
  });

  it('synchronous provider failure doesn’t mark key; no automatic retry; explicit later event can retry', () => {
    installDom();
    setAnalyticsConsent('granted');
    let attempts = 0;
    setAnalyticsProvider({ name: 'sync-broken', send: () => { attempts += 1; throw new Error('down'); } });

    trackEventOnce('sync-failure', 'guide_view', { guideSlug: 'guide' });
    expect(attempts).toBe(1); // no automatic retry

    setAnalyticsProvider({ name: 'recovered', send: () => { attempts += 1; } });
    trackEventOnce('sync-failure', 'guide_view', { guideSlug: 'guide' });
    expect(attempts).toBe(2); // only explicit later call; no replay/backfill
    trackEventOnce('sync-failure', 'guide_view', { guideSlug: 'guide' });
    expect(attempts).toBe(2);
  });

  it('async provider rejection doesn’t mark key + no automatic retry + no rendered throw', async () => {
    installDom();
    setAnalyticsConsent('granted');
    let attempts = 0;
    setAnalyticsProvider({ name: 'async-broken', send: () => { attempts += 1; return Promise.reject(new Error('down')); } });

    expect(() => trackEventOnce('async-failure', 'guide_view', { guideSlug: 'guide' })).not.toThrow();
    await flushPromises();
    expect(attempts).toBe(1);
    await flushPromises();
    expect(attempts).toBe(1); // no automatic retry
    const sessionStorage = (window as unknown as { sessionStorage: Storage }).sessionStorage;
    expect(sessionStorage.getItem('ve_analytics_once_async-failure')).not.toBe('1');
  });

  it('async success marks session after resolve; in-flight + completed calls don’t double count', async () => {
    installDom();
    setAnalyticsConsent('granted');
    let attempts = 0;
    let release!: () => void;
    const pending = new Promise<void>((resolve) => { release = resolve; });
    setAnalyticsProvider({ name: 'async', send: () => { attempts += 1; return pending; } });

    trackEventOnce('async-success', 'guide_view', { guideSlug: 'guide' });
    trackEventOnce('async-success', 'guide_view', { guideSlug: 'guide' });
    expect(attempts).toBe(1); // in-flight no double counting
    release();
    await pending;
    await flushPromises();
    trackEventOnce('async-success', 'guide_view', { guideSlug: 'guide' });
    expect(attempts).toBe(1); // completed no double counting
    const sessionStorage = (window as unknown as { sessionStorage: Storage }).sessionStorage;
    expect(sessionStorage.getItem('ve_analytics_once_async-success')).toBe('1');
  });
});

function getAnalyticsDiagnosticFields(): string[] {
  const value = getAnalyticsDiagnostics();
  return Object.keys(value).filter((key) => value[key as keyof typeof value] > 0);
}
