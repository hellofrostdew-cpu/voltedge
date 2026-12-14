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
      'affiliate_clicks,24h,2026-12-13T19:30:00.000Z,ugreen-160w,,2,AliExpress US Direct,aliexpress,product-main,ve_ugreen,2026-12-13T19:22:55.000Z,,,'
    );
    expect(rows[1]).toBe(
      'top_products,24h,2026-12-13T19:30:00.000Z,ugreen-160w,5,2,,,,,2026-12-13T19:26:20.000Z,,,'
    );
  });

  it('keeps legacy columns unchanged and appends the long-format columns', () => {
    const csv = buildAnalyticsCsv(snapshot());
    const header = csv.replace('\uFEFF', '').split('\r\n')[0];

    expect(header).toBe(
      'section,range,generatedAt,productSlug,views,clicks,store,network,placement,clickref,lastSeen,dimension,value,count'
    );
    expect(header.startsWith(ANALYTICS_CSV_COLUMNS.slice(0, 11).join(','))).toBe(true);
    expect(header.endsWith(',dimension,value,count')).toBe(true);
  });

  it('exports top countries and traffic sources in long format', () => {
    const csv = buildAnalyticsCsv(
      snapshot({
        topCountries: [
          { country: 'TN', events: 4 },
          { country: 'unknown', events: 2 },
        ],
        trafficSources: [
          { source: 'direct', events: 5 },
          { source: 'google', events: 1 },
        ],
      })
    );
    const rows = csv.replace('\uFEFF', '').trimEnd().split('\r\n').slice(1);

    const countries = rows.filter((row) => row.startsWith('top_countries,'));
    expect(countries.some((row) => row.endsWith(',country,TN,4'))).toBe(true);
    expect(countries.some((row) => row.endsWith(',country,unknown,2'))).toBe(true);

    const sources = rows.filter((row) => row.startsWith('traffic_sources,'));
    expect(sources.some((row) => row.endsWith(',source,direct,5'))).toBe(true);
    expect(sources.some((row) => row.endsWith(',source,google,1'))).toBe(true);

    for (const row of countries) {
      expect(row).toContain(',24h,2026-12-13T19:30:00.000Z,');
    }
  });

  it('exports every aggregate panel in long format with dimension/value/count', () => {
    const csv = buildAnalyticsCsv(
      snapshot({
        byEvent: [{ eventName: 'product_view', count: 7, lastSeen: null }],
        topStores: [{ store: 'AliExpress US Direct', clicks: 2 }],
        searches: {
          top: [{ query: 'gan charger', count: 3 }],
          noResults: [{ query: 'unobtainium', count: 1 }],
        },
        guides: [{ path: '/guides/best-gan', views: 2, lastSeen: null }],
        topCountries: [{ country: 'TN', events: 1 }],
        trafficSources: [{ source: 'direct', events: 1 }],
      })
    );
    const rows = csv.replace('\uFEFF', '').trimEnd().split('\r\n').slice(1);

    expect(
      rows.some((row) => row.startsWith('event_mix,') && row.endsWith(',eventName,product_view,7'))
    ).toBe(true);
    expect(
      rows.some((row) => row.startsWith('top_stores,') && row.endsWith(',store,AliExpress US Direct,2'))
    ).toBe(true);
    expect(
      rows.some((row) => row.startsWith('searches,') && row.endsWith(',query,gan charger,3'))
    ).toBe(true);
    expect(
      rows.some(
        (row) => row.startsWith('no_result_searches,') && row.endsWith(',query,unobtainium,1')
      )
    ).toBe(true);
    expect(
      rows.some((row) => row.startsWith('guide_views,') && row.endsWith(',path,/guides/best-gan,2'))
    ).toBe(true);
  });

  it('emits the same number of fields on every row (RFC 4180 table)', () => {
    const csv = buildAnalyticsCsv(
      snapshot({
        topCountries: [{ country: 'TN', events: 1 }],
        trafficSources: [{ source: 'direct', events: 1 }],
      })
    );
    const rows = csv.replace('\uFEFF', '').trimEnd().split('\r\n');
    const fieldCounts = rows.map((row) => row.split(',').length);

    expect(new Set(fieldCounts)).toEqual(new Set([ANALYTICS_CSV_COLUMNS.length]));
  });

  it('neutralises formula injection inside long-format values', () => {
    const csv = buildAnalyticsCsv(
      snapshot({
        searches: {
          top: [{ query: '=SUM(A1)', count: 1 }],
          noResults: [{ query: '@cmd', count: 1 }],
        },
      })
    );

    expect(csv).toContain("'=SUM(A1)");
    expect(csv).toContain("'@cmd");
  });

  it('never exports per-event fields or identifiers', () => {
    const csv = buildAnalyticsCsv(snapshot({ topCountries: [{ country: 'TN', events: 1 }] }));

    expect(csv).not.toContain('eventId');
    expect(csv).not.toContain('referrerHost');
    expect(csv).not.toContain('trafficSource,');
    expect(csv).not.toContain('payload');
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

  it('is true when only a long-format section has rows', () => {
    expect(
      hasExportableRows(
        snapshot({
          affiliateClicks: [],
          topProducts: [],
          topCountries: [{ country: 'TN', events: 1 }],
        })
      )
    ).toBe(true);
    expect(
      hasExportableRows(
        snapshot({
          affiliateClicks: [],
          topProducts: [],
          trafficSources: [{ source: 'direct', events: 1 }],
        })
      )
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
