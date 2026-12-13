/**
 * Client-safe CSV export for the admin analytics dashboard.
 *
 * The file contains the two tabular sections the dashboard shows (affiliate
 * clicks + top products) in one flat table, separated by the `section` column.
 * Everything is built from the already-fetched snapshot — no extra request and
 * no secrets involved.
 */

import type { AnalyticsRange, AnalyticsSnapshot } from './engine-types';

export const ANALYTICS_CSV_COLUMNS = [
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

/** True when the snapshot has at least one row worth exporting. */
export function hasExportableRows(snapshot: AnalyticsSnapshot): boolean {
  return (
    snapshot.affiliateClicks.length > 0 || snapshot.topProducts.length > 0
  );
}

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
