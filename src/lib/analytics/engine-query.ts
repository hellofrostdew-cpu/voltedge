/**
 * Server-only reader for the Cloudflare Analytics Engine SQL API.
 *
 * The API token is read from the server environment and is never returned to a
 * client component. All SQL is built from fixed templates + a validated dataset
 * name + a whitelisted range — no request input is ever interpolated.
 */

import {
  AnalyticsQueryError,
  isAnalyticsRange,
  type AnalyticsAffiliateRow,
  type AnalyticsCountryRow,
  type AnalyticsEventTotal,
  type AnalyticsGuideRow,
  type AnalyticsProductRow,
  type AnalyticsRange,
  type AnalyticsSnapshot,
  type AnalyticsStoreRow,
  type AnalyticsTimelinePoint,
  type AnalyticsTotals,
  type AnalyticsTrafficSourceRow,
} from './engine-types';

export * from './engine-types';

const DEFAULT_DATASET = 'voltedge_prod';
const SQL_TIMEOUT_MS = 4_000;
const CACHE_TTL_MS = 60_000;

const ACCOUNT_ID_RE = /^[a-f0-9]{32}$/i;
const DATASET_RE = /^[a-z][a-z0-9_]{0,63}$/;

const RANGE_WINDOW: Record<
  AnalyticsRange,
  {
    amount: number;
    unit: 'HOUR' | 'DAY';
    bucketUnit: 'HOUR' | 'DAY';
    previous: { start: number; end: number };
  }
> = {
  '24h': { amount: 24, unit: 'HOUR', bucketUnit: 'HOUR', previous: { start: 48, end: 24 } },
  '7d': { amount: 7, unit: 'DAY', bucketUnit: 'DAY', previous: { start: 14, end: 7 } },
  '30d': { amount: 30, unit: 'DAY', bucketUnit: 'DAY', previous: { start: 60, end: 30 } },
};

export type AnalyticsQueryKey =
  | 'totals'
  | 'previousTotals'
  | 'timeline'
  | 'affiliateClicks'
  | 'productViews'
  | 'searches'
  | 'guides'
  | 'topCountries'
  | 'trafficSources';

export function buildAnalyticsQueries(
  dataset: string,
  range: AnalyticsRange
): Record<AnalyticsQueryKey, string> {
  if (!DATASET_RE.test(dataset)) {
    throw new AnalyticsQueryError('not_configured', 'Invalid analytics dataset name.');
  }

  const { amount, unit, bucketUnit, previous } = RANGE_WINDOW[range];
  const window = `timestamp >= NOW() - INTERVAL '${amount}' ${unit}`;
  const previousWindow = `timestamp >= NOW() - INTERVAL '${previous.start}' ${unit} AND timestamp < NOW() - INTERVAL '${previous.end}' ${unit}`;

  return {
    totals: `SELECT blob1 AS eventName,
       sum(_sample_interval) AS events,
       count(DISTINCT blob2) AS uniqueEventIds,
       max(timestamp) AS lastSeen
FROM ${dataset}
WHERE ${window}
GROUP BY eventName
ORDER BY events DESC`,

    previousTotals: `SELECT blob1 AS eventName,
       sum(_sample_interval) AS events,
       count(DISTINCT blob2) AS uniqueEventIds,
       max(timestamp) AS lastSeen
FROM ${dataset}
WHERE ${previousWindow}
GROUP BY eventName
ORDER BY events DESC`,

    timeline: `SELECT toStartOfInterval(timestamp, INTERVAL '1' ${bucketUnit}) AS bucket,
       sum(_sample_interval) AS events
FROM ${dataset}
WHERE ${window}
GROUP BY bucket
ORDER BY bucket ASC`,

    affiliateClicks: `SELECT blob12 AS productSlug,
       blob17 AS store,
       blob16 AS network,
       blob14 AS placement,
       blob15 AS clickref,
       sum(_sample_interval) AS clicks,
       max(timestamp) AS lastSeen
FROM ${dataset}
WHERE blob1 = 'affiliate_click' AND ${window}
GROUP BY productSlug, store, network, placement, clickref
ORDER BY clicks DESC
LIMIT 50`,

    productViews: `SELECT blob12 AS productSlug,
       sum(_sample_interval) AS views,
       max(timestamp) AS lastSeen
FROM ${dataset}
WHERE blob1 = 'product_view' AND ${window}
GROUP BY productSlug
ORDER BY views DESC
LIMIT 20`,

    searches: `SELECT blob18 AS query,
       blob1 AS eventName,
       sum(_sample_interval) AS count
FROM ${dataset}
WHERE blob1 IN ('search_query', 'search_no_results') AND ${window}
GROUP BY query, eventName
ORDER BY count DESC
LIMIT 50`,

    guides: `SELECT blob4 AS path,
       sum(_sample_interval) AS views,
       max(timestamp) AS lastSeen
FROM ${dataset}
WHERE blob1 = 'guide_view' AND ${window}
GROUP BY path
ORDER BY views DESC
LIMIT 20`,

    // Schema v2 only (`double1 = 2`). Old rows stored eventTime in blob3 and
    // pageCurrency (`USD`) in blob6, so those values must never be read as a
    // traffic source or country; they collapse to `unknown`.
    topCountries: `SELECT if(double1 = 2, blob6, 'unknown') AS country,
       sum(_sample_interval) AS events
FROM ${dataset}
WHERE ${window}
GROUP BY country
ORDER BY events DESC
LIMIT 10`,

    trafficSources: `SELECT if(double1 = 2, blob3, 'unknown') AS source,
       sum(_sample_interval) AS events
FROM ${dataset}
WHERE ${window}
GROUP BY source
ORDER BY events DESC`,
  };
}

interface EngineConfig {
  accountId: string;
  token: string;
  dataset: string;
  endpoint: string;
}

function readConfig(): EngineConfig | null {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
  const token = process.env.CLOUDFLARE_ANALYTICS_API_TOKEN?.trim();
  if (!accountId || !token || !ACCOUNT_ID_RE.test(accountId)) return null;

  const configuredDataset = process.env.CLOUDFLARE_ANALYTICS_DATASET?.trim();
  const dataset =
    configuredDataset && DATASET_RE.test(configuredDataset) ? configuredDataset : DEFAULT_DATASET;

  return {
    accountId,
    token,
    dataset,
    endpoint: `https://api.cloudflare.com/client/v4/accounts/${accountId}/analytics_engine/sql`,
  };
}

type AnalyticsRow = Record<string, unknown>;

async function runQuery(sql: string, config: EngineConfig): Promise<AnalyticsRow[]> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), SQL_TIMEOUT_MS);

  let response: Response;
  try {
    response = await fetch(config.endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.token}`,
        'Content-Type': 'text/plain',
      },
      body: sql,
      cache: 'no-store',
      signal: controller.signal,
    });
  } catch (error) {
    if (controller.signal.aborted || (error instanceof Error && error.name === 'AbortError')) {
      throw new AnalyticsQueryError('timeout', 'Cloudflare analytics request timed out.');
    }
    throw new AnalyticsQueryError('provider_error', 'Cloudflare analytics is unavailable.');
  } finally {
    clearTimeout(timeout);
  }

  if (!response.ok) {
    // Never echo the provider response: it may contain SQL or account details.
    if (response.status === 401 || response.status === 403) {
      throw new AnalyticsQueryError(
        'auth_failed',
        'Cloudflare rejected the analytics token. Check CLOUDFLARE_ANALYTICS_API_TOKEN.'
      );
    }
    throw new AnalyticsQueryError('provider_error', 'Cloudflare analytics returned an error.');
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new AnalyticsQueryError('provider_error', 'Cloudflare analytics returned invalid JSON.');
  }

  const data = (payload as { data?: unknown } | null)?.data;
  if (!Array.isArray(data)) {
    throw new AnalyticsQueryError('provider_error', 'Cloudflare analytics returned no data.');
  }

  return data.filter(
    (row): row is AnalyticsRow => Boolean(row) && typeof row === 'object' && !Array.isArray(row)
  );
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function asNumber(value: unknown): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function asUtcIso(value: unknown): string | null {
  const raw = asString(value).trim();
  if (!raw) return null;
  // Analytics Engine returns `YYYY-MM-DD HH:MM:SS` in UTC.
  const candidate = raw.includes(' ') ? `${raw.replace(' ', 'T')}Z` : raw;
  const date = new Date(candidate);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function maxIso(values: Array<string | null>): string | null {
  let latest: string | null = null;
  let latestTime = 0;
  for (const value of values) {
    if (!value) continue;
    const time = new Date(value).getTime();
    if (Number.isFinite(time) && time > latestTime) {
      latest = value;
      latestTime = time;
    }
  }
  return latest;
}

function totalsFromEventRows(rows: AnalyticsRow[]): AnalyticsTotals {
  const byEvent = rows.map((row) => ({
    eventName: asString(row.eventName) || 'unknown',
    count: asNumber(row.events),
  }));
  const countFor = (name: string) => byEvent.find((row) => row.eventName === name)?.count ?? 0;

  return {
    events: byEvent.reduce((sum, row) => sum + row.count, 0),
    uniqueEventIds: rows.reduce((sum, row) => sum + asNumber(row.uniqueEventIds), 0),
    affiliateClicks: countFor('affiliate_click'),
    productViews: countFor('product_view'),
    guideViews: countFor('guide_view'),
    ctaClicks: countFor('cta_click'),
    searchQueries: countFor('search_query'),
    noResultSearches: countFor('search_no_results'),
  };
}

const cache = new Map<AnalyticsRange, { expiresAt: number; snapshot: AnalyticsSnapshot }>();

/** Test helper: drop the 60-second snapshot cache. */
export function resetAnalyticsCache(): void {
  cache.clear();
}

export function emptyAnalyticsSnapshot(
  range: AnalyticsRange,
  configured: boolean
): AnalyticsSnapshot {
  return {
    configured,
    range,
    generatedAt: new Date().toISOString(),
    partial: false,
    totals: {
      events: 0,
      uniqueEventIds: 0,
      affiliateClicks: 0,
      productViews: 0,
      guideViews: 0,
      ctaClicks: 0,
      searchQueries: 0,
      noResultSearches: 0,
    },
    previousTotals: null,
    lastEventAt: null,
    byEvent: [],
    timeline: [],
    affiliateClicks: [],
    topProducts: [],
    topStores: [],
    searches: { top: [], noResults: [] },
    guides: [],
    topCountries: [],
    trafficSources: [],
  };
}

export interface GetAnalyticsSnapshotOptions {
  /** Bypass the 60-second cache (used by the admin refresh button). */
  refresh?: boolean;
}

/**
 * Reads one snapshot for the admin dashboard.
 *
 * Returns `configured: false` instead of throwing when the read-only token is
 * not set yet, so the admin page can show setup instructions.
 */
export async function getAnalyticsSnapshot(
  range: AnalyticsRange,
  options: GetAnalyticsSnapshotOptions = {}
): Promise<AnalyticsSnapshot> {
  if (!isAnalyticsRange(range)) {
    throw new AnalyticsQueryError('provider_error', 'Invalid analytics range.');
  }

  const config = readConfig();
  if (!config) return emptyAnalyticsSnapshot(range, false);

  if (!options.refresh) {
    const cached = cache.get(range);
    if (cached && cached.expiresAt > Date.now()) return cached.snapshot;
  }

  const queries = buildAnalyticsQueries(config.dataset, range);
  const [
    totalsResult,
    previousTotalsResult,
    timelineResult,
    affiliateResult,
    productsResult,
    searchesResult,
    guidesResult,
    countriesResult,
    sourcesResult,
  ] = await Promise.allSettled([
    runQuery(queries.totals, config),
    runQuery(queries.previousTotals, config),
    runQuery(queries.timeline, config),
    runQuery(queries.affiliateClicks, config),
    runQuery(queries.productViews, config),
    runQuery(queries.searches, config),
    runQuery(queries.guides, config),
    runQuery(queries.topCountries, config),
    runQuery(queries.trafficSources, config),
  ]);

  // Without the event totals there is nothing meaningful to render.
  if (totalsResult.status === 'rejected') throw totalsResult.reason;

  const partial = [
    previousTotalsResult,
    timelineResult,
    affiliateResult,
    productsResult,
    searchesResult,
    guidesResult,
    countriesResult,
    sourcesResult,
  ].some((result) => result.status === 'rejected');

  const previousTotals: AnalyticsTotals | null =
    previousTotalsResult.status === 'fulfilled'
      ? totalsFromEventRows(previousTotalsResult.value)
      : null;

  const byEvent: AnalyticsEventTotal[] = totalsResult.value
    .map((row) => ({
      eventName: asString(row.eventName) || 'unknown',
      count: asNumber(row.events),
      lastSeen: asUtcIso(row.lastSeen),
    }))
    .sort((a, b) => b.count - a.count);

  const totals: AnalyticsTotals = {
    events: byEvent.reduce((sum, row) => sum + row.count, 0),
    uniqueEventIds: totalsResult.value.reduce((sum, row) => sum + asNumber(row.uniqueEventIds), 0),
    affiliateClicks: byEvent.find((row) => row.eventName === 'affiliate_click')?.count ?? 0,
    productViews: byEvent.find((row) => row.eventName === 'product_view')?.count ?? 0,
    guideViews: byEvent.find((row) => row.eventName === 'guide_view')?.count ?? 0,
    ctaClicks: byEvent.find((row) => row.eventName === 'cta_click')?.count ?? 0,
    searchQueries: 0,
    noResultSearches: 0,
  };

  const timeline: AnalyticsTimelinePoint[] =
    timelineResult.status === 'fulfilled'
      ? timelineResult.value
          .map((row) => ({
            bucket: asUtcIso(row.bucket) ?? '',
            count: asNumber(row.events),
          }))
          .filter((point) => Boolean(point.bucket))
      : [];

  const affiliateClicks: AnalyticsAffiliateRow[] =
    affiliateResult.status === 'fulfilled'
      ? affiliateResult.value
          .map((row) => ({
            productSlug: asString(row.productSlug),
            store: asString(row.store),
            network: asString(row.network),
            placement: asString(row.placement),
            clickref: asString(row.clickref),
            clicks: asNumber(row.clicks),
            lastSeen: asUtcIso(row.lastSeen),
          }))
          .filter((row) => Boolean(row.productSlug))
      : [];

  const storeTotals = new Map<string, number>();
  for (const row of affiliateClicks) {
    if (!row.store) continue;
    storeTotals.set(row.store, (storeTotals.get(row.store) ?? 0) + row.clicks);
  }
  const topStores: AnalyticsStoreRow[] = [...storeTotals.entries()]
    .map(([store, clicks]) => ({ store, clicks }))
    .sort((a, b) => b.clicks - a.clicks)
    .slice(0, 10);

  const clicksBySlug = new Map<string, number>();
  for (const row of affiliateClicks) {
    clicksBySlug.set(row.productSlug, (clicksBySlug.get(row.productSlug) ?? 0) + row.clicks);
  }

  const topProducts: AnalyticsProductRow[] =
    productsResult.status === 'fulfilled'
      ? productsResult.value
          .map((row) => {
            const productSlug = asString(row.productSlug);
            return {
              productSlug,
              views: asNumber(row.views),
              clicks: clicksBySlug.get(productSlug) ?? 0,
              lastSeen: asUtcIso(row.lastSeen),
            };
          })
          .filter((row) => Boolean(row.productSlug))
      : [];

  const searches: AnalyticsSnapshot['searches'] = { top: [], noResults: [] };
  if (searchesResult.status === 'fulfilled') {
    for (const row of searchesResult.value) {
      const query = asString(row.query).trim();
      if (!query) continue;
      const entry = { query, count: asNumber(row.count) };
      if (asString(row.eventName) === 'search_no_results') searches.noResults.push(entry);
      else searches.top.push(entry);
    }
  }

  totals.searchQueries = searches.top.reduce((sum, row) => sum + row.count, 0);
  totals.noResultSearches = searches.noResults.reduce((sum, row) => sum + row.count, 0);

  const guides: AnalyticsGuideRow[] =
    guidesResult.status === 'fulfilled'
      ? guidesResult.value
          .map((row) => ({
            path: asString(row.path),
            views: asNumber(row.views),
            lastSeen: asUtcIso(row.lastSeen),
          }))
          .filter((row) => Boolean(row.path))
      : [];

  const topCountries: AnalyticsCountryRow[] =
    countriesResult.status === 'fulfilled'
      ? countriesResult.value
          .map((row) => ({
            country: asString(row.country) || 'unknown',
            events: asNumber(row.events),
          }))
          .filter((row) => row.events > 0)
      : [];

  const trafficSources: AnalyticsTrafficSourceRow[] =
    sourcesResult.status === 'fulfilled'
      ? sourcesResult.value
          .map((row) => ({
            source: asString(row.source) || 'unknown',
            events: asNumber(row.events),
          }))
          .filter((row) => row.events > 0)
      : [];

  const snapshot: AnalyticsSnapshot = {
    configured: true,
    range,
    generatedAt: new Date().toISOString(),
    partial,
    totals,
    previousTotals,
    lastEventAt: maxIso(byEvent.map((row) => row.lastSeen)),
    byEvent,
    timeline,
    affiliateClicks,
    topProducts,
    topStores,
    searches,
    guides,
    topCountries,
    trafficSources,
  };

  cache.set(range, { expiresAt: Date.now() + CACHE_TTL_MS, snapshot });
  return snapshot;
}
