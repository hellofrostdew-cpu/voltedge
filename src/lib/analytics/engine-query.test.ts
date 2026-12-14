import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AnalyticsQueryError,
  buildAnalyticsQueries,
  getAnalyticsSnapshot,
  isAnalyticsRange,
  resetAnalyticsCache,
} from './engine-query';

const ACCOUNT_ID = 'b098edcb4a8a44e1025064e27c100675';
const TOKEN = 'cf_analytics_read_token_value';

const ORIGINAL_ENV = {
  CLOUDFLARE_ACCOUNT_ID: process.env.CLOUDFLARE_ACCOUNT_ID,
  CLOUDFLARE_ANALYTICS_API_TOKEN: process.env.CLOUDFLARE_ANALYTICS_API_TOKEN,
  CLOUDFLARE_ANALYTICS_DATASET: process.env.CLOUDFLARE_ANALYTICS_DATASET,
};

function restoreEnv(key: keyof typeof ORIGINAL_ENV): void {
  const value = ORIGINAL_ENV[key];
  if (value === undefined) delete process.env[key];
  else process.env[key] = value;
}

function configure(): void {
  process.env.CLOUDFLARE_ACCOUNT_ID = ACCOUNT_ID;
  process.env.CLOUDFLARE_ANALYTICS_API_TOKEN = TOKEN;
  process.env.CLOUDFLARE_ANALYTICS_DATASET = 'voltedge_prod';
}

const TOTALS_ROWS = [
  { eventName: 'product_view', events: '8', uniqueEventIds: '8', lastSeen: '2026-12-13 19:26:20' },
  { eventName: 'affiliate_click', events: '2', uniqueEventIds: '2', lastSeen: '2026-12-13 19:26:45' },
  { eventName: 'guide_view', events: '1', uniqueEventIds: '1', lastSeen: '2026-12-13 19:23:52' },
  { eventName: 'cta_click', events: '1', uniqueEventIds: '1', lastSeen: '2026-12-13 00:16:32' },
];

const TIMELINE_ROWS = [
  { bucket: '2026-12-13 00:00:00', events: '4' },
  { bucket: '2026-12-13 19:00:00', events: '8' },
];

const AFFILIATE_ROWS = [
  {
    productSlug: 'ugreen-160w',
    store: 'AliExpress US Direct',
    network: 'aliexpress',
    placement: 'product-main',
    clickref: 've_ugreen',
    clicks: '2',
    lastSeen: '2026-12-13 19:22:55',
  },
];

const PRODUCT_ROWS = [
  { productSlug: 'ugreen-160w', views: '5', lastSeen: '2026-12-13 19:26:20' },
  { productSlug: 'hagibis', views: '3', lastSeen: '2026-12-13 19:26:30' },
];

const SEARCH_ROWS = [
  { query: 'gan charger', eventName: 'search_query', count: '3' },
  { query: 'zzz test query', eventName: 'search_no_results', count: '1' },
];

const GUIDE_ROWS = [
  { path: '/guides/best-100w-macbook-charger', views: '1', lastSeen: '2026-12-13 19:23:52' },
];

const COUNTRY_ROWS = [
  { country: 'US', events: '6' },
  { country: 'unknown', events: '2' },
];

const SOURCE_ROWS = [
  { source: 'google', events: '5' },
  { source: 'direct', events: '4' },
  { source: 'unknown', events: '2' },
];

const PREVIOUS_TOTALS_ROWS = [
  { eventName: 'product_view', events: '5', uniqueEventIds: '5', lastSeen: '2026-12-12 18:00:00' },
  { eventName: 'affiliate_click', events: '1', uniqueEventIds: '1', lastSeen: '2026-12-12 17:00:00' },
  { eventName: 'guide_view', events: '2', uniqueEventIds: '2', lastSeen: '2026-12-12 16:00:00' },
  { eventName: 'cta_click', events: '1', uniqueEventIds: '1', lastSeen: '2026-12-12 15:00:00' },
];

function rowsFor(sql: string): unknown[] {
  if (sql.includes('GROUP BY eventName')) {
    return sql.includes('timestamp < NOW()') ? PREVIOUS_TOTALS_ROWS : TOTALS_ROWS;
  }
  if (sql.includes('toStartOfInterval')) return TIMELINE_ROWS;
  if (sql.includes("blob1 = 'affiliate_click'")) return AFFILIATE_ROWS;
  if (sql.includes("blob1 = 'product_view'")) return PRODUCT_ROWS;
  if (sql.includes("'search_no_results'")) return SEARCH_ROWS;
  if (sql.includes("blob1 = 'guide_view'")) return GUIDE_ROWS;
  if (sql.includes('GROUP BY country')) return COUNTRY_ROWS;
  if (sql.includes('GROUP BY source')) return SOURCE_ROWS;
  throw new Error(`Unexpected analytics query: ${sql}`);
}

type Failure = { match: string; status: number } | { match: string; reject: Error };

function installFetch(failure?: Failure) {
  const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
    const sql = String(init?.body ?? '');
    if (failure?.match && sql.includes(failure.match)) {
      if ('reject' in failure) throw failure.reject;
      return new Response('provider error', { status: failure.status });
    }
    return new Response(JSON.stringify({ data: rowsFor(sql) }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

beforeEach(() => {
  configure();
  resetAnalyticsCache();
});

afterEach(() => {
  vi.unstubAllGlobals();
  resetAnalyticsCache();
  restoreEnv('CLOUDFLARE_ACCOUNT_ID');
  restoreEnv('CLOUDFLARE_ANALYTICS_API_TOKEN');
  restoreEnv('CLOUDFLARE_ANALYTICS_DATASET');
});

describe('analytics range + query builder', () => {
  it('accepts only the whitelisted ranges', () => {
    expect(isAnalyticsRange('24h')).toBe(true);
    expect(isAnalyticsRange('7d')).toBe(true);
    expect(isAnalyticsRange('30d')).toBe(true);
    expect(isAnalyticsRange('90d')).toBe(false);
    expect(isAnalyticsRange(null)).toBe(false);
  });

  it('builds read-only SQL for the requested window and bucket', () => {
    const queries = buildAnalyticsQueries('voltedge_prod', '24h');

    expect(queries.totals).toContain('FROM voltedge_prod');
    expect(queries.totals).toContain("INTERVAL '24' HOUR");
    expect(queries.previousTotals).toContain("INTERVAL '48' HOUR");
    expect(queries.previousTotals).toContain("timestamp < NOW() - INTERVAL '24' HOUR");
    expect(queries.timeline).toContain("INTERVAL '1' HOUR");
    expect(queries.affiliateClicks).toContain("blob1 = 'affiliate_click'");
    expect(queries.topCountries).toContain("if(double1 = 2, blob6, 'unknown') AS country");
    expect(queries.topCountries).toContain("INTERVAL '24' HOUR");
    expect(queries.trafficSources).toContain("if(double1 = 2, blob3, 'unknown') AS source");
    expect(queries.trafficSources).toContain("INTERVAL '24' HOUR");

    const daily = buildAnalyticsQueries('voltedge_prod', '7d');
    expect(daily.totals).toContain("INTERVAL '7' DAY");
    expect(daily.previousTotals).toContain("INTERVAL '14' DAY");
    expect(daily.timeline).toContain("INTERVAL '1' DAY");

    for (const sql of Object.values(queries)) {
      expect(sql).not.toMatch(/\b(INSERT|UPDATE|DELETE|DROP|TRUNCATE|ALTER|CREATE)\b/i);
    }
  });

  it('rejects an invalid dataset name', () => {
    expect(() => buildAnalyticsQueries('voltedge_prod; DROP TABLE x', '24h')).toThrow(
      AnalyticsQueryError
    );
  });
});

describe('getAnalyticsSnapshot', () => {
  it('returns configured:false without calling Cloudflare when the token is missing', async () => {
    delete process.env.CLOUDFLARE_ANALYTICS_API_TOKEN;
    const fetchMock = installFetch();

    const snapshot = await getAnalyticsSnapshot('24h');

    expect(snapshot.configured).toBe(false);
    expect(snapshot.totals.events).toBe(0);
    expect(snapshot.byEvent).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('maps the Analytics Engine rows into the dashboard snapshot', async () => {
    const fetchMock = installFetch();

    const snapshot = await getAnalyticsSnapshot('24h');

    expect(snapshot.configured).toBe(true);
    expect(snapshot.partial).toBe(false);
    expect(snapshot.totals).toEqual({
      events: 12,
      uniqueEventIds: 12,
      affiliateClicks: 2,
      productViews: 8,
      guideViews: 1,
      ctaClicks: 1,
      searchQueries: 3,
      noResultSearches: 1,
    });
    expect(snapshot.lastEventAt).toBe('2026-12-13T19:26:45.000Z');

    expect(snapshot.previousTotals).toEqual({
      events: 9,
      uniqueEventIds: 9,
      affiliateClicks: 1,
      productViews: 5,
      guideViews: 2,
      ctaClicks: 1,
      searchQueries: 0,
      noResultSearches: 0,
    });

    expect(snapshot.timeline).toEqual([
      { bucket: '2026-12-13T00:00:00.000Z', count: 4 },
      { bucket: '2026-12-13T19:00:00.000Z', count: 8 },
    ]);

    expect(snapshot.affiliateClicks).toHaveLength(1);
    expect(snapshot.affiliateClicks[0]).toMatchObject({
      productSlug: 'ugreen-160w',
      store: 'AliExpress US Direct',
      clicks: 2,
      lastSeen: '2026-12-13T19:22:55.000Z',
    });

    expect(snapshot.topStores).toEqual([{ store: 'AliExpress US Direct', clicks: 2 }]);
    expect(snapshot.topProducts[0]).toMatchObject({
      productSlug: 'ugreen-160w',
      views: 5,
      clicks: 2,
    });
    expect(snapshot.searches.top).toEqual([{ query: 'gan charger', count: 3 }]);
    expect(snapshot.searches.noResults).toEqual([{ query: 'zzz test query', count: 1 }]);
    expect(snapshot.guides[0]).toMatchObject({
      path: '/guides/best-100w-macbook-charger',
      views: 1,
    });
    expect(snapshot.topCountries).toEqual([
      { country: 'US', events: 6 },
      { country: 'unknown', events: 2 },
    ]);
    expect(snapshot.trafficSources).toEqual([
      { source: 'google', events: 5 },
      { source: 'direct', events: 4 },
      { source: 'unknown', events: 2 },
    ]);

    expect(fetchMock).toHaveBeenCalledTimes(9);
    const headers = (fetchMock.mock.calls[0][1] as RequestInit).headers as Record<string, string>;
    expect(headers.Authorization).toBe(`Bearer ${TOKEN}`);
    expect((fetchMock.mock.calls[0][1] as RequestInit).body).toContain('FROM voltedge_prod');

    // The read token must never leak into anything rendered to the client.
    expect(JSON.stringify(snapshot)).not.toContain(TOKEN);
  });

  it('keeps partial data when one optional query fails', async () => {
    installFetch({ match: "blob1 = 'affiliate_click'", status: 500 });

    const snapshot = await getAnalyticsSnapshot('24h');

    expect(snapshot.partial).toBe(true);
    expect(snapshot.affiliateClicks).toEqual([]);
    expect(snapshot.totals.affiliateClicks).toBe(2);
  });

  it('drops the comparison window when only previousTotals fails', async () => {
    installFetch({ match: 'timestamp < NOW()', status: 500 });

    const snapshot = await getAnalyticsSnapshot('24h');

    expect(snapshot.partial).toBe(true);
    expect(snapshot.previousTotals).toBeNull();
    expect(snapshot.totals.events).toBe(12);
    expect(snapshot.affiliateClicks).toHaveLength(1);
  });

  it('surfaces an auth failure without echoing the provider response', async () => {
    installFetch({ match: 'GROUP BY eventName', status: 403 });

    await expect(getAnalyticsSnapshot('24h')).rejects.toMatchObject({
      name: 'AnalyticsQueryError',
      code: 'auth_failed',
    });
  });

  it('maps an aborted request to a timeout error', async () => {
    const aborted = Object.assign(new Error('This operation was aborted'), { name: 'AbortError' });
    installFetch({ match: 'GROUP BY eventName', reject: aborted });

    await expect(getAnalyticsSnapshot('24h')).rejects.toMatchObject({ code: 'timeout' });
  });

  it('caches snapshots for 60 seconds unless refresh is requested', async () => {
    const fetchMock = installFetch();

    await getAnalyticsSnapshot('24h');
    await getAnalyticsSnapshot('24h');
    expect(fetchMock).toHaveBeenCalledTimes(9);

    await getAnalyticsSnapshot('24h', { refresh: true });
    expect(fetchMock).toHaveBeenCalledTimes(18);
  });
});
