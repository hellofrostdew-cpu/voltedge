import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import type { Product, StoreOffer } from '@/types/product';
import {
  ANALYTICS_SCHEMA_VERSION,
  buildAffiliateClickPayload,
  createAnalyticsEvent,
  resetAnalyticsConsentForTests,
  resetAnalyticsDiagnostics,
  resetAnalyticsProvider,
  sanitizeSearchQuery,
  setAnalyticsConsent,
  setAnalyticsProvider,
  trackEvent,
  trackEventOnce,
  validateAnalyticsEvent,
  _resetAnalyticsOnceForTests,
  type AffiliateClickPayload,
  type AnalyticsEvent,
} from './index';

function memoryStorage(): Storage {
  const values = new Map<string, string>();
  return {
    get length() { return values.size; },
    clear: () => values.clear(),
    getItem: (key) => values.get(key) ?? null,
    key: (index) => [...values.keys()][index] ?? null,
    removeItem: (key) => { values.delete(key); },
    setItem: (key, value) => { values.set(key, String(value)); },
  };
}

function installDom(search = ''): void {
  const storage = memoryStorage();
  vi.stubGlobal('window', {
    location: { pathname: '/catalog', href: `https://voltedge.example/catalog${search}`, search },
    innerWidth: 1200,
    sessionStorage: storage,
  });
  vi.stubGlobal('document', {
    documentElement: { lang: 'en' },
    querySelector: () => null,
    title: 'Catalog',
    referrer: '',
  });
}

function affiliatePayload(overrides: Partial<AffiliateClickPayload> = {}): AffiliateClickPayload {
  return {
    productSlug: 'test-product',
    productName: 'Test Product',
    category: 'desk-setup',
    offerStoreName: 'Merchant US',
    network: 'aliexpress',
    price: 20,
    currency: 'USD',
    inStock: true,
    placement: 'card',
    clickref: 've_test-product_merchantus_card',
    ...overrides,
  };
}

beforeEach(() => {
  resetAnalyticsProvider();
  resetAnalyticsConsentForTests();
  resetAnalyticsDiagnostics();
  _resetAnalyticsOnceForTests();
  vi.unstubAllGlobals();
});

afterEach(() => {
  resetAnalyticsProvider();
  resetAnalyticsConsentForTests();
  vi.unstubAllGlobals();
});

describe('versioned event construction + payload validation', () => {
  it('creates a versioned event envelope with event id/time/page/source', () => {
    installDom();
    const event = createAnalyticsEvent(
      'affiliate_click',
      affiliatePayload({ sourceGuideSlug: 'guide', sourceProductSlug: 'test-product' }),
      { sourcePageType: 'guide', sourceGuideSlug: 'guide' }
    );

    expect(event.schemaVersion).toBe(ANALYTICS_SCHEMA_VERSION);
    expect(event.schemaVersion).toBe(2);
    expect(event.eventId).toBeTruthy();
    expect(Number.isNaN(Date.parse(event.eventTime))).toBe(false);
    expect(event.eventName).toBe('affiliate_click');
    expect(event.page).toMatchObject({ path: '/catalog', locale: 'en', currency: 'USD' });
    expect(event.source).toMatchObject({ sourcePageType: 'guide', sourceGuideSlug: 'guide' });
    expect(validateAnalyticsEvent(event)).toBe(true);
  });

  it('validates affiliate_click required fields + finite prices + network + availability + placement + clickref', () => {
    const invalidPatches = [
      { productSlug: '' },
      { productName: '' },
      { category: '' },
      { offerStoreName: '' },
      { network: 'unknown' as AffiliateClickPayload['network'] },
      { currency: 'EUR' as AffiliateClickPayload['currency'] },
      { inStock: undefined as unknown as boolean },
      { placement: '' },
      { clickref: '' },
      { price: Number.NaN },
      { price: Number.POSITIVE_INFINITY },
      { price: -1 },
      { originalPrice: Number.NaN },
      { originalPrice: Number.POSITIVE_INFINITY },
      { originalPrice: -1 },
    ];

    for (const patch of invalidPatches) {
      const event = createAnalyticsEvent('affiliate_click', affiliatePayload(patch));
      expect(validateAnalyticsEvent(event), JSON.stringify(patch)).toBe(false);
    }
  });

  it('supports product_view + search + no-results + faq_open + cta_click payloads', () => {
    const events: AnalyticsEvent[] = [
      createAnalyticsEvent('product_view', {
        productSlug: 'p',
        productName: 'Product',
        category: 'desk-setup',
        offerCount: 1,
        hasInStockOffer: true,
        lowestInStockPrice: 20,
      }),
      createAnalyticsEvent('search_query', {
        querySanitized: 'charger',
        resultCount: 0,
        selectedCategory: 'all',
        sort: 'featured',
        sourcePage: '/catalog',
        locale: 'en',
      }),
      createAnalyticsEvent('search_no_results', {
        querySanitized: 'nothing',
        selectedCategory: 'all',
        sourcePage: '/catalog',
        locale: 'en',
      }),
      createAnalyticsEvent('faq_open', { guideSlug: 'guide', questionIdOrIndex: 0, faqSource: 'guide-faq' }),
      createAnalyticsEvent('cta_click', { ctaName: 'Specs', ctaLocation: 'ProductCard', destinationPath: '/catalog/p' }),
    ];
    for (const event of events) expect(validateAnalyticsEvent(event), event.eventName).toBe(true);
  });

  it('rejects invalid counts + price values + PII keys', () => {
    const product = createAnalyticsEvent('product_view', {
      productSlug: 'p',
      productName: 'Product',
      category: 'desk-setup',
      offerCount: -1,
      hasInStockOffer: true,
    });
    expect(validateAnalyticsEvent(product)).toBe(false);

    const event = createAnalyticsEvent('affiliate_click', affiliatePayload());
    (event.payload as unknown as Record<string, unknown>).email = 'person@example.com';
    expect(validateAnalyticsEvent(event)).toBe(false);
  });

  it('validates attribution country + traffic source and rejects forged shapes', () => {
    const base = createAnalyticsEvent('affiliate_click', affiliatePayload());
    expect(validateAnalyticsEvent({ ...base, attribution: { country: 'US', trafficSource: 'google' } })).toBe(true);
    expect(validateAnalyticsEvent({ ...base, attribution: { country: 'unknown', trafficSource: 'direct' } })).toBe(true);
    expect(validateAnalyticsEvent({ ...base, attribution: { country: 'USA' } })).toBe(false);
    expect(validateAnalyticsEvent({ ...base, attribution: { country: 'us' } })).toBe(false);
    expect(validateAnalyticsEvent({ ...base, attribution: { trafficSource: 'google.com' as never } })).toBe(false);
  });

  it('reads utm_source from the URL into source.utmSource and limits it like other source fields', () => {
    installDom('?utm_source=pinterest&utm_medium=social');
    const event = createAnalyticsEvent('guide_view', { guideSlug: 'g' });

    expect(event.source?.utmSource).toBe('pinterest');
    expect(event.source?.utmMedium).toBeUndefined(); // only utm_source is read
    expect(event.attribution).toBeUndefined(); // attribution stays server-only

    installDom(`?utm_source=${'x'.repeat(400)}`);
    const longValue = createAnalyticsEvent('guide_view', { guideSlug: 'g' });
    expect(longValue.source?.utmSource).toHaveLength(300);

    installDom('?utm_source=%20%20');
    expect(createAnalyticsEvent('guide_view', { guideSlug: 'g' }).source?.utmSource).toBeUndefined();

    installDom('');
    expect(createAnalyticsEvent('guide_view', { guideSlug: 'g' }).source?.utmSource).toBeUndefined();
  });

  it('prefers an explicit source.utmSource over the URL value', () => {
    installDom('?utm_source=pinterest');
    const event = createAnalyticsEvent(
      'guide_view',
      { guideSlug: 'g' },
      { utmSource: 'google' }
    );

    expect(event.source?.utmSource).toBe('google');
  });

  it('rejects schema v1 unless the ingestion transition option is enabled', () => {
    const base = createAnalyticsEvent('affiliate_click', affiliatePayload());
    const legacy = { ...base, schemaVersion: 1 } as unknown as AnalyticsEvent;

    expect(validateAnalyticsEvent(legacy)).toBe(false);
    expect(validateAnalyticsEvent(legacy, true, { allowLegacySchema: true })).toBe(true);
  });
});

describe('privacy sanitization', () => {
  it('removes obvious PII from search queries', () => {
    expect(sanitizeSearchQuery('person@example.com')).toBe('[redacted]');
    expect(sanitizeSearchQuery('call 123-456-7890')).toBe('[redacted]');
    expect(sanitizeSearchQuery('123 Main Street')).toBe('[redacted]');
    expect(sanitizeSearchQuery('  GaN charger  ')).toBe('GaN charger');
    expect(sanitizeSearchQuery('')).toBe('');
  });

  it('sanitizes search query + destination query + FAQ question fields only as typed', () => {
    installDom();
    const search = createAnalyticsEvent('search_query', {
      querySanitized: 'person@example.com',
      resultCount: 0,
      selectedCategory: 'all',
      sort: 'featured',
      sourcePage: '/catalog',
      locale: 'en',
    });
    if (search.eventName !== 'search_query') throw new Error('wrong event');
    expect(search.payload.querySanitized).toBe('[redacted]');

    const cta = createAnalyticsEvent('cta_click', {
      ctaName: 'Specs',
      ctaLocation: 'ProductCard',
      destinationPath: '/catalog/p?email=person@example.com#x',
    });
    if (cta.eventName !== 'cta_click') throw new Error('wrong event');
    expect(cta.payload.destinationPath).toBe('/catalog/p');
  });
});

describe('safe provider + no rendering impact', () => {
  it('is SSR-safe no-op', () => {
    expect(() => trackEvent('product_view', {
      productSlug: 'p',
      productName: 'Product',
      category: 'desk-setup',
      offerCount: 0,
      hasInStockOffer: false,
    })).not.toThrow();
  });

  it('uses no-op provider by default', () => {
    installDom();
    setAnalyticsConsent('granted');
    expect(() => trackEvent('affiliate_click', affiliatePayload())).not.toThrow();
  });

  it('sends valid events to provider and no invalid events', () => {
    installDom();
    setAnalyticsConsent('granted');
    const sent: AnalyticsEvent[] = [];
    setAnalyticsProvider({ name: 'test', send: (event) => { sent.push(event); } });

    trackEvent('affiliate_click', affiliatePayload());
    expect(sent).toHaveLength(1);
    expect(sent[0]?.eventName).toBe('affiliate_click');
    expect(JSON.stringify(sent[0])).not.toContain('person@example.com');

    trackEvent('affiliate_click', affiliatePayload({ price: Number.NaN }));
    expect(sent).toHaveLength(1); // still one from valid event
  });

  it('swallows synchronous provider failures', () => {
    installDom();
    setAnalyticsConsent('granted');
    setAnalyticsProvider({ name: 'broken', send: () => { throw new Error('analytics down'); } });
    expect(() => trackEvent('affiliate_click', affiliatePayload())).not.toThrow();
  });

  it('swallows async provider rejections', async () => {
    installDom();
    setAnalyticsConsent('granted');
    let rejected = false;
    setAnalyticsProvider({
      name: 'async-broken',
      send: () => {
        rejected = true;
        return Promise.reject(new Error('analytics down'));
      },
    });
    expect(() => trackEvent('affiliate_click', affiliatePayload())).not.toThrow();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(rejected).toBe(true);
  });

  it('supports async provider send + safe rejection handling', async () => {
    installDom();
    setAnalyticsConsent('granted');
    const received: AnalyticsEvent[] = [];
    setAnalyticsProvider({ name: 'async', send: async (event) => { received.push(event); } });
    trackEvent('affiliate_click', affiliatePayload());
    await Promise.resolve();
    expect(received).toHaveLength(1);
  });
});

describe('no double counting', () => {
  it('trackEventOnce emits once per key per session + in-memory', () => {
    installDom();
    setAnalyticsConsent('granted');
    const sent: AnalyticsEvent[] = [];
    setAnalyticsProvider({ name: 'test', send: (event) => { sent.push(event); } });

    trackEventOnce('product_view_p', 'product_view', {
      productSlug: 'p',
      productName: 'Product',
      category: 'desk-setup',
      offerCount: 1,
      hasInStockOffer: true,
    });
    trackEventOnce('product_view_p', 'product_view', {
      productSlug: 'p',
      productName: 'Product',
      category: 'desk-setup',
      offerCount: 1,
      hasInStockOffer: true,
    });
    trackEventOnce('product_view_p', 'product_view', {
      productSlug: 'p',
      productName: 'Product',
      category: 'desk-setup',
      offerCount: 1,
      hasInStockOffer: true,
    });

    expect(sent).toHaveLength(1);
  });

  it('no-op provider + session storage failures do not throw', () => {
    installDom();
    setAnalyticsConsent('granted');
    const windowWithStorage = globalThis.window as unknown as { sessionStorage: Storage };
    windowWithStorage.sessionStorage = {
      ...memoryStorage(),
      getItem: () => { throw new Error('private mode'); },
      setItem: () => { throw new Error('private mode'); },
    };
    expect(() => trackEventOnce('x', 'affiliate_click', affiliatePayload())).not.toThrow();
  });
});

describe('affiliate payload construction', () => {
  const product: Product = {
    id: 'p1',
    slug: 'test-product',
    name: 'Test Product',
    category: 'desk-setup',
    shortDescription: 'Description',
    images: [],
    specs: [],
    offers: [],
    rating: 0,
    reviewCount: 0,
  };
  const offer: StoreOffer = {
    storeName: 'Merchant US',
    network: 'aliexpress',
    price: 20,
    originalPrice: 25,
    url: 'https://merchant.example/product',
    inStock: true,
  };

  it('builds accurate clickref + attribution + commercial context without PII', () => {
    const payload = buildAffiliateClickPayload(product, offer, 'guide', { sourceGuideSlug: 'guide' });
    expect(payload).toMatchObject({
      productSlug: 'test-product',
      productName: 'Test Product',
      category: 'desk-setup',
      offerStoreName: 'Merchant US',
      network: 'aliexpress',
      merchantHost: 'merchant.example',
      price: 20,
      originalPrice: 25,
      inStock: true,
      placement: 'guide',
      clickref: 've_test-product_merchantus_guide',
      sourceGuideSlug: 'guide',
      intent: 'view_deal',
      currency: 'USD',
    });
    expect(JSON.stringify(payload)).not.toContain('person@example.com');
  });

  it('does not invent originalPrice discount when not rendered', () => {
    expect(buildAffiliateClickPayload(product, { ...offer, originalPrice: 10 }, 'card').originalPrice).toBeUndefined();
    expect(buildAffiliateClickPayload(product, { ...offer, originalPrice: 20 }, 'card').originalPrice).toBeUndefined();
    expect(buildAffiliateClickPayload(product, { ...offer, inStock: false }, 'card').originalPrice).toBeUndefined();
  });
});
