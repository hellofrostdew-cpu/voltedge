import { sanitizeAnalyticsEvent, validateAnalyticsEvent } from '../track-event';
import type { AnalyticsEvent, AnalyticsEventName } from '../types';

/**
 * Pure Analytics Engine schema + mapping. No Cloudflare Pages runtime import, so
 * the isolated ingest Worker can reuse the exact same 20/14/1 contract without
 * bundling `@cloudflare/next-on-pages`.
 */

/**
 * Temporary transition type: the Ingest Worker accepts schema v1 events while
 * Pages is still on v1 or building. v2 remains the only version the client and
 * `/api/analytics` write. Remove the v1 path once the transition is complete.
 */
export type LegacyAnalyticsEvent = Omit<AnalyticsEvent, 'schemaVersion'> & { schemaVersion: 1 };
export type AnalyticsEngineSourceEvent = AnalyticsEvent | LegacyAnalyticsEvent;

export interface SendCloudflareAnalyticsEngineEventOptions {
  /**
   * Temporary ingestion-transition switch. The Ingest Worker sets this so v1
   * events are still written with their original mapping (`double1 = 1`) during
   * the v2 rollout. Pages keeps the default strict v2 behaviour.
   */
  allowLegacySchema?: boolean;
}

/** Cloudflare Workers Analytics Engine `writeDataPoint` binding. */
export interface AnalyticsEngineBinding {
  writeDataPoint(dataPoint: AnalyticsEngineDataPoint): void;
}

export interface AnalyticsEngineDataPoint {
  /** Consistent ordered schema. No PII, secrets, raw query, or rendered content. */
  blobs: string[];
  /** Consistent ordered numeric schema. Absent values use 0 + separate presence flag. */
  doubles: number[];
  /** Required single sampling key. */
  indexes: [string];
}

/* Consistent blob positions (SQL: blob1, blob2, ...). */
export const CLOUDFLARE_ANALYTICS_ENGINE_BLOBS = [
  'eventName',
  'eventId',
  'trafficSource',
  'pagePath',
  'pageLocale',
  'country',
  'pageViewport',
  'sourcePageType',
  'sourceProductSlug',
  'sourceGuideSlug',
  'sourcePlacement',
  'productSlug',
  'productCategory',
  'placement',
  'clickref',
  'network',
  'offerStoreName',
  'querySanitized',
  'payloadJson',
  'canonicalPath',
] as const;

/* Consistent numeric positions (SQL: double1, double2, ...). */
export const CLOUDFLARE_ANALYTICS_ENGINE_DOUBLES = [
  'schemaVersion',
  'price',
  'pricePresent',
  'originalPrice',
  'originalPricePresent',
  'inStock',
  'inStockPresent',
  'resultCount',
  'resultCountPresent',
  'offerCount',
  'offerCountPresent',
  'hasInStockOffer',
  'lowestInStockPrice',
  'lowestInStockPricePresent',
] as const;

const MAX_BLOB_BYTES = 16 * 1024;
const MAX_INDEX_BYTES = 96;

function safeString(value: unknown, max = 300): string {
  return typeof value === 'string' ? value.slice(0, max) : '';
}

function safeNumber(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function safeCount(value: unknown): number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : 0;
}

function safeIndex(eventName: AnalyticsEventName): string {
  return safeString(eventName, MAX_INDEX_BYTES) || 'unknown';
}

function byteLength(value: string): number {
  return new TextEncoder().encode(value).byteLength;
}

function sourceValue(source: AnalyticsEvent['source'], key: 'sourcePageType' | 'sourceProductSlug' | 'sourceGuideSlug' | 'sourcePlacement'): string {
  return safeString(source?.[key]);
}

function payloadString(event: AnalyticsEngineSourceEvent, key: string): string {
  const payload = event.payload as unknown as Record<string, unknown>;
  return safeString(payload[key]);
}

function payloadNumber(event: AnalyticsEngineSourceEvent, key: string): { value: number; present: number } {
  const payload = event.payload as unknown as Record<string, unknown>;
  const value = payload[key];
  const present = typeof value === 'number' && Number.isFinite(value) ? 1 : 0;
  return { value: present ? safeNumber(value) : 0, present };
}

function payloadCount(event: AnalyticsEngineSourceEvent, key: string): { value: number; present: number } {
  const payload = event.payload as unknown as Record<string, unknown>;
  const value = payload[key];
  const present = typeof value === 'number' && Number.isInteger(value) && value >= 0 ? 1 : 0;
  return { value: present ? safeCount(value) : 0, present };
}

function payloadBoolean(event: AnalyticsEngineSourceEvent, key: string): { value: number; present: number } {
  const payload = event.payload as unknown as Record<string, unknown>;
  const value = payload[key];
  return typeof value === 'boolean' ? { value: value ? 1 : 0, present: 1 } : { value: 0, present: 0 };
}

/**
 * Maps canonical validated event → stable Analytics Engine schema.
 * `payloadJson` contains only already-validated event-specific fields.
 */
export function mapCloudflareAnalyticsEngineEvent(event: AnalyticsEngineSourceEvent): AnalyticsEngineDataPoint {
  const price = payloadNumber(event, 'price');
  const originalPrice = payloadNumber(event, 'originalPrice');
  const inStock = payloadBoolean(event, 'inStock');
  const resultCount = payloadCount(event, 'resultCount');
  const offerCount = payloadCount(event, 'offerCount');
  const hasInStockOffer = payloadBoolean(event, 'hasInStockOffer');
  const lowestInStockPrice = payloadNumber(event, 'lowestInStockPrice');

  // `payloadJson` duplicates event payload in a queryable blob. We keep core
  // fields in separate blobs and reject total blob size overflow; nothing raw.
  const payloadJson = JSON.stringify(event.payload ?? {});

  // Schema v1 rows keep their original slot meanings. v2 reuses blob3 for the
  // closed traffic-source category and blob6 for the coarse country. Old rows
  // stay `double1 = 1`, so dashboard/SQL readers treat them as `unknown`.
  const legacy = event.schemaVersion === 1;

  const blobs = [
    event.eventName,
    event.eventId,
    legacy ? safeString(event.eventTime) : (event.attribution?.trafficSource ?? 'unknown'),
    safeString(event.page.path),
    safeString(event.page.locale),
    legacy ? event.page.currency : (event.attribution?.country ?? 'unknown'),
    safeString(event.page.viewport),
    sourceValue(event.source, 'sourcePageType'),
    sourceValue(event.source, 'sourceProductSlug'),
    sourceValue(event.source, 'sourceGuideSlug'),
    sourceValue(event.source, 'sourcePlacement'),
    payloadString(event, 'productSlug'),
    payloadString(event, 'category'),
    payloadString(event, 'placement'),
    payloadString(event, 'clickref'),
    payloadString(event, 'network'),
    payloadString(event, 'offerStoreName'),
    payloadString(event, 'querySanitized'),
    payloadJson,
    safeString(event.page.canonicalPath),
  ].map((value) => (typeof value === 'string' ? value : ''));

  const totalBlobBytes = blobs.reduce((total, value) => total + byteLength(value), 0);
  if (totalBlobBytes > MAX_BLOB_BYTES) throw new Error('analytics_blob_limit');

  return {
    blobs,
    doubles: [
      event.schemaVersion,
      price.value,
      price.present,
      originalPrice.value,
      originalPrice.present,
      inStock.value,
      inStock.present,
      resultCount.value,
      resultCount.present,
      offerCount.value,
      offerCount.present,
      hasInStockOffer.value,
      lowestInStockPrice.value,
      lowestInStockPrice.present,
    ].map((value) => safeNumber(value)),
    indexes: [safeIndex(event.eventName)],
  };
}

export function sendCloudflareAnalyticsEngineEvent(
  event: AnalyticsEngineSourceEvent,
  binding: AnalyticsEngineBinding,
  options: SendCloudflareAnalyticsEngineEventOptions = {}
): void {
  // Defence in depth: callers aren’t trusted; re-sanitize + re-validate +
  // strip unknown fields before mapping. No retry.
  const safeEvent = sanitizeAnalyticsEvent(event as AnalyticsEvent);
  if (
    !validateAnalyticsEvent(safeEvent, true, {
      allowLegacySchema: options.allowLegacySchema,
    })
  ) {
    throw new Error('invalid_event');
  }
  const dataPoint = mapCloudflareAnalyticsEngineEvent(safeEvent as AnalyticsEngineSourceEvent);
  binding.writeDataPoint(dataPoint);
}
