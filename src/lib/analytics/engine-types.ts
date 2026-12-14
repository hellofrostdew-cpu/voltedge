/**
 * Shared, client-safe types and constants for the admin analytics dashboard.
 * Nothing here reads environment variables or performs I/O, so it is safe to
 * import from Client Components.
 */

export const ANALYTICS_RANGES = ['24h', '7d', '30d'] as const;
export type AnalyticsRange = (typeof ANALYTICS_RANGES)[number];

export const DEFAULT_ANALYTICS_RANGE: AnalyticsRange = '24h';

export function isAnalyticsRange(value: unknown): value is AnalyticsRange {
  return typeof value === 'string' && (ANALYTICS_RANGES as readonly string[]).includes(value);
}

export type AnalyticsQueryErrorCode = 'not_configured' | 'auth_failed' | 'timeout' | 'provider_error';

export class AnalyticsQueryError extends Error {
  readonly code: AnalyticsQueryErrorCode;

  constructor(code: AnalyticsQueryErrorCode, message: string) {
    super(message);
    this.name = 'AnalyticsQueryError';
    this.code = code;
  }
}

export interface AnalyticsTotals {
  events: number;
  uniqueEventIds: number;
  affiliateClicks: number;
  productViews: number;
  guideViews: number;
  ctaClicks: number;
  searchQueries: number;
  noResultSearches: number;
}

export interface AnalyticsEventTotal {
  eventName: string;
  count: number;
  lastSeen: string | null;
}

export interface AnalyticsTimelinePoint {
  bucket: string;
  count: number;
}

export interface AnalyticsAffiliateRow {
  productSlug: string;
  store: string;
  network: string;
  placement: string;
  clickref: string;
  clicks: number;
  lastSeen: string | null;
}

export interface AnalyticsProductRow {
  productSlug: string;
  views: number;
  clicks: number;
  lastSeen: string | null;
}

export interface AnalyticsStoreRow {
  store: string;
  clicks: number;
}

export interface AnalyticsSearchRow {
  query: string;
  count: number;
}

export interface AnalyticsGuideRow {
  path: string;
  views: number;
  lastSeen: string | null;
}

export interface AnalyticsCountryRow {
  country: string;
  events: number;
}

export interface AnalyticsTrafficSourceRow {
  source: string;
  events: number;
}

export interface AnalyticsSnapshot {
  configured: boolean;
  range: AnalyticsRange;
  generatedAt: string;
  partial: boolean;
  totals: AnalyticsTotals;
  /** Same aggregates for the immediately preceding window; null when unavailable. */
  previousTotals: AnalyticsTotals | null;
  lastEventAt: string | null;
  byEvent: AnalyticsEventTotal[];
  timeline: AnalyticsTimelinePoint[];
  affiliateClicks: AnalyticsAffiliateRow[];
  topProducts: AnalyticsProductRow[];
  topStores: AnalyticsStoreRow[];
  searches: {
    top: AnalyticsSearchRow[];
    noResults: AnalyticsSearchRow[];
  };
  guides: AnalyticsGuideRow[];
  topCountries: AnalyticsCountryRow[];
  trafficSources: AnalyticsTrafficSourceRow[];
}
