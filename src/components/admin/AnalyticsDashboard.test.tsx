import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AnalyticsView, percentChange, plural } from './AnalyticsDashboard';
import { emptyAnalyticsSnapshot } from '@/lib/analytics/engine-query';
import type { AnalyticsSnapshot } from '@/lib/analytics/engine-types';

function snapshot(overrides: Partial<AnalyticsSnapshot> = {}): AnalyticsSnapshot {
  return {
    ...emptyAnalyticsSnapshot('24h', true),
    totals: {
      events: 12,
      uniqueEventIds: 12,
      affiliateClicks: 2,
      productViews: 8,
      guideViews: 1,
      ctaClicks: 1,
      searchQueries: 3,
      noResultSearches: 1,
    },
    lastEventAt: '2026-12-13T19:26:45.000Z',
    previousTotals: {
      events: 10,
      uniqueEventIds: 10,
      affiliateClicks: 2,
      productViews: 10,
      guideViews: 1,
      ctaClicks: 1,
      searchQueries: 0,
      noResultSearches: 0,
    },
    byEvent: [
      { eventName: 'product_view', count: 8, lastSeen: '2026-12-13T19:26:20.000Z' },
      { eventName: 'affiliate_click', count: 2, lastSeen: '2026-12-13T19:26:45.000Z' },
    ],
    timeline: [
      { bucket: '2026-12-13T00:00:00.000Z', count: 4 },
      { bucket: '2026-12-13T19:00:00.000Z', count: 8 },
    ],
    affiliateClicks: [
      {
        productSlug: 'ugreen-160w-smart-display-gan-charger',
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
        productSlug: 'ugreen-160w-smart-display-gan-charger',
        views: 5,
        clicks: 2,
        lastSeen: '2026-12-13T19:26:20.000Z',
      },
    ],
    topStores: [{ store: 'AliExpress US Direct', clicks: 2 }],
    searches: {
      top: [{ query: 'gan charger', count: 3 }],
      noResults: [{ query: 'zzz test query', count: 1 }],
    },
    guides: [
      {
        path: '/guides/best-100w-macbook-charger',
        views: 1,
        lastSeen: '2026-12-13T19:23:52.000Z',
      },
    ],
    ...overrides,
  };
}

function render(overrides: {
  data?: AnalyticsSnapshot | null;
  error?: string | null;
  loading?: boolean;
} = {}): string {
  return renderToStaticMarkup(
    <AnalyticsView
      data={overrides.data === undefined ? snapshot() : overrides.data}
      error={overrides.error ?? null}
      loading={overrides.loading ?? false}
      range="24h"
    />
  );
}

describe('AnalyticsView', () => {
  it('shows setup instructions when the read token is not configured', () => {
    const html = render({ data: emptyAnalyticsSnapshot('24h', false) });

    expect(html).toContain('Connect Cloudflare Analytics Engine');
    expect(html).toContain('CLOUDFLARE_ACCOUNT_ID');
    expect(html).toContain('CLOUDFLARE_ANALYTICS_API_TOKEN');
    expect(html).toContain('Account Analytics: Read');
    expect(html).toContain('CLOUDFLARE_ANALYTICS_DATASET');
  });

  it('renders KPIs, affiliate clicks, stores and searches', () => {
    const html = render();

    expect(html).toContain('Total events');
    expect(html).toContain('12');
    expect(html).toContain('Affiliate clicks');
    expect(html).toContain('AliExpress US Direct');
    expect(html).toContain('product-main');
    expect(html).toContain('gan charger');
    expect(html).toContain('zzz test query');
    expect(html).toContain('/guides/best-100w-macbook-charger');
    expect(html).toContain('Events over time');
  });

  it('marks partial snapshots', () => {
    expect(render({ data: snapshot({ partial: true }) })).toContain('Partial');
  });

  it('renders the API error without a stack trace', () => {
    const html = render({
      data: null,
      error: 'Cloudflare rejected the analytics token. Check CLOUDFLARE_ANALYTICS_API_TOKEN.',
    });

    expect(html).toContain('Cloudflare rejected the analytics token');
    expect(html).not.toContain('at ');
  });

  it('shows a loading state before the first snapshot arrives', () => {
    expect(render({ data: null })).toContain('Loading the latest snapshot');
  });

  it('shows empty states when the window has no events', () => {
    const html = render({ data: emptyAnalyticsSnapshot('24h', true) });

    expect(html).toContain('No events in this window yet.');
    expect(html).toContain('No affiliate clicks in this window.');
    expect(html).toContain('No product views in this window.');
    expect(html).toContain('No guide views in this window.');
  });

  it('renders the range tabs with the active one pressed', () => {
    const html = render();

    expect(html).toContain('24 hours');
    expect(html).toContain('7 days');
    expect(html).toContain('30 days');
    expect(html).toContain('aria-pressed="true"');
  });

  it('uses singular nouns for counts of one', () => {
    const html = render({
      data: snapshot({
        topProducts: [
          {
            productSlug: 'ugreen-160w',
            views: 1,
            clicks: 1,
            lastSeen: '2026-12-13T19:26:20.000Z',
          },
        ],
      }),
    });

    expect(html).toContain('1 view');
    expect(html).toContain('1 click');
    expect(html).not.toContain('1 views');
    expect(html).not.toContain('1 clicks');
  });

  it('renders the period-over-period delta badges on the KPIs', () => {
    const html = render();

    // events 12 vs 10 => +20%; product views 8 vs 10 => -20%.
    expect(html).toContain('+20%');
    expect(html).toContain('-20%');
    expect(html).toContain('vs previous 24 hours');
  });

  it('shows a dash when there is no previous window', () => {
    const html = render({ data: snapshot({ previousTotals: null }) });

    expect(html).toContain('No previous 24 hours window to compare');
    expect(html).toContain('—');
  });

  it('shows the export button enabled when rows exist', () => {
    const html = render();

    expect(html).toContain('Export CSV');
    expect(html).not.toContain('disabled=""');
  });

  it('disables the export button when there is nothing to export', () => {
    const html = render({ data: emptyAnalyticsSnapshot('24h', true) });

    expect(html).toContain('Export CSV');
    expect(html).toContain('No rows to export in this window');
    expect(html).toContain('disabled=""');
  });
});

describe('plural', () => {
  it('switches between singular and plural forms', () => {
    expect(plural(0, 'view')).toBe('0 views');
    expect(plural(1, 'view')).toBe('1 view');
    expect(plural(2, 'view')).toBe('2 views');
    expect(plural(1, 'search', 'searches')).toBe('1 search');
    expect(plural(4, 'search', 'searches')).toBe('4 searches');
  });
});

describe('percentChange', () => {
  it('returns rounded percentage change', () => {
    expect(percentChange(12, 10)).toBe(20);
    expect(percentChange(8, 10)).toBe(-20);
    expect(percentChange(5, 5)).toBe(0);
  });

  it('returns null when the baseline is zero or missing', () => {
    expect(percentChange(10, 0)).toBeNull();
    expect(percentChange(10, null)).toBeNull();
    expect(percentChange(10, undefined)).toBeNull();
  });

  it('returns -100 when traffic drops to zero', () => {
    expect(percentChange(0, 10)).toBe(-100);
  });
});
