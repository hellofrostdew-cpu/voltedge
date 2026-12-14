'use client';

import React, { useCallback, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  BookOpen,
  Download,
  Eye,
  Globe2,
  MousePointerClick,
  RefreshCw,
  Search,
  Settings2,
  Share2,
  Store,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Banner, Button, PageHeader, Panel, StatCard, adminFetch, type StatDelta } from '@/components/admin/ui';
import { analyticsCsvFilename, buildAnalyticsCsv, hasExportableRows } from '@/lib/analytics/csv';
import {
  ANALYTICS_RANGES,
  DEFAULT_ANALYTICS_RANGE,
  type AnalyticsRange,
  type AnalyticsSnapshot,
} from '@/lib/analytics/engine-types';

const RANGE_LABELS: Record<AnalyticsRange, string> = {
  '24h': '24 hours',
  '7d': '7 days',
  '30d': '30 days',
};

const numberFormat = new Intl.NumberFormat('en-US');

function formatNumber(value: number): string {
  return numberFormat.format(Math.max(0, Math.round(value)));
}

/** `0 views`, `1 view`, `5 views`. */
export function plural(
  count: number,
  singular: string,
  pluralForm: string = `${singular}s`
): string {
  return `${formatNumber(count)} ${count === 1 ? singular : pluralForm}`;
}

/**
 * Rounded percentage change vs the previous window.
 * Returns null when there is no comparable baseline (previous = 0).
 */
export function percentChange(
  current: number,
  previous: number | null | undefined
): number | null {
  if (previous === null || previous === undefined || previous === 0) return null;
  return Math.round(((current - previous) / previous) * 100);
}

/** Minimum previous-window events per metric before a percentage is meaningful. */
export const DELTA_MIN_PREVIOUS_EVENTS = 30;

/**
 * Builds the KPI badge. Below 30 previous events we show the absolute change
 * (`2 → 4 (+2)`) instead of a noisy percentage.
 */
export function buildDelta(
  current: number,
  previous: number | null | undefined,
  comparisonTitle: string
): StatDelta {
  if (previous === null || previous === undefined) {
    return { tone: 'unavailable', label: '—', title: comparisonTitle };
  }

  if (previous < DELTA_MIN_PREVIOUS_EVENTS) {
    const diff = current - previous;
    const sign = diff > 0 ? '+' : diff < 0 ? '-' : '';
    return {
      tone: 'neutral',
      label: `${formatNumber(previous)} → ${formatNumber(current)} (${sign}${formatNumber(
        Math.abs(diff)
      )})`,
      title: 'Too few events for a reliable percentage',
    };
  }

  const change = percentChange(current, previous);
  if (change === null) {
    return { tone: 'unavailable', label: '—', title: comparisonTitle };
  }

  return {
    tone: change > 0 ? 'positive' : change < 0 ? 'negative' : 'neutral',
    label: `${change > 0 ? '+' : ''}${change}%`,
    title: comparisonTitle,
  };
}

function formatDateTime(value: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return `${new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'UTC',
  }).format(date)} UTC`;
}

function formatBucket(value: string, range: AnalyticsRange): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const options: Intl.DateTimeFormatOptions =
    range === '24h'
      ? { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'UTC' }
      : { month: 'short', day: 'numeric', timeZone: 'UTC' };
  return new Intl.DateTimeFormat('en-US', options).format(date);
}

function humanizeEvent(value: string): string {
  const label = value.replace(/_/g, ' ').trim();
  return label ? label.charAt(0).toUpperCase() + label.slice(1) : 'Unknown';
}

function humanizeSource(value: string): string {
  if (!value) return 'Unknown';
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function truncateSlug(value: string, max = 44): string {
  if (value.length <= max) return value;
  return `${value.slice(0, max - 1)}…`;
}

function PanelTitle({
  icon,
  children,
  aside,
}: {
  icon: React.ReactNode;
  children: React.ReactNode;
  aside?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-5 py-4">
      <h2 className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-200">
        {icon}
        {children}
      </h2>
      {aside}
    </div>
  );
}

function EmptyState({ children }: { children: React.ReactNode }) {
  return <p className="px-5 py-10 text-center text-xs text-slate-500">{children}</p>;
}

function SetupCard() {
  return (
    <Panel className="p-6">
      <div className="flex items-start gap-4">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-sky-400/30 bg-sky-500/10 text-sky-300">
          <Settings2 className="h-5 w-5" />
        </span>
        <div className="min-w-0 space-y-3">
          <div>
            <h2 className="text-sm font-extrabold text-white">Connect Cloudflare Analytics Engine</h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              The dashboard is ready. Add the server-only variables below in{' '}
              <strong className="text-slate-200">Cloudflare Pages → Settings → Variables and Secrets</strong>{' '}
              (Production and Preview), then trigger a new deployment.
            </p>
          </div>

          <ul className="space-y-2 text-[11px] leading-relaxed text-slate-300">
            <li className="flex flex-wrap items-center gap-2">
              <code className="rounded-md border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-[10px] text-sky-300">
                CLOUDFLARE_ACCOUNT_ID
              </code>
              <span className="text-slate-500">plain text · the 32-character account ID</span>
            </li>
            <li className="flex flex-wrap items-center gap-2">
              <code className="rounded-md border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-[10px] text-sky-300">
                CLOUDFLARE_ANALYTICS_API_TOKEN
              </code>
              <span className="text-slate-500">
                secret · API token with <strong className="text-slate-300">Account Analytics: Read</strong>
              </span>
            </li>
            <li className="flex flex-wrap items-center gap-2">
              <code className="rounded-md border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-[10px] text-sky-300">
                CLOUDFLARE_ANALYTICS_DATASET
              </code>
              <span className="text-slate-500">optional · defaults to voltedge_prod</span>
            </li>
          </ul>

          <p className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 px-3 py-2 text-[11px] leading-relaxed text-emerald-200/80">
            Use a dedicated read-only token. Never prefix these with <code>NEXT_PUBLIC_</code>, and never
            reuse the ingest Worker secret. The browser only talks to the authenticated admin API.
          </p>
        </div>
      </div>
    </Panel>
  );
}

export interface AnalyticsViewProps {
  data: AnalyticsSnapshot | null;
  error: string | null;
  loading: boolean;
  range: AnalyticsRange;
  onRangeChange?: (range: AnalyticsRange) => void;
  onRefresh?: () => void;
  onExport?: () => void;
  canExport?: boolean;
}

export function AnalyticsView({
  data,
  error,
  loading,
  range,
  onRangeChange,
  onRefresh,
  onExport,
  canExport,
}: AnalyticsViewProps) {
  const configured = data?.configured === true;
  const totals = data?.totals;
  const previous = data?.previousTotals ?? null;
  const timeline = data?.timeline ?? [];
  const maxTimeline = Math.max(1, ...timeline.map((point) => point.count));
  const maxEvent = Math.max(1, ...(data?.byEvent.map((row) => row.count) ?? [1]));

  const comparisonTitle = (label: string, previousValue: number | undefined): string => {
    if (!previous || previousValue === undefined) {
      return `No previous ${RANGE_LABELS[range]} window to compare`;
    }
    return `${label} vs previous ${RANGE_LABELS[range]} (${formatNumber(previousValue)})`;
  };

  const exportEnabled = canExport ?? (data ? hasExportableRows(data) : false);

  return (
    <div className="space-y-8">
      <PageHeader
        title="Analytics"
        description="Consent-gated, first-party events from Cloudflare Analytics Engine."
        actions={
          <>
            <div
              role="group"
              aria-label="Analytics range"
              className="inline-flex rounded-xl border border-slate-700 bg-slate-900 p-0.5"
            >
              {ANALYTICS_RANGES.map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={range === option}
                  onClick={() => onRangeChange?.(option)}
                  className={cn(
                    'rounded-lg px-3 py-1.5 text-[11px] font-bold transition',
                    range === option
                      ? 'bg-sky-500/15 text-sky-300'
                      : 'text-slate-400 hover:text-white'
                  )}
                >
                  {RANGE_LABELS[option]}
                </button>
              ))}
            </div>
            <Button
              variant="secondary"
              onClick={onExport}
              disabled={!exportEnabled}
              title={
                exportEnabled
                  ? 'Download the current snapshot as CSV'
                  : 'No rows to export in this window'
              }
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </Button>
            <Button variant="secondary" loading={loading} onClick={onRefresh}>
              {!loading && <RefreshCw className="h-3.5 w-3.5" />}
              Refresh
            </Button>
          </>
        }
      />

      {error && (
        <Banner tone="error">
          <span className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{error}</span>
          </span>
        </Banner>
      )}

      {!data && !error && (
        <Panel className="p-8">
          <div className="flex items-center gap-3 text-xs text-slate-400">
            <RefreshCw className="h-4 w-4 animate-spin text-sky-400" />
            Loading the latest snapshot…
          </div>
        </Panel>
      )}

      {data && !configured && <SetupCard />}

      {data && configured && totals && (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Total consented events"
              value={formatNumber(totals.events)}
              hint={`${formatNumber(totals.uniqueEventIds)} unique event IDs · consent-gated`}
              tone="sky"
              delta={buildDelta(
                totals.events,
                previous?.events,
                comparisonTitle('Total consented events', previous?.events)
              )}
            />
            <StatCard
              label="Affiliate clicks"
              value={formatNumber(totals.affiliateClicks)}
              hint={data.lastEventAt ? `Last event ${formatDateTime(data.lastEventAt)}` : 'No events yet'}
              tone="emerald"
              delta={buildDelta(
                totals.affiliateClicks,
                previous?.affiliateClicks,
                comparisonTitle('Affiliate clicks', previous?.affiliateClicks)
              )}
            />
            <StatCard
              label="Product views"
              value={formatNumber(totals.productViews)}
              hint={plural(totals.ctaClicks, 'CTA click')}
              tone="violet"
              delta={buildDelta(
                totals.productViews,
                previous?.productViews,
                comparisonTitle('Product views', previous?.productViews)
              )}
            />
            <StatCard
              label="Guide views"
              value={formatNumber(totals.guideViews)}
              hint={`${plural(totals.searchQueries, 'search', 'searches')} · ${formatNumber(
                totals.noResultSearches
              )} empty`}
              tone="sky"
              delta={buildDelta(
                totals.guideViews,
                previous?.guideViews,
                comparisonTitle('Guide views', previous?.guideViews)
              )}
            />
          </div>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
            <Panel className="xl:col-span-2">
              <PanelTitle
                icon={<BarChart3 className="h-4 w-4 text-sky-400" />}
                aside={
                  <span className="text-[10px] text-slate-500">
                    UTC · data can lag 60–180s
                  </span>
                }
              >
                Events over time
              </PanelTitle>

              {timeline.length === 0 ? (
                <EmptyState>No events in this window yet.</EmptyState>
              ) : (
                <div className="px-5 py-5">
                  <div className="flex h-40 items-end gap-1">
                    {timeline.map((point) => (
                      <div
                        key={point.bucket}
                        className="group flex h-full flex-1 items-end"
                        title={`${formatBucket(point.bucket, range)} · ${formatNumber(point.count)} events`}
                        aria-label={`${formatBucket(point.bucket, range)}: ${formatNumber(point.count)} events`}
                      >
                        <div
                          className="w-full rounded-t-sm bg-gradient-to-t from-sky-500/40 to-sky-400 transition group-hover:to-sky-300"
                          style={{ height: `${Math.max(3, (point.count / maxTimeline) * 100)}%` }}
                        />
                      </div>
                    ))}
                  </div>
                  <div className="mt-2 flex justify-between text-[10px] text-slate-500">
                    <span>{formatBucket(timeline[0].bucket, range)}</span>
                    <span>{formatBucket(timeline[timeline.length - 1].bucket, range)}</span>
                  </div>
                </div>
              )}
            </Panel>

            <Panel>
              <PanelTitle icon={<MousePointerClick className="h-4 w-4 text-purple-400" />}>
                Event mix
                {data.partial && (
                  <span className="rounded-md border border-amber-400/30 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-300">
                    Partial
                  </span>
                )}
              </PanelTitle>

              {data.byEvent.length === 0 ? (
                <EmptyState>No events recorded yet.</EmptyState>
              ) : (
                <ul className="space-y-3 px-5 py-5">
                  {data.byEvent.map((row) => (
                    <li key={row.eventName}>
                      <div className="mb-1 flex items-center justify-between gap-2 text-[11px]">
                        <span className="truncate font-semibold text-slate-300">
                          {humanizeEvent(row.eventName)}
                        </span>
                        <span className="shrink-0 font-bold text-slate-200">
                          {formatNumber(row.count)}
                        </span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-slate-800">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-sky-500 to-purple-500"
                          style={{ width: `${Math.max(2, (row.count / maxEvent) * 100)}%` }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
            <Panel className="xl:col-span-2">
              <PanelTitle
                icon={<MousePointerClick className="h-4 w-4 text-emerald-400" />}
                aside={
                  <span className="text-[10px] text-slate-500">
                    {plural(data.affiliateClicks.length, 'destination')}
                  </span>
                }
              >
                Affiliate clicks
              </PanelTitle>

              {data.affiliateClicks.length === 0 ? (
                <EmptyState>No affiliate clicks in this window.</EmptyState>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-[11px]">
                    <thead className="text-[10px] uppercase tracking-wider text-slate-500">
                      <tr className="border-b border-slate-800">
                        <th className="px-5 py-2 font-bold">Product</th>
                        <th className="px-3 py-2 font-bold">Store</th>
                        <th className="px-3 py-2 font-bold">Placement</th>
                        <th className="px-3 py-2 text-right font-bold">Clicks</th>
                        <th className="px-5 py-2 text-right font-bold">Last</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/80">
                      {data.affiliateClicks.map((row) => (
                        <tr
                          key={`${row.clickref || row.productSlug}-${row.store}-${row.placement}`}
                          className="hover:bg-slate-900/60"
                        >
                          <td className="px-5 py-3">
                            <Link
                              href={`/catalog/${row.productSlug}`}
                              target="_blank"
                              title={row.productSlug}
                              className="inline-flex max-w-[220px] items-center gap-1 truncate font-semibold text-slate-200 hover:text-sky-300"
                            >
                              {truncateSlug(row.productSlug)}
                              <ArrowUpRight className="h-3 w-3 shrink-0" />
                            </Link>
                            <span className="mt-0.5 block text-[10px] text-slate-500">
                              {row.network || 'direct'}
                            </span>
                          </td>
                          <td className="px-3 py-3 text-slate-300">{row.store || '—'}</td>
                          <td className="px-3 py-3">
                            <span className="rounded-md border border-slate-700 bg-slate-950 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
                              {row.placement || '—'}
                            </span>
                          </td>
                          <td className="px-3 py-3 text-right font-extrabold text-emerald-300">
                            {formatNumber(row.clicks)}
                          </td>
                          <td className="px-5 py-3 text-right text-slate-500">
                            {formatDateTime(row.lastSeen)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Panel>

            <div className="space-y-6">
              <Panel>
                <PanelTitle icon={<Store className="h-4 w-4 text-sky-400" />}>Top stores</PanelTitle>
                {data.topStores.length === 0 ? (
                  <EmptyState>No store data yet.</EmptyState>
                ) : (
                  <ul className="divide-y divide-slate-800/80">
                    {data.topStores.map((row) => (
                      <li key={row.store} className="flex items-center justify-between gap-3 px-5 py-3">
                        <span className="truncate text-[11px] font-medium text-slate-300">
                          {row.store}
                        </span>
                        <span className="shrink-0 text-[11px] font-extrabold text-sky-300">
                          {formatNumber(row.clicks)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>

              <Panel>
                <PanelTitle icon={<Search className="h-4 w-4 text-purple-400" />}>
                  Searches
                </PanelTitle>
                {data.searches.top.length === 0 && data.searches.noResults.length === 0 ? (
                  <EmptyState>No searches in this window.</EmptyState>
                ) : (
                  <div className="space-y-4 px-5 py-4">
                    <div>
                      <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Top queries
                      </p>
                      <ul className="space-y-1.5">
                        {data.searches.top.slice(0, 5).map((row) => (
                          <li
                            key={row.query}
                            className="flex items-center justify-between gap-2 text-[11px]"
                          >
                            <span className="truncate text-slate-300">{row.query}</span>
                            <span className="shrink-0 font-bold text-slate-400">
                              {formatNumber(row.count)}
                            </span>
                          </li>
                        ))}
                        {data.searches.top.length === 0 && (
                          <li className="text-[11px] text-slate-500">No successful searches.</li>
                        )}
                      </ul>
                    </div>

                    <div>
                      <p className="mb-2 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-amber-400/80">
                        <AlertTriangle className="h-3 w-3" /> No results
                      </p>
                      <ul className="space-y-1.5">
                        {data.searches.noResults.slice(0, 5).map((row) => (
                          <li
                            key={row.query}
                            className="flex items-center justify-between gap-2 text-[11px]"
                          >
                            <span className="truncate text-slate-300">{row.query}</span>
                            <span className="shrink-0 font-bold text-amber-300/80">
                              {formatNumber(row.count)}
                            </span>
                          </li>
                        ))}
                        {data.searches.noResults.length === 0 && (
                          <li className="text-[11px] text-slate-500">No empty searches.</li>
                        )}
                      </ul>
                    </div>
                  </div>
                )}
              </Panel>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <Panel>
              <PanelTitle icon={<Eye className="h-4 w-4 text-purple-400" />}>
                Most viewed products
              </PanelTitle>
              {data.topProducts.length === 0 ? (
                <EmptyState>No product views in this window.</EmptyState>
              ) : (
                <ul className="divide-y divide-slate-800/80">
                  {data.topProducts.map((row) => (
                    <li key={row.productSlug} className="flex items-center gap-3 px-5 py-3">
                      <div className="min-w-0 flex-1">
                        <Link
                          href={`/catalog/${row.productSlug}`}
                          target="_blank"
                          title={row.productSlug}
                          className="block truncate text-[11px] font-semibold text-slate-200 hover:text-sky-300"
                        >
                          {truncateSlug(row.productSlug, 56)}
                        </Link>
                        <span className="text-[10px] text-slate-500">
                          {formatDateTime(row.lastSeen)}
                        </span>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-[11px] font-extrabold text-sky-300">
                          {plural(row.views, 'view')}
                        </p>
                        <p className="text-[10px] text-slate-500">
                          {plural(row.clicks, 'click')}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>

            <Panel>
              <PanelTitle icon={<BookOpen className="h-4 w-4 text-emerald-400" />}>
                Guide views
              </PanelTitle>
              {data.guides.length === 0 ? (
                <EmptyState>No guide views in this window.</EmptyState>
              ) : (
                <ul className="divide-y divide-slate-800/80">
                  {data.guides.map((row) => (
                    <li key={row.path} className="flex items-center gap-3 px-5 py-3">
                      <div className="min-w-0 flex-1">
                        <Link
                          href={row.path}
                          target="_blank"
                          className="block truncate text-[11px] font-semibold text-slate-200 hover:text-emerald-300"
                        >
                          {row.path}
                        </Link>
                        <span className="text-[10px] text-slate-500">
                          {formatDateTime(row.lastSeen)}
                        </span>
                      </div>
                      <span className="shrink-0 text-[11px] font-extrabold text-emerald-300">
                        {plural(row.views, 'view')}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <Panel>
              <PanelTitle icon={<Globe2 className="h-4 w-4 text-sky-400" />}>
                Top countries
              </PanelTitle>
              {data.topCountries.length === 0 ? (
                <EmptyState>No country data in this window.</EmptyState>
              ) : (
                <ul className="divide-y divide-slate-800/80">
                  {data.topCountries.map((row) => (
                    <li
                      key={row.country}
                      className="flex items-center justify-between gap-3 px-5 py-3"
                    >
                      <span className="truncate text-[11px] font-semibold text-slate-300">
                        {row.country}
                      </span>
                      <span className="shrink-0 text-[11px] font-extrabold text-sky-300">
                        {formatNumber(row.events)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>

            <Panel>
              <PanelTitle icon={<Share2 className="h-4 w-4 text-purple-400" />}>
                Traffic sources
              </PanelTitle>
              {data.trafficSources.length === 0 ? (
                <EmptyState>No traffic-source data in this window.</EmptyState>
              ) : (
                <ul className="divide-y divide-slate-800/80">
                  {data.trafficSources.map((row) => (
                    <li key={row.source} className="flex items-center justify-between gap-3 px-5 py-3">
                      <span className="truncate text-[11px] font-semibold text-slate-300">
                        {humanizeSource(row.source)}
                      </span>
                      <span className="shrink-0 text-[11px] font-extrabold text-purple-300">
                        {formatNumber(row.events)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              <p className="border-t border-slate-800 px-5 py-3 text-[10px] leading-relaxed text-slate-500">
                Some Google visits appear as direct because Google strips referrers.
              </p>
            </Panel>
          </div>

          <p className="text-[10px] leading-relaxed text-slate-500">
            Snapshot generated {formatDateTime(data.generatedAt)}. Consent-gated and cookie-less: no
            session IDs, PII or unique-visitor counts. Analytics Engine keeps three months of data.
          </p>
        </>
      )}
    </div>
  );
}

export interface AnalyticsDashboardProps {
  initial: AnalyticsSnapshot | null;
  initialError: string | null;
}

export function AnalyticsDashboard({ initial, initialError }: AnalyticsDashboardProps) {
  const [data, setData] = useState<AnalyticsSnapshot | null>(initial);
  const [error, setError] = useState<string | null>(initialError);
  const [loading, setLoading] = useState(false);
  const [range, setRange] = useState<AnalyticsRange>(initial?.range ?? DEFAULT_ANALYTICS_RANGE);

  const load = useCallback(async (nextRange: AnalyticsRange, refresh = false) => {
    setLoading(true);
    setError(null);

    const result = await adminFetch<AnalyticsSnapshot>(
      `/api/admin/analytics?range=${nextRange}${refresh ? '&refresh=1' : ''}`
    );

    if (result.ok) setData(result.data);
    else setError(result.error);
    setLoading(false);
  }, []);

  const handleRangeChange = useCallback(
    (nextRange: AnalyticsRange) => {
      if (nextRange === range) return;
      setRange(nextRange);
      void load(nextRange);
    },
    [load, range]
  );

  const handleRefresh = useCallback(() => {
    void load(range, true);
  }, [load, range]);

  const handleExport = useCallback(() => {
    if (!data || !hasExportableRows(data)) return;

    const csv = buildAnalyticsCsv(data);
    const filename = analyticsCsvFilename(data.range, data.generatedAt);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);

    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.rel = 'noopener';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();

    URL.revokeObjectURL(url);
  }, [data]);

  return (
    <AnalyticsView
      data={data}
      error={error}
      loading={loading}
      range={range}
      onRangeChange={handleRangeChange}
      onRefresh={handleRefresh}
      onExport={handleExport}
      canExport={data ? hasExportableRows(data) : false}
    />
  );
}
