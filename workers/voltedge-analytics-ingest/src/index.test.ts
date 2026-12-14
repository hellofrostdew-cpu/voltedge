import { beforeEach, describe, expect, it } from 'vitest';
import worker, { type Env } from './index';
import type {
  AnalyticsEngineBinding,
  AnalyticsEngineDataPoint,
} from '../../../src/lib/analytics/providers/cloudflare-analytics-engine-schema';
import type { AnalyticsEvent } from '../../../src/lib/analytics/types';

const TOKEN = 'test-token-0123456789abcdef';

class FakeBinding implements AnalyticsEngineBinding {
  points: AnalyticsEngineDataPoint[] = [];
  attempts = 0;
  writeDataPoint(point: AnalyticsEngineDataPoint): void {
    this.attempts += 1;
    this.points.push(point);
  }
}

class FailingBinding implements AnalyticsEngineBinding {
  attempts = 0;
  writeDataPoint(): void {
    this.attempts += 1;
    throw new Error('raw provider detail that must never leak');
  }
}

function envWith(binding: AnalyticsEngineBinding | undefined, token: string | undefined = TOKEN): Env {
  return {
    ANALYTICS: binding as AnalyticsEngineBinding,
    ANALYTICS_INGEST_TOKEN: token as string,
  };
}

const basePage = {
  path: '/catalog',
  canonicalPath: '/catalog',
  locale: 'en',
  currency: 'USD',
  viewport: 'desktop' as const,
};

function makeEvent(
  eventName: string,
  payload: Record<string, unknown>,
  page: Partial<AnalyticsEvent['page']> = {}
): AnalyticsEvent {
  return {
    schemaVersion: 2,
    eventId: crypto.randomUUID(),
    eventName,
    eventTime: new Date().toISOString(),
    page: { ...basePage, ...page },
    source: { sourcePageType: 'other', sourcePlacement: 'test' },
    attribution: { country: 'US', trafficSource: 'google' },
    payload,
  } as unknown as AnalyticsEvent;
}

function makeLegacyEvent(
  eventName: string,
  payload: Record<string, unknown>,
  page: Partial<AnalyticsEvent['page']> = {}
): AnalyticsEvent {
  return {
    schemaVersion: 1,
    eventId: crypto.randomUUID(),
    eventName,
    eventTime: new Date().toISOString(),
    page: { ...basePage, ...page },
    source: { sourcePageType: 'other', sourcePlacement: 'test' },
    payload,
  } as unknown as AnalyticsEvent;
}

const validPayloads: Record<string, Record<string, unknown>> = {
  affiliate_click: {
    productSlug: 'test-product',
    productName: 'Test Product',
    category: 'desk-setup',
    offerStoreName: 'test-merchant',
    network: 'direct',
    currency: 'USD',
    inStock: false,
    placement: 'test',
    clickref: 'test_clickref',
    price: 19.99,
    originalPrice: 29.99,
  },
  product_view: {
    productSlug: 'test-product',
    productName: 'Test Product',
    category: 'desk-setup',
    offerCount: 0,
    hasInStockOffer: false,
  },
  guide_view: { guideSlug: 'test-guide', source: 'test' },
  search_query: {
    querySanitized: 'GaN charger',
    resultCount: 1,
    selectedCategory: 'power-charging',
    sort: 'featured',
    sourcePage: '/catalog',
    locale: 'en',
  },
  search_no_results: {
    querySanitized: 'zzzz test query',
    selectedCategory: 'power-charging',
    sourcePage: '/catalog',
    locale: 'en',
  },
  faq_open: { guideSlug: 'test-guide', questionIdOrIndex: 0, faqSource: 'test' },
  cta_click: {
    ctaName: 'test-cta',
    ctaLocation: 'test-location',
    destinationPath: '/catalog',
    sourceProductSlug: 'test-product',
    sourceGuideSlug: 'test-guide',
  },
};

interface RequestOptions {
  method?: string;
  path?: string;
  token?: string | null;
  contentType?: string;
}

function makeRequest(body: unknown, options: RequestOptions = {}): Request {
  const method = options.method ?? 'POST';
  const headers: Record<string, string> = {
    'Content-Type': options.contentType ?? 'application/json',
  };
  if (options.token !== null) headers.Authorization = `Bearer ${options.token ?? TOKEN}`;

  const hasBody = method !== 'GET' && method !== 'HEAD';
  return new Request(`https://collector.test${options.path ?? '/ingest'}`, {
    method,
    headers,
    body: hasBody ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined,
  });
}

describe('voltedge analytics ingest Worker — auth, route, content type', () => {
  let binding: FakeBinding;

  beforeEach(() => {
    binding = new FakeBinding();
  });

  it('rejects a missing Authorization header', async () => {
    const response = await worker.fetch(
      makeRequest(makeEvent('guide_view', validPayloads.guide_view), { token: null }),
      envWith(binding)
    );
    expect(response.status).toBe(403);
    expect(binding.attempts).toBe(0);
  });

  it('rejects a wrong bearer token', async () => {
    const response = await worker.fetch(
      makeRequest(makeEvent('guide_view', validPayloads.guide_view), { token: 'wrong-token' }),
      envWith(binding)
    );
    expect(response.status).toBe(403);
    expect(binding.attempts).toBe(0);
  });

  it('fails closed when the secret is not configured', async () => {
    const response = await worker.fetch(
      makeRequest(makeEvent('guide_view', validPayloads.guide_view)),
      envWith(binding, '')
    );
    expect(response.status).toBe(403);
    expect(binding.attempts).toBe(0);
  });

  it('rejects non-POST methods', async () => {
    const response = await worker.fetch(makeRequest(null, { method: 'GET' }), envWith(binding));
    expect(response.status).toBe(405);
    expect(binding.attempts).toBe(0);
  });

  it('allows the unauthenticated health check without writing', async () => {
    const response = await worker.fetch(
      makeRequest(null, { method: 'GET', path: '/health', token: null }),
      envWith(binding)
    );
    expect(response.status).toBe(200);
    expect(binding.attempts).toBe(0);
  });

  it('rejects an unknown path', async () => {
    const response = await worker.fetch(
      makeRequest(makeEvent('guide_view', validPayloads.guide_view), { path: '/other' }),
      envWith(binding)
    );
    expect(response.status).toBe(404);
    expect(binding.attempts).toBe(0);
  });

  it('rejects a query string on the ingest path', async () => {
    const response = await worker.fetch(
      makeRequest(makeEvent('guide_view', validPayloads.guide_view), { path: '/ingest?x=1' }),
      envWith(binding)
    );
    expect(response.status).toBe(400);
    expect(binding.attempts).toBe(0);
  });

  it('rejects a non-JSON content type', async () => {
    const response = await worker.fetch(
      makeRequest(makeEvent('guide_view', validPayloads.guide_view), { contentType: 'text/plain' }),
      envWith(binding)
    );
    expect(response.status).toBe(415);
    expect(binding.attempts).toBe(0);
  });

  it('rejects invalid JSON', async () => {
    const response = await worker.fetch(makeRequest('{not-json'), envWith(binding));
    expect(response.status).toBe(400);
    expect(binding.attempts).toBe(0);
  });

  it('rejects an array payload', async () => {
    const response = await worker.fetch(makeRequest([]), envWith(binding));
    expect(response.status).toBe(400);
    expect(binding.attempts).toBe(0);
  });

  it('rejects oversized bodies before parsing', async () => {
    const response = await worker.fetch(makeRequest('x'.repeat(16_385)), envWith(binding));
    expect(response.status).toBe(413);
    expect(binding.attempts).toBe(0);
  });
});

describe('voltedge analytics ingest Worker — schema and sanitization', () => {
  let binding: FakeBinding;

  beforeEach(() => {
    binding = new FakeBinding();
  });

  for (const [eventName, payload] of Object.entries(validPayloads)) {
    it(`accepts ${eventName} once with the stable 20/14/1 schema`, async () => {
      const event = makeEvent(eventName, payload);
      const response = await worker.fetch(makeRequest(event), envWith(binding));

      expect(response.status).toBe(204);
      expect(binding.attempts).toBe(1);
      expect(binding.points).toHaveLength(1);

      const point = binding.points[0];
      expect(point.blobs).toHaveLength(20);
      expect(point.doubles).toHaveLength(14);
      expect(point.indexes).toEqual([eventName]);
      expect(point.blobs[0]).toBe(eventName);
      expect(point.blobs[1]).toBe(event.eventId);
      expect(point.blobs[2]).toBe('google'); // blob3 = trafficSource
      expect(point.blobs[3]).toBe('/catalog');
      expect(point.blobs[4]).toBe('en');
      expect(point.blobs[5]).toBe('US'); // blob6 = country
      expect(point.doubles[0]).toBe(2);
      expect(point.blobs[18]).not.toBe('');
      expect(point.blobs[18]).not.toBe('{}');
    });
  }

  it('accepts a valid v1 event and writes the original v1 mapping with double1=1', async () => {
    const event = makeLegacyEvent('guide_view', validPayloads.guide_view);
    const response = await worker.fetch(makeRequest(event), envWith(binding));

    expect(response.status).toBe(204);
    expect(binding.attempts).toBe(1);
    const point = binding.points[0];
    expect(point.blobs).toHaveLength(20);
    expect(point.doubles).toHaveLength(14);
    expect(point.blobs[0]).toBe('guide_view');
    expect(point.blobs[1]).toBe(event.eventId);
    expect(point.blobs[2]).toBe(event.eventTime); // original v1 blob3
    expect(point.blobs[3]).toBe('/catalog');
    expect(point.blobs[4]).toBe('en');
    expect(point.blobs[5]).toBe('USD'); // original v1 blob6
    expect(point.doubles[0]).toBe(1); // schemaVersion stays v1
  });

  it('accepts a valid v2 event with trafficSource/country and double1=2', async () => {
    const event = makeEvent('guide_view', validPayloads.guide_view);
    event.attribution = { country: 'GB', trafficSource: 'pinterest' };
    const response = await worker.fetch(makeRequest(event), envWith(binding));

    expect(response.status).toBe(204);
    const point = binding.points[0];
    expect(point.blobs[2]).toBe('pinterest');
    expect(point.blobs[5]).toBe('GB');
    expect(point.doubles[0]).toBe(2);
  });

  it('rejects invalid v1 events without writing', async () => {
    const event = makeLegacyEvent('affiliate_click', {
      ...validPayloads.affiliate_click,
      clickref: '',
    });
    const response = await worker.fetch(makeRequest(event), envWith(binding));

    expect(response.status).toBe(400);
    expect(binding.attempts).toBe(0);
  });

  it('preserves server-provided attribution through sanitization without re-deriving it', async () => {
    const event = makeEvent('guide_view', validPayloads.guide_view);
    event.attribution = { country: 'DE', trafficSource: 'pinterest' };
    const response = await worker.fetch(makeRequest(event), envWith(binding));

    expect(response.status).toBe(204);
    const point = binding.points[0];
    expect(point.blobs[2]).toBe('pinterest');
    expect(point.blobs[5]).toBe('DE');
    expect(point.doubles[0]).toBe(2);
  });

  it('falls back to unknown for missing attribution', async () => {
    const event = makeEvent('guide_view', validPayloads.guide_view);
    delete (event as { attribution?: unknown }).attribution;
    const response = await worker.fetch(makeRequest(event), envWith(binding));

    expect(response.status).toBe(204);
    const point = binding.points[0];
    expect(point.blobs[2]).toBe('unknown');
    expect(point.blobs[5]).toBe('unknown');
  });

  it('preserves affiliate click source, clickref, placement and presence flags', async () => {
    const event = makeEvent('affiliate_click', validPayloads.affiliate_click);
    const response = await worker.fetch(makeRequest(event), envWith(binding));

    expect(response.status).toBe(204);
    const point = binding.points[0];
    expect(point.blobs[10]).toBe('test'); // source placement (envelope)
    expect(point.blobs[11]).toBe('test-product'); // product slug
    expect(point.blobs[12]).toBe('desk-setup'); // category
    expect(point.blobs[13]).toBe('test'); // placement
    expect(point.blobs[14]).toBe('test_clickref');
    expect(point.blobs[15]).toBe('direct');
    expect(point.blobs[16]).toBe('test-merchant');
    expect(point.doubles[1]).toBe(19.99);
    expect(point.doubles[2]).toBe(1); // price present
    expect(point.doubles[3]).toBe(29.99);
    expect(point.doubles[4]).toBe(1); // originalPrice present
    expect(point.doubles[5]).toBe(0); // inStock false
    expect(point.doubles[6]).toBe(1); // inStock present
  });

  it('keeps a real zero offerCount distinct from an absent lowest price', async () => {
    const event = makeEvent('product_view', validPayloads.product_view);
    const response = await worker.fetch(makeRequest(event), envWith(binding));

    expect(response.status).toBe(204);
    const point = binding.points[0];
    expect(point.doubles[9]).toBe(0); // offerCount is a real zero
    expect(point.doubles[10]).toBe(1); // offerCount present
    expect(point.doubles[11]).toBe(0); // hasInStockOffer false
    expect(point.doubles[12]).toBe(0); // lowestInStockPrice absent
    expect(point.doubles[13]).toBe(0); // lowestInStockPrice not present
  });

  it('strips query strings and fragments from page + embedded paths', async () => {
    const event = makeEvent(
      'cta_click',
      { ...validPayloads.cta_click, destinationPath: '/catalog?utm=1#top' },
      { path: '/catalog?secret=1#frag', canonicalPath: '/catalog?secret=1' }
    );
    const response = await worker.fetch(makeRequest(event), envWith(binding));

    expect(response.status).toBe(204);
    const point = binding.points[0];
    expect(point.blobs[3]).toBe('/catalog');
    expect(point.blobs[19]).toBe('/catalog');
    expect(point.blobs[18]).not.toContain('?');
    expect(point.blobs[18]).not.toContain('#');
    expect(point.blobs[18]).not.toContain('utm=1');
  });

  it('drops unknown payload fields instead of forwarding them', async () => {
    const event = makeEvent('affiliate_click', {
      ...validPayloads.affiliate_click,
      injectedField: 'must-not-appear',
    });
    const response = await worker.fetch(makeRequest(event), envWith(binding));

    expect(response.status).toBe(204);
    expect(binding.points[0].blobs[18]).not.toContain('injectedField');
    expect(binding.points[0].blobs[18]).not.toContain('must-not-appear');
  });

  it('redacts PII-like search text instead of forwarding it', async () => {
    const event = makeEvent('search_query', {
      ...validPayloads.search_query,
      querySanitized: 'buyer@example.com',
    });
    const response = await worker.fetch(makeRequest(event), envWith(binding));

    expect(response.status).toBe(204);
    expect(binding.points[0].blobs[17]).toBe('[redacted]');
    expect(binding.points[0].blobs[18]).not.toContain('buyer@example.com');
  });

  it('rejects PII values in free-text fields', async () => {
    const event = makeEvent('product_view', {
      ...validPayloads.product_view,
      productName: 'Call 555 123 4567 now',
    });
    const response = await worker.fetch(makeRequest(event), envWith(binding));

    expect(response.status).toBe(400);
    expect(binding.attempts).toBe(0);
  });

  it('rejects PII-named keys', async () => {
    const event = makeEvent('product_view', {
      ...validPayloads.product_view,
      email: 'buyer@example.com',
    });
    const response = await worker.fetch(makeRequest(event), envWith(binding));

    expect(response.status).toBe(400);
    expect(binding.attempts).toBe(0);
  });

  it('rejects a wrong schema version', async () => {
    const event = { ...makeEvent('guide_view', validPayloads.guide_view), schemaVersion: 3 };
    const response = await worker.fetch(makeRequest(event), envWith(binding));

    expect(response.status).toBe(400);
    expect(binding.attempts).toBe(0);
  });

  it('rejects an unknown event name', async () => {
    const event = {
      ...makeEvent('guide_view', validPayloads.guide_view),
      eventName: 'purchase',
      payload: {},
    };
    const response = await worker.fetch(makeRequest(event), envWith(binding));

    expect(response.status).toBe(400);
    expect(binding.attempts).toBe(0);
  });

  it('rejects missing required event fields', async () => {
    const event = makeEvent('product_view', { category: 'desk-setup' });
    const response = await worker.fetch(makeRequest(event), envWith(binding));

    expect(response.status).toBe(400);
    expect(binding.attempts).toBe(0);
  });

  it('rejects an invalid eventId', async () => {
    const event = { ...makeEvent('guide_view', validPayloads.guide_view), eventId: 'bad id' };
    const response = await worker.fetch(makeRequest(event), envWith(binding));

    expect(response.status).toBe(400);
    expect(binding.attempts).toBe(0);
  });
});

describe('voltedge analytics ingest Worker — provider failures', () => {
  it('returns a safe 503 without writing when the binding is missing', async () => {
    const response = await worker.fetch(
      makeRequest(makeEvent('guide_view', validPayloads.guide_view)),
      envWith(undefined)
    );

    expect(response.status).toBe(503);
    expect(await response.text()).toBe(JSON.stringify({ error: 'provider_not_configured' }));
  });

  it('returns a safe 503, leaks no provider text and never retries', async () => {
    const failing = new FailingBinding();
    const response = await worker.fetch(
      makeRequest(makeEvent('guide_view', validPayloads.guide_view)),
      envWith(failing)
    );

    expect(response.status).toBe(503);
    expect(failing.attempts).toBe(1);
    const body = await response.text();
    expect(body).toBe(JSON.stringify({ error: 'provider_unavailable' }));
    expect(body).not.toContain('raw provider detail');
    expect(body).not.toContain(TOKEN);
  });
});
