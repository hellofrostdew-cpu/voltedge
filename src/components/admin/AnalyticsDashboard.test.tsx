import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AnalyticsView } from './AnalyticsDashboard';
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
});
