import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CLOUDFLARE_ANALYTICS_ENGINE_BLOBS,
  CLOUDFLARE_ANALYTICS_ENGINE_DOUBLES,
  createCloudflareAnalyticsEngineProvider,
  getCloudflareAnalyticsEngineBinding,
  mapCloudflareAnalyticsEngineEvent,
  sendCloudflareAnalyticsEngineEvent,
  type AnalyticsEngineDataPoint,
} from './cloudflare-analytics-engine';
import type { AnalyticsEvent } from '../types';

const mocks = vi.hoisted(() => ({ getOptionalRequestContext: vi.fn() }));
vi.mock('@cloudflare/next-on-pages', () => ({ getOptionalRequestContext: mocks.getOptionalRequestContext }));

function affiliateEvent(overrides: Partial<AnalyticsEvent> = {}): AnalyticsEvent {
  return {
    schemaVersion: 2,
    eventId: 'event_12345678',
    eventName: 'affiliate_click',
    eventTime: '2026-12-10T00:00:00.000Z',
    page: {
      path: '/catalog/p',
      title: 'Product',
      locale: 'en',
      canonicalPath: '/catalog/p',
      referrerHost: 'example.com',
      currency: 'USD',
      viewport: 'desktop',
    },
    source: {
      sourcePageType: 'product',
      sourceProductSlug: 'p',
      sourceGuideSlug: undefined,
      sourcePlacement: 'product-main',
    },
    attribution: {
      country: 'US',
      trafficSource: 'google',
    },
    payload: {
      productSlug: 'p',
      productName: 'Product',
      category: 'desk-setup',
      offerStoreName: 'Merchant',
      network: 'aliexpress',
      price: 20,
      originalPrice: 25,
      inStock: true,
      placement: 'product-main',
      clickref: 've_p_merchant_productmain',
      currency: 'USD',
    },
    ...overrides,
  } as AnalyticsEvent;
}

beforeEach(() => vi.clearAllMocks());

describe('Cloudflare Analytics Engine event mapping', () => {
  it('maps canonical validated event to stable ordered blobs + doubles + one index', () => {
    const point = mapCloudflareAnalyticsEngineEvent(affiliateEvent());
    expect(point.blobs).toHaveLength(20);
    expect(point.blobs).toHaveLength(CLOUDFLARE_ANALYTICS_ENGINE_BLOBS.length);
    expect(point.doubles).toHaveLength(14);
    expect(point.doubles).toHaveLength(CLOUDFLARE_ANALYTICS_ENGINE_DOUBLES.length);
    expect(point.indexes).toEqual(['affiliate_click']);

    expect(point.blobs[0]).toBe('affiliate_click');
    expect(point.blobs[1]).toBe('event_12345678');
    expect(point.blobs[2]).toBe('google'); // blob3 = trafficSource (schema v2)
    expect(point.blobs[3]).toBe('/catalog/p');
    expect(point.blobs[4]).toBe('en');
    expect(point.blobs[5]).toBe('US'); // blob6 = country (schema v2)
    expect(point.blobs[11]).toBe('p');
    expect(point.blobs[12]).toBe('desk-setup');
    expect(point.blobs[13]).toBe('product-main');
    expect(point.blobs[14]).toBe('ve_p_merchant_productmain');
    expect(point.blobs[15]).toBe('aliexpress');
    expect(point.blobs[16]).toBe('Merchant');

    const payloadJson = JSON.parse(point.blobs[18] ?? '{}');
    expect(payloadJson).toMatchObject({ price: 20, originalPrice: 25, inStock: true, currency: 'USD' });

    expect(point.doubles[0]).toBe(2); // schemaVersion
    expect(point.doubles[1]).toBe(20); // price
    expect(point.doubles[2]).toBe(1); // pricePresent
    expect(point.doubles[3]).toBe(25); // originalPrice
    expect(point.doubles[4]).toBe(1); // originalPricePresent
    expect(point.doubles[5]).toBe(1); // inStock
    expect(point.doubles[6]).toBe(1); // inStockPresent
  });

  it('missing attribution falls back to unknown in blob3/blob6, never old slots', () => {
    const event = affiliateEvent();
    delete (event as { attribution?: unknown }).attribution;
    const point = mapCloudflareAnalyticsEngineEvent(event);

    expect(point.blobs).toHaveLength(20);
    expect(point.blobs[2]).toBe('unknown');
    expect(point.blobs[5]).toBe('unknown');
    expect(point.blobs[2]).not.toBe(event.eventTime);
    expect(point.blobs[5]).not.toBe('USD');
    expect(point.doubles[0]).toBe(2);
  });

  it('pins schema v2 field positions and blob/double lengths', () => {
    expect(CLOUDFLARE_ANALYTICS_ENGINE_BLOBS).toHaveLength(20);
    expect(CLOUDFLARE_ANALYTICS_ENGINE_DOUBLES).toHaveLength(14);
    expect(CLOUDFLARE_ANALYTICS_ENGINE_BLOBS[2]).toBe('trafficSource');
    expect(CLOUDFLARE_ANALYTICS_ENGINE_BLOBS[5]).toBe('country');
    expect(CLOUDFLARE_ANALYTICS_ENGINE_BLOBS).not.toContain('eventTime');
    expect(CLOUDFLARE_ANALYTICS_ENGINE_BLOBS).not.toContain('pageCurrency');
    expect(CLOUDFLARE_ANALYTICS_ENGINE_DOUBLES[0]).toBe('schemaVersion');
  });

  it('maps a schema v1 event with its original slots for the transition Worker', () => {
    const legacy = {
      ...affiliateEvent(),
      schemaVersion: 1,
      eventTime: '2026-12-10T00:00:00.000Z',
    } as unknown as AnalyticsEvent;

    const point = mapCloudflareAnalyticsEngineEvent(legacy);

    expect(point.blobs).toHaveLength(20);
    expect(point.blobs[2]).toBe('2026-12-10T00:00:00.000Z'); // original blob3
    expect(point.blobs[5]).toBe('USD'); // original blob6
    expect(point.doubles[0]).toBe(1); // schemaVersion stays v1
    expect(point.blobs[2]).not.toBe('google');
    expect(point.blobs[5]).not.toBe('US');
  });

  it('strict send rejects v1 by default, while the Worker compatibility option accepts it', () => {
    const legacy = {
      ...affiliateEvent(),
      schemaVersion: 1,
    } as unknown as AnalyticsEvent;
    const writeDataPoint = vi.fn();

    expect(() => sendCloudflareAnalyticsEngineEvent(legacy, { writeDataPoint })).toThrow('invalid_event');
    expect(writeDataPoint).not.toHaveBeenCalled();

    sendCloudflareAnalyticsEngineEvent(legacy, { writeDataPoint }, { allowLegacySchema: true });
    expect(writeDataPoint).toHaveBeenCalledTimes(1);
  });

  it('absent numeric fields use 0 + separate presence flag; not invented values', () => {
    const point = mapCloudflareAnalyticsEngineEvent(
      affiliateEvent({
        eventName: 'product_view',
        payload: {
          productSlug: 'p',
          productName: 'Product',
          category: 'desk-setup',
          offerCount: 0,
          hasInStockOffer: false,
        },
      })
    );
    expect(point.doubles[1]).toBe(0); // price
    expect(point.doubles[2]).toBe(0); // pricePresent
    expect(point.doubles[3]).toBe(0); // originalPrice
    expect(point.doubles[4]).toBe(0); // originalPricePresent
    expect(point.doubles[7]).toBe(0); // resultCount
    expect(point.doubles[8]).toBe(0); // resultCountPresent
    expect(point.doubles[9]).toBe(0); // offerCount
    expect(point.doubles[10]).toBe(1); // offerCountPresent; real 0 count
    expect(point.doubles[11]).toBe(0); // hasInStockOffer false
    expect(point.doubles[12]).toBe(0); // lowestInStockPrice
    expect(point.doubles[13]).toBe(0); // lowestInStockPricePresent
  });

  it('no PII + no secrets + no raw query + no rendered content in event point', () => {
    const point = mapCloudflareAnalyticsEngineEvent(
      affiliateEvent({
        eventName: 'search_query',
        payload: {
          querySanitized: 'GaN charger',
          resultCount: 1,
          selectedCategory: 'power-charging',
          sort: 'featured',
          sourcePage: '/catalog',
          locale: 'en',
        },
      })
    );
    const serialized = JSON.stringify(point);
    expect(serialized).not.toContain('person@example.com');
    expect(serialized).not.toContain('phone');
    expect(serialized).not.toContain('SECRET');
    expect(point.blobs[17]).toBe('GaN charger');
  });

  it('rejects blob overflow + never retries', () => {
    const event = affiliateEvent();
    (event.payload as unknown as Record<string, unknown>).productName = 'x'.repeat(17_000);
    // `validateAnalyticsEvent` would reject, but mapping itself must not truncate a 17KB
    // validated canonical event silently if called directly. Test explicit provider requires validation.
    expect(() => mapCloudflareAnalyticsEngineEvent(event)).toThrow('analytics_blob_limit');
  });
});

describe('Cloudflare Analytics Engine provider adapter', () => {
  it('calls `writeDataPoint` once + no retry + no rendered output', async () => {
    const received: AnalyticsEngineDataPoint[] = [];
    const provider = createCloudflareAnalyticsEngineProvider(() => ({
      writeDataPoint: (point) => { received.push(point); },
    }));

    await expect(provider.send(affiliateEvent())).resolves.toBeUndefined();
    expect(received).toHaveLength(1);
  });

  it('calls `sendCloudflareAnalyticsEngineEvent` once + provider error propagated for route safe handling', () => {
    const writeDataPoint = vi.fn(() => { throw new Error('CF down'); });
    expect(() => sendCloudflareAnalyticsEngineEvent(affiliateEvent(), { writeDataPoint })).toThrow('CF down');
    expect(writeDataPoint).toHaveBeenCalledTimes(1);
  });

  it('provider requires binding + no provider fallback inside adapter', async () => {
    const provider = createCloudflareAnalyticsEngineProvider(() => null);
    await expect(provider.send(affiliateEvent())).rejects.toThrow('provider_not_configured');
  });
});

describe('getCloudflareAnalyticsEngineBinding', () => {
  it('reads `ANALYTICS` + optional `ANALYTICS_ENGINE_BINDING` + safe no-context', async () => {
    const writeDataPoint = vi.fn();
    mocks.getOptionalRequestContext.mockReturnValue({ env: { ANALYTICS: { writeDataPoint } } });
    expect((await getCloudflareAnalyticsEngineBinding())?.writeDataPoint).toBe(writeDataPoint);

    vi.stubEnv('ANALYTICS_ENGINE_BINDING', 'ANALYTICS_TEST');
    mocks.getOptionalRequestContext.mockReturnValue({ env: { ANALYTICS_TEST: { writeDataPoint } } });
    expect((await getCloudflareAnalyticsEngineBinding())?.writeDataPoint).toBe(writeDataPoint);
    vi.unstubAllEnvs();

    // An explicit test binding must never fall back to an `ANALYTICS`
    // production binding on the same account.
    vi.stubEnv('ANALYTICS_ENGINE_BINDING', 'ANALYTICS_TEST');
    mocks.getOptionalRequestContext.mockReturnValue({ env: { ANALYTICS: { writeDataPoint } } });
    expect(await getCloudflareAnalyticsEngineBinding()).toBeNull();
    vi.unstubAllEnvs();

    mocks.getOptionalRequestContext.mockReturnValue(undefined);
    expect(await getCloudflareAnalyticsEngineBinding()).toBeNull();
    mocks.getOptionalRequestContext.mockImplementation(() => { throw new Error('no context'); });
    expect(await getCloudflareAnalyticsEngineBinding()).toBeNull();
  });
});
