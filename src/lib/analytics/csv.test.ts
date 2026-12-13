import { describe, expect, it } from 'vitest';
import {
  ANALYTICS_CSV_COLUMNS,
  analyticsCsvFilename,
  buildAnalyticsCsv,
  escapeCsvCell,
  hasExportableRows,
} from './csv';
import { emptyAnalyticsSnapshot } from './engine-query';
import type { AnalyticsSnapshot } from './engine-types';

function snapshot(overrides: Partial<AnalyticsSnapshot> = {}): AnalyticsSnapshot {
  return {
    ...emptyAnalyticsSnapshot('24h', true),
    generatedAt: '2026-12-13T19:30:00.000Z',
    affiliateClicks: [
      {
        productSlug: 'ugreen-160w',
        store: 'AliExpress US Direct',
        network: 'aliexpress',
        placement: 'product-main',
        clickref: 've_ugreen',
        clicks: 2,
        lastSeen: '2026-12-13T19:22:55.000Z',
      },
    ],
    topProducts: [
      {
        productSlug: 'ugreen-160w',
        views: 5,
        clicks: 2,
        lastSeen: '2026-12-13T19:26:20.000Z',
      },
    ],
    ...overrides,
  };
}

describe('escapeCsvCell', () => {
  it('leaves plain values untouched', () => {
    expect(escapeCsvCell('ugreen-160w')).toBe('ugreen-160w');
    expect(escapeCsvCell(5)).toBe('5');
    expect(escapeCsvCell(null)).toBe('');
    expect(escapeCsvCell(undefined)).toBe('');
  });

  it('quotes values with commas, quotes and newlines', () => {
    expect(escapeCsvCell('a,b')).toBe('"a,b"');
    expect(escapeCsvCell('say "hi"')).toBe('"say ""hi"""');
    expect(escapeCsvCell('line1\nline2')).toBe('"line1\nline2"');
  });

  it('neutralises spreadsheet formula injection', () => {
    expect(escapeCsvCell('=SUM(A1)')).toBe("'=SUM(A1)");
    expect(escapeCsvCell('+1')).toBe("'+1");
    expect(escapeCsvCell('-1')).toBe("'-1");
    expect(escapeCsvCell('@cmd')).toBe("'@cmd");
    // Formula-looking values that also need quoting stay quoted.
    expect(escapeCsvCell('=A1,B1')).toBe("\"'=A1,B1\"");
  });
});

describe('buildAnalyticsCsv', () => {
  it('starts with a BOM and the full header', () => {
    const csv = buildAnalyticsCsv(snapshot());

    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv.split('\r\n')[0].slice(1)).toBe(ANALYTICS_CSV_COLUMNS.join(','));
  });

  it('exports affiliate clicks then top products with the section column', () => {
    const csv = buildAnalyticsCsv(snapshot());
    const rows = csv.replace('\uFEFF', '').trimEnd().split('\r\n').slice(1);

    expect(rows).toHaveLength(2);
    expect(rows[0]).toBe(
      'affiliate_clicks,24h,2026-12-13T19:30:00.000Z,ugreen-160w,,2,AliExpress US Direct,aliexpress,product-main,ve_ugreen,2026-12-13T19:22:55.000Z'
    );
    expect(rows[1]).toBe(
      'top_products,24h,2026-12-13T19:30:00.000Z,ugreen-160w,5,2,,,,,2026-12-13T19:26:20.000Z'
    );
  });

  it('returns a header-only file when there are no rows', () => {
    const csv = buildAnalyticsCsv(
      snapshot({ affiliateClicks: [], topProducts: [] })
    );
    const rows = csv.replace('\uFEFF', '').trimEnd().split('\r\n');

    expect(rows).toHaveLength(1);
  });
});

describe('hasExportableRows', () => {
  it('is true when either section has rows', () => {
    expect(hasExportableRows(snapshot())).toBe(true);
    expect(
      hasExportableRows(snapshot({ affiliateClicks: [], topProducts: [] }))
    ).toBe(false);
    expect(
      hasExportableRows(snapshot({ affiliateClicks: [], topProducts: snapshot().topProducts }))
    ).toBe(true);
  });
});

describe('analyticsCsvFilename', () => {
  it('uses the range and snapshot date', () => {
    expect(analyticsCsvFilename('24h', '2026-12-13T19:30:00.000Z')).toBe(
      'voltedge-analytics-24h-2026-12-13.csv'
    );
    expect(analyticsCsvFilename('30d', '2026-11-02T00:00:00.000Z')).toBe(
      'voltedge-analytics-30d-2026-11-02.csv'
    );
  });

  it('falls back to now for an invalid timestamp', () => {
    const fallback = new Date('2026-01-05T00:00:00.000Z');
    expect(analyticsCsvFilename('7d', 'not-a-date', fallback)).toBe(
      'voltedge-analytics-7d-2026-01-05.csv'
    );
  });
});
