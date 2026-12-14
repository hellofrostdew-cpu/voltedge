import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetAnalyticsConsentForTests, setAnalyticsConsent } from '@/lib/analytics/consent';
import { createHttpAnalyticsProvider } from '@/lib/analytics/http-provider';
import { resetAnalyticsProvider, setAnalyticsProvider } from '@/lib/analytics/provider';
import type { AnalyticsEngineDataPoint } from '@/lib/analytics/providers/cloudflare-analytics-engine';
import { sendCloudflareAnalyticsEngineEvent } from '@/lib/analytics/providers/cloudflare-analytics-engine';
import { resetAnalyticsDiagnostics } from '@/lib/analytics/track-event';
import type {
  AnalyticsEvent,
  AnalyticsEventName,
  AnalyticsEventPayloadMap,
  AnalyticsSourceContext,
} from '@/lib/analytics/types';

const mocks = vi.hoisted(() => ({
  checkRateLimit: vi.fn(() => ({ allowed: true, remaining: 1, retryAfterSeconds: 0 })),
  sha256Hex: vi.fn(async () => 'hashed_test_ip'),
  getOptionalRequestContext: vi.fn(),
}));

vi.mock('@cloudflare/next-on-pages', () => ({ getOptionalRequestContext: mocks.getOptionalRequestContext }));
vi.mock('@/lib/rate-limit', () => ({ checkRateLimit: mocks.checkRateLimit }));
vi.mock('@/lib/auth', () => ({ sha256Hex: mocks.sha256Hex }));

const { POST } = await import('./route');
const { trackEvent } = await import('@/lib/analytics/track-event');

const APPROVED_EVENTS = [
  'affiliate_click',
  'product_view',
  'guide_view',
  'search_query',
  'search_no_results',
  'faq_open',
  'cta_click',
] as const satisfies readonly AnalyticsEventName[];

const source: AnalyticsSourceContext = {
  sourcePageType: 'other',
  sourceProductSlug: 'test-product',
  sourceGuideSlug: 'test-guide',
  sourcePlacement: 'test',
};

const testEvents: Array<{ eventName: AnalyticsEventName; payload: AnalyticsEventPayloadMap[AnalyticsEventName] }> = [
  {
    eventName: 'affiliate_click',
    payload: {
      productSlug: 'test-product',
      productName: 'Test Product',
      category: 'desk-setup',
      offerStoreName: 'test-merchant',
      network: 'direct',
      inStock: false,
      placement: 'test',
      clickref: 'test_clickref',
      currency: 'USD',
    },
  },
  {
    eventName: 'product_view',
    payload: {
      productSlug: 'test-product',
      productName: 'Test Product',
      category: 'desk-setup',
      source: 'test',
      placement: 'test',
      offerCount: 0,
      hasInStockOffer: false,
    },
  },
  { eventName: 'guide_view', payload: { guideSlug: 'test-guide', source: 'test' } },
  {
    eventName: 'search_query',
    payload: {
      querySanitized: 'GaN charger',
      resultCount: 1,
      selectedCategory: 'power-charging',
      sort: 'featured',
      sourcePage: '/catalog',
      locale: 'en',
    },
  },
  {
    eventName: 'search_no_results',
    payload: {
      querySanitized: 'zzzz test query',
      selectedCategory: 'power-charging',
      sourcePage: '/catalog',
      locale: 'en',
    },
  },
  {
    eventName: 'faq_open',
    payload: { guideSlug: 'test-guide', questionIdOrIndex: 0, faqSource: 'test' },
  },
  {
    eventName: 'cta_click',
    payload: {
      ctaName: 'test-cta',
      ctaLocation: 'test-location',
      destinationPath: '/catalog',
      sourceProductSlug: 'test-product',
      sourceGuideSlug: 'test-guide',
    },
  },
];

const allowedPayloadFields: Record<AnalyticsEventName, readonly string[]> = {
  affiliate_click: [
    'productSlug', 'productName', 'category', 'brand', 'offerStoreName', 'network', 'merchantHost',
    'price', 'currency', 'originalPrice', 'inStock', 'placement', 'clickref', 'sourceGuideSlug',
    'sourceProductSlug', 'sourcePageType', 'intent', 'region', 'locale',
  ],
  product_view: [
    'productSlug', 'productName', 'category', 'brand', 'source', 'placement', 'offerCount',
    'hasInStockOffer', 'lowestInStockPrice', 'priceCheckedAt',
  ],
  guide_view: ['guideSlug', 'source'],
  search_query: ['querySanitized', 'resultCount', 'selectedCategory', 'sort', 'sourcePage', 'locale'],
  search_no_results: ['querySanitized', 'selectedCategory', 'sourcePage', 'locale'],
  faq_open: ['guideSlug', 'questionIdOrIndex', 'questionText', 'faqSource'],
  cta_click: ['ctaName', 'ctaLocation', 'destinationPath', 'sourceProductSlug', 'sourceGuideSlug'],
};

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

function installTestDom(renderedOutput = '<main>rendered output must stay unchanged</main>'): string {
  vi.stubGlobal('window', {
    location: { pathname: '/catalog', href: 'http://localhost/catalog' },
    innerWidth: 1200,
    localStorage: memoryStorage(),
    sessionStorage: memoryStorage(),
  });
  vi.stubGlobal('document', {
    documentElement: { lang: 'en', outerHTML: renderedOutput },
    querySelector: () => null,
    title: 'Catalog',
    referrer: '',
  });
  return renderedOutput;
}

function renderedOutput(): string {
  return (document.documentElement as HTMLElement & { outerHTML: string }).outerHTML;
}

async function request(renderedEvent: AnalyticsEvent): Promise<void> {
  const req = new NextRequest('http://localhost/api/analytics', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-VoltEdge-Analytics-Consent': 'granted',
      Origin: 'http://localhost',
      'Sec-Fetch-Site': 'same-origin',
    },
    body: JSON.stringify(renderedEvent),
  });
  const response = await POST(req);
  expect(response.status).toBe(204);
  expect(await response.text()).toBe('');
}

beforeEach(async () => {
  vi.clearAllMocks();
  mocks.checkRateLimit.mockReturnValue({ allowed: true, remaining: 1, retryAfterSeconds: 0 });
  resetAnalyticsProvider();
  resetAnalyticsConsentForTests();
  resetAnalyticsDiagnostics();
  vi.unstubAllGlobals();
  delete process.env.ANALYTICS_ENGINE_BINDING;
  delete process.env.ANALYTICS_UPSTREAM_URL;
  delete process.env.ANALYTICS_UPSTREAM_TOKEN;
  const { resetAnalyticsServerDiagnostics } = await import('@/lib/analytics/server-diagnostic');
  resetAnalyticsServerDiagnostics();
});

afterEach(() => {
  resetAnalyticsProvider();
  resetAnalyticsConsentForTests();
  vi.unstubAllGlobals();
});

describe('Cloudflare Analytics Engine complete event integration', () => {
  it('renders → validates → sanitizes → routes → writes exactly one CF point for every approved event only', async () => {
    const initialRenderedOutput = installTestDom();
    const points: AnalyticsEngineDataPoint[] = [];
    const renderedRequests: AnalyticsEvent[] = [];
    let renderedFetchCount = 0;

    mocks.getOptionalRequestContext.mockReturnValue({
      env: { ANALYTICS: { writeDataPoint: (point: AnalyticsEngineDataPoint) => { points.push(point); } } },
    });

    const renderedFetch = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      renderedFetchCount += 1;
      renderedRequests.push(JSON.parse(String(init?.body)) as AnalyticsEvent);
      return new Response(null, { status: 204 });
    });
    vi.stubGlobal('fetch', renderedFetch);

    setAnalyticsProvider(createHttpAnalyticsProvider('/api/analytics'));
    setAnalyticsConsent('granted');

    let eventSequence = 0;
    for (const testEvent of testEvents) {
      eventSequence += 1;
      trackEvent(testEvent.eventName as 'affiliate_click', testEvent.payload as never, source);
      await Promise.resolve();
      await Promise.resolve();

      const renderedEvent = renderedRequests.at(-1);
      expect(renderedEvent?.eventName).toBe(testEvent.eventName);
      await request(renderedEvent as AnalyticsEvent);
    }

    expect(eventSequence).toBe(APPROVED_EVENTS.length);
    expect(renderedFetchCount).toBe(APPROVED_EVENTS.length); // rendered sends; route calls don’t recurse
    expect(renderedRequests.map((event) => event.eventName).sort()).toEqual([...APPROVED_EVENTS].sort());
    expect(points).toHaveLength(APPROVED_EVENTS.length); // one per event; no retries/double counting
    expect(points.map((point) => point.blobs[0]).sort()).toEqual([...APPROVED_EVENTS].sort());
    expect(points.map((point) => point.indexes[0]).sort()).toEqual([...APPROVED_EVENTS].sort());

    const eventIds = points.map((point) => point.blobs[1] ?? '');
    expect(eventIds.every(Boolean)).toBe(true);
    expect(new Set(eventIds).size).toBe(eventIds.length); // no duplicate eventId
    expect(new Set(points.map((point) => point.blobs[0])).size).toBe(APPROVED_EVENTS.length);
    expect(new Set(points.map((point) => point.blobs[0])).has('faq_open')).toBe(true); // schema test; rendered FAQ accordion not claimed
    expect(new Set(points.map((point) => point.blobs[0])).has('guide_view')).toBe(true);

    for (const point of points) {
      const eventName = point.blobs[0] as AnalyticsEventName;
      expect(point.blobs).toHaveLength(20);
      expect(point.doubles).toHaveLength(14);
      expect(point.indexes).toHaveLength(1);
      expect(point.doubles[0]).toBe(2); // schemaVersion
      expect(point.doubles.slice(1).every((value) => Number.isFinite(value))).toBe(true);
      expect(point.doubles.every((value) => value >= 0)).toBe(true);
      expect(point.blobs[2]).toBe('direct'); // blob3 = trafficSource (no referrer/utm)
      expect(point.blobs[5]).toBe('unknown'); // blob6 = country (no request.cf in this mock)
      expect(point.blobs[3]).toBe('/catalog'); // pagePath
      expect(point.blobs[3]).not.toMatch(/[?#]/);
      expect(point.blobs[20 - 1] ?? '').not.toMatch(/[?#]/); // canonicalPath, if present
      expect(point.blobs[7]).toBe('other'); // sourcePageType
      expect(point.blobs[8]).toBe('test-product'); // sourceProductSlug
      expect(point.blobs[9]).toBe('test-guide'); // sourceGuideSlug
      expect(point.blobs[10]).toBe('test'); // sourcePlacement

      const payload = JSON.parse(point.blobs[18] ?? '{}') as Record<string, unknown>;
      for (const key of Object.keys(payload)) expect(allowedPayloadFields[eventName]).toContain(key);
      expect(payload).not.toHaveProperty('rendered');
      expect(payload).not.toHaveProperty('renderedContent');
      expect(payload).not.toHaveProperty('sessionReplay');
      expect(payload).not.toHaveProperty('email');
      expect(payload).not.toHaveProperty('phone');
      expect(payload).not.toHaveProperty('address');
      expect(payload).not.toHaveProperty('token');
      expect(payload).not.toHaveProperty('secret');
      expect(payload).not.toHaveProperty('revenue');
      expect(payload).not.toHaveProperty('conversion');
      expect(payload).not.toHaveProperty('shipping');
      expect(payload).not.toHaveProperty('returns');
      expect(payload).not.toHaveProperty('rating');
      expect(payload).not.toHaveProperty('review');

    }

    const affiliate = points.find((point) => point.blobs[0] === 'affiliate_click');
    expect(affiliate?.blobs[11]).toBe('test-product');
    expect(affiliate?.blobs[13]).toBe('test');
    expect(affiliate?.blobs[14]).toBe('test_clickref');
    expect(affiliate?.blobs[15]).toBe('direct');
    expect(affiliate?.blobs[16]).toBe('test-merchant');
    expect(affiliate?.doubles[5]).toBe(0); // real inStock=false
    expect(affiliate?.doubles[6]).toBe(1); // inStockPresent=true
    expect(affiliate?.doubles[1]).toBe(0); // price numeric slot
    expect(affiliate?.doubles[2]).toBe(0); // pricePresent=false; no invented price
    expect(affiliate?.doubles[3]).toBe(0); // originalPrice numeric slot
    expect(affiliate?.doubles[4]).toBe(0); // originalPricePresent=false
    expect(JSON.parse(affiliate?.blobs[18] ?? '{}')).not.toHaveProperty('originalPrice');
    expect(JSON.parse(affiliate?.blobs[18] ?? '{}')).not.toHaveProperty('price');

    const product = points.find((point) => point.blobs[0] === 'product_view');
    expect(product?.doubles[9]).toBe(0); // real offerCount=0
    expect(product?.doubles[10]).toBe(1); // offerCountPresent=true
    expect(product?.doubles[11]).toBe(0); // hasInStockOffer=false
    expect(product?.doubles[12]).toBe(0); // lowestInStockPrice numeric slot
    expect(product?.doubles[13]).toBe(0); // lowestInStockPricePresent=false
    expect(renderedOutput()).toBe(initialRenderedOutput); // no rendered output change
  });

  it('reads country from request.cf, classifies source, and replaces forged client attribution', async () => {
    const points: AnalyticsEngineDataPoint[] = [];
    mocks.getOptionalRequestContext.mockReturnValue({
      env: { ANALYTICS: { writeDataPoint: (point: AnalyticsEngineDataPoint) => { points.push(point); } } },
      cf: { country: 'gb' },
    });

    const event: AnalyticsEvent = {
      schemaVersion: 2,
      eventId: 'test_event_attribution1',
      eventName: 'search_query',
      eventTime: new Date().toISOString(),
      page: {
        path: '/catalog',
        locale: 'en',
        currency: 'USD',
        referrerHost: 'google.com',
      },
      source: { utmSource: 'pinterest' },
      // Forged client attribution must be ignored entirely.
      attribution: { country: 'US', trafficSource: 'direct' },
      payload: {
        querySanitized: 'charger',
        resultCount: 1,
        selectedCategory: 'all',
        sort: 'featured',
        sourcePage: '/catalog',
        locale: 'en',
      },
    };

    const req = new NextRequest('http://localhost/api/analytics', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-VoltEdge-Analytics-Consent': 'granted',
        Origin: 'http://localhost',
        'Sec-Fetch-Site': 'same-origin',
      },
      body: JSON.stringify(event),
    });
    const response = await POST(req);

    expect(response.status).toBe(204);
    const point = points[0];
    expect(point.blobs[2]).toBe('pinterest'); // utm_source wins over the Google referrer
    expect(point.blobs[5]).toBe('GB'); // normalized from request.cf.country
    expect(point.blobs[2]).not.toBe('google.com'); // never the raw domain
    expect(point.doubles[0]).toBe(2);
  });

  it('maps an invalid edge country to unknown without blocking the event', async () => {
    const points: AnalyticsEngineDataPoint[] = [];
    mocks.getOptionalRequestContext.mockReturnValue({
      env: { ANALYTICS: { writeDataPoint: (point: AnalyticsEngineDataPoint) => { points.push(point); } } },
      cf: { country: 'California' },
    });

    const event: AnalyticsEvent = {
      schemaVersion: 2,
      eventId: 'test_event_attribution2',
      eventName: 'guide_view',
      eventTime: new Date().toISOString(),
      page: { path: '/guides/g', locale: 'en', currency: 'USD' },
      payload: { guideSlug: 'g' },
    };

    const response = await POST(
      new NextRequest('http://localhost/api/analytics', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-VoltEdge-Analytics-Consent': 'granted',
          Origin: 'http://localhost',
          'Sec-Fetch-Site': 'same-origin',
        },
        body: JSON.stringify(event),
      })
    );

    expect(response.status).toBe(204);
    expect(points[0].blobs[5]).toBe('unknown');
    expect(points[0].blobs[2]).toBe('direct');
  });
});

describe('rendered + privacy + query safety + provider failure + performance', () => {
  function validSearchEvent(): AnalyticsEvent {
    return {
      schemaVersion: 2,
      eventId: 'test_event_12345678',
      eventName: 'search_query',
      eventTime: new Date().toISOString(),
      page: {
        path: '/catalog',
        canonicalPath: '/catalog',
        locale: 'en',
        currency: 'USD',
        title: 'Catalog',
        referrerHost: 'example.com',
      },
      source: { sourcePageType: 'catalog', sourcePlacement: 'test' },
      payload: {
        querySanitized: 'GaN charger',
        resultCount: 0,
        selectedCategory: 'power-charging',
        sort: 'featured',
        sourcePage: '/catalog',
        locale: 'en',
      },
    };
  }

  it('strips unknown fields + PII + query/fragment leakage without changing rendered output', () => {
    const initialRenderedOutput = installTestDom();
    let written: AnalyticsEngineDataPoint | undefined;

    const event = validSearchEvent();
    const eventPage = event.page;
    eventPage.path = '/catalog?person@example.com=x#frag';
    eventPage.canonicalPath = '/catalog?x=y#frag';
    if (event.eventName !== 'search_query') throw new Error('wrong event');
    event.payload.querySanitized = 'person@example.com';
    event.payload.sourcePage = '/catalog?x=y#frag';
    const payload = event.payload as typeof event.payload & Record<string, unknown>;
    payload.renderedContent = 'must not leave';
    payload.extraField = 'must not leave';
    payload.rendered = 'must not leave';
    payload.email = 'person@example.com';

    sendCloudflareAnalyticsEngineEvent(event, {
      writeDataPoint: (point) => { written = point; },
    });

    expect(written).toBeDefined();
    const point = written as AnalyticsEngineDataPoint;
    const serialized = JSON.stringify(point);
    expect(serialized).not.toContain('person@example.com');
    expect(serialized).not.toContain('renderedContent');
    expect(serialized).not.toContain('extraField');
    expect(serialized).not.toContain('must not leave');
    expect(serialized).not.toContain('rendered');
    expect(serialized).not.toContain('?x=');
    expect(serialized).not.toContain('#frag');

    const eventPayload = JSON.parse(point.blobs[18] ?? '{}') as Record<string, unknown>;
    expect(eventPayload).not.toHaveProperty('renderedContent');
    expect(eventPayload).not.toHaveProperty('extraField');
    expect(eventPayload).not.toHaveProperty('rendered');
    expect(eventPayload).not.toHaveProperty('email');
    expect(eventPayload.sourcePage).toBe('/catalog');
    expect(eventPayload.querySanitized).toBe('[redacted]');
    expect(point.blobs[3]).toBe('/catalog'); // pagePath
    expect(point.blobs[19]).toBe('/catalog'); // canonicalPath
    expect(renderedOutput()).toBe(initialRenderedOutput);
  });

  it('query/fragment stripping applies to embedded URLs + CTA destination + canonical + sourcePage', () => {
    const points: AnalyticsEngineDataPoint[] = [];
    const writeDataPoint = (point: AnalyticsEngineDataPoint) => { points.push(point); };

    const search = validSearchEvent();
    if (search.eventName !== 'search_query') throw new Error('wrong event');
    search.payload.querySanitized = 'https://example.com/path?x=y#frag';
    search.payload.sourcePage = 'https://example.com/catalog?x=y#frag';
    sendCloudflareAnalyticsEngineEvent(search, { writeDataPoint });

    const queryPoint = points[0];
    const queryPayload = JSON.parse(queryPoint?.blobs[18] ?? '{}') as { querySanitized?: string; sourcePage?: string };
    expect(queryPayload.querySanitized).toBe('https://example.com/path');
    expect(queryPayload.sourcePage).toBe('/catalog'); // http(s) source is reduced to safe path

    const cta: AnalyticsEvent = {
      schemaVersion: 2,
      eventId: 'test_event_12345679',
      eventName: 'cta_click',
      eventTime: new Date().toISOString(),
      page: { path: '/catalog?x=y#frag', canonicalPath: '/catalog?x=y#frag', locale: 'en', currency: 'USD' },
      payload: {
        ctaName: 'test',
        ctaLocation: 'test',
        destinationPath: '/catalog?x=y#frag',
      },
    };
    sendCloudflareAnalyticsEngineEvent(cta, { writeDataPoint });

    const ctaPoint = points[1];
    const ctaPayload = JSON.parse(ctaPoint?.blobs[18] ?? '{}') as { destinationPath?: string };
    expect(ctaPayload.destinationPath).toBe('/catalog');
    expect(ctaPoint?.blobs[3]).toBe('/catalog');
    expect(ctaPoint?.blobs[19]).toBe('/catalog');
    expect(JSON.stringify(points)).not.toContain('?x=');
    expect(JSON.stringify(points)).not.toContain('#frag');
  });

  it('rendered output + rendered clicks aren’t blocked; provider failure + no retry + no provider impact', async () => {
    const initialRenderedOutput = installTestDom();
    let attempts = 0;
    let renderedClickFinished = false;

    let releaseProvider!: () => void;
    const pending = new Promise<void>((resolve) => { releaseProvider = resolve; });
    setAnalyticsConsent('granted');
    setAnalyticsProvider({ name: 'test-pending', send: () => { attempts += 1; return pending; } });

    function renderedClick(): void {
      trackEvent('product_view', {
        productSlug: 'test-product',
        productName: 'Test Product',
        category: 'desk-setup',
        offerCount: 0,
        hasInStockOffer: false,
      });
      renderedClickFinished = true;
    }

    renderedClick(); // would complete even if provider never settles
    expect(renderedClickFinished).toBe(true);
    expect(renderedOutput()).toBe(initialRenderedOutput);
    expect(attempts).toBe(1);
    releaseProvider();
    await pending;
    expect(attempts).toBe(1); // no retry
  });

  it('sync + async provider failure neither throws nor changes rendered output + called once', async () => {
    const initialRenderedOutput = installTestDom();
    let syncAttempts = 0;
    let asyncAttempts = 0;
    setAnalyticsConsent('granted');

    setAnalyticsProvider({ name: 'sync-broken', send: () => { syncAttempts += 1; throw new Error('provider failed'); } });
    expect(() => trackEvent('guide_view', { guideSlug: 'test-guide' })).not.toThrow();
    expect(renderedOutput()).toBe(initialRenderedOutput);
    expect(syncAttempts).toBe(1);

    setAnalyticsProvider({ name: 'async-broken', send: () => { asyncAttempts += 1; return Promise.reject(new Error('provider failed')); } });
    expect(() => trackEvent('guide_view', { guideSlug: 'test-guide' })).not.toThrow();
    await Promise.resolve();
    await Promise.resolve();
    expect(renderedOutput()).toBe(initialRenderedOutput);
    expect(asyncAttempts).toBe(1);
  });
});
