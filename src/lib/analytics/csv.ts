/**
 * Client-safe CSV export for the admin analytics dashboard.
 *
 * The file is one RFC 4180 table built from the already-fetched snapshot — no
 * extra request and no secrets involved. It mixes two row shapes:
 *
 * - **Legacy sections** (`affiliate_clicks`, `top_products`) keep their original
 *   columns and column order so existing consumers keep working. The three
 *   long-format columns appended at the end are left empty for these rows.
 * - **Long-format sections** (`top_countries`, `traffic_sources`, ...) use one
 *   row per aggregate with `dimension` + `value` + `count`. Selecting
 *   `section, dimension, value, count, range, generatedAt` from the file yields
 *   exactly the long-format schema.
 *
 * Only aggregates are exported — never per-event rows, never PII.
 */

import type { AnalyticsRange, AnalyticsSnapshot } from './engine-types';

export const ANALYTICS_CSV_COLUMNS = [
  // Legacy columns: names, order and meanings are unchanged for compatibility.
  'section',
  'range',
  'generatedAt',
  'productSlug',
  'views',
  'clicks',
  'store',
  'network',
  'placement',
  'clickref',
  'lastSeen',
  // Long-format columns used by the aggregate sections.
  'dimension',
  'value',
  'count',
] as const;

/** Prefixes that spreadsheet apps treat as formulas. */
const FORMULA_PREFIX = /^[=+\-@\t\r]/;

/**
 * Escapes a single cell and neutralises CSV/formula injection.
 *
 * Any string starting with `=`, `+`, `-`, `@`, tab or carriage return is
 * prefixed with an apostrophe so Excel/Sheets render it as text, never as a
 * formula. Cells containing a comma, quote or newline are quoted (RFC 4180).
 */
export function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';

  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : '';
  }

  const guarded = FORMULA_PREFIX.test(value) ? `'${value}` : value;
  if (/[",\r\n]/.test(guarded)) {
    return `"${guarded.replace(/"/g, '""')}"`;
  }
  return guarded;
}

/** One aggregate in long format: section + dimension + value + count. */
interface LongFormatRow {
  section: string;
  dimension: string;
  value: string;
  count: number;
}

/** Aggregate sections exported in long format (never raw events). */
function longFormatRows(snapshot: AnalyticsSnapshot): LongFormatRow[] {
  const rows: LongFormatRow[] = [];

  for (const row of snapshot.byEvent) {
    rows.push({ section: 'event_mix', dimension: 'eventName', value: row.eventName, count: row.count });
  }

  for (const row of snapshot.topStores) {
    rows.push({ section: 'top_stores', dimension: 'store', value: row.store, count: row.clicks });
  }

  for (const row of snapshot.searches.top) {
    rows.push({ section: 'searches', dimension: 'query', value: row.query, count: row.count });
  }

  for (const row of snapshot.searches.noResults) {
    rows.push({
      section: 'no_result_searches',
      dimension: 'query',
      value: row.query,
      count: row.count,
    });
  }

  for (const row of snapshot.guides) {
    rows.push({ section: 'guide_views', dimension: 'path', value: row.path, count: row.views });
  }

  for (const row of snapshot.topCountries) {
    rows.push({
      section: 'top_countries',
      dimension: 'country',
      value: row.country,
      count: row.events,
    });
  }

  for (const row of snapshot.trafficSources) {
    rows.push({
      section: 'traffic_sources',
      dimension: 'source',
      value: row.source,
      count: row.events,
    });
  }

  return rows;
}

/** True when the snapshot has at least one row worth exporting. */
export function hasExportableRows(snapshot: AnalyticsSnapshot): boolean {
  return (
    snapshot.affiliateClicks.length > 0 ||
    snapshot.topProducts.length > 0 ||
    longFormatRows(snapshot).length > 0
  );
}

/** Empty legacy cells so every row has the same number of fields. */
const LEGACY_EMPTY_CELLS = ['', '', '', '', '', '', '', ''] as const;
/** Empty long-format cells appended to legacy rows. */
const LONG_EMPTY_CELLS = ['', '', ''] as const;

/**
 * Builds the CSV text (including the UTF-8 BOM so Excel reads non-ASCII paths).
 *
 * With no rows it still returns a valid header-only file; the UI keeps the
 * export button disabled in that case.
 */
export function buildAnalyticsCsv(snapshot: AnalyticsSnapshot): string {
  const { range, generatedAt } = snapshot;
  const lines: string[] = [ANALYTICS_CSV_COLUMNS.join(',')];

  for (const row of snapshot.affiliateClicks) {
    lines.push(
      [
        'affiliate_clicks',
        range,
        generatedAt,
        row.productSlug,
        '',
        row.clicks,
        row.store,
        row.network,
        row.placement,
        row.clickref,
        row.lastSeen ?? '',
        ...LONG_EMPTY_CELLS,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  for (const row of snapshot.topProducts) {
    lines.push(
      [
        'top_products',
        range,
        generatedAt,
        row.productSlug,
        row.views,
        row.clicks,
        '',
        '',
        '',
        '',
        row.lastSeen ?? '',
        ...LONG_EMPTY_CELLS,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  for (const row of longFormatRows(snapshot)) {
    lines.push(
      [
        row.section,
        range,
        generatedAt,
        ...LEGACY_EMPTY_CELLS,
        row.dimension,
        row.value,
        row.count,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

/** e.g. `voltedge-analytics-24h-2026-12-13.csv` */
export function analyticsCsvFilename(
  range: AnalyticsRange,
  generatedAt: string,
  now: Date = new Date()
): string {
  const parsed = new Date(generatedAt);
  const date = Number.isNaN(parsed.getTime()) ? now : parsed;
  const stamp = date.toISOString().slice(0, 10);
  return `voltedge-analytics-${range}-${stamp}.csv`;
}
