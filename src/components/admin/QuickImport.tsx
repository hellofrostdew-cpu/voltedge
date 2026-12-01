'use client';

import React, { useState } from 'react';
import { AlertTriangle, Link2, Zap } from 'lucide-react';
import type { ScrapeResult } from '@/lib/scrape/types';
import { adminFetch, Banner, Button, Panel, TextInput } from './ui';

const FIELD_COUNT = 9;

function filledCount(result: ScrapeResult): number {
  const filled = [
    result.title,
    result.brand,
    result.price,
    result.rating,
    result.reviewCount,
    result.description,
    result.images.length > 0 ? 'images' : null,
    result.videoUrl,
    result.specs.length > 0 ? 'specs' : null,
  ];
  return filled.filter(Boolean).length;
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

/**
 * "Fetch & Auto-Fill" bar shown at the top of a new product form.
 *
 * Everything it fills is a draft the admin can edit before saving. If the form
 * already contains typed values it requires a second click, so an import can
 * never silently overwrite work in progress.
 */
export function QuickImport({
  onApply,
  dirty,
}: {
  onApply: (result: ScrapeResult) => void;
  dirty: boolean;
}) {
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);

  const run = async () => {
    const value = url.trim();
    if (!value) {
      setError('Paste a product URL or Awin link first.');
      return;
    }
    if (dirty && !confirming) {
      setConfirming(true);
      setError(null);
      setSummary(null);
      return;
    }

    setBusy(true);
    setError(null);
    setSummary(null);
    setWarnings([]);

    const result = await adminFetch<ScrapeResult>('/api/admin/scrape-product', {
      method: 'POST',
      body: JSON.stringify({ url: value }),
      signal: AbortSignal.timeout(25_000),
    });

    setBusy(false);

    if (!result.ok) {
      const message = /abort|timeout/i.test(result.error)
        ? 'The import timed out. The store may be slow — try again or paste the details manually.'
        : result.error;
      setError(message);
      return;
    }

    onApply(result.data);
    setConfirming(false);
    setSummary(
      `Auto-filled ${filledCount(result.data)} of ${FIELD_COUNT} fields from ${hostOf(
        result.data.resolvedUrl
      )}. Review everything below before creating the product.`
    );
    setWarnings(result.data.warnings);
  };

  return (
    <Panel className="border-sky-400/25 bg-sky-500/[0.06] p-4">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-2">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-sky-400/30 bg-sky-500/10 text-sky-300">
            <Zap className="h-4 w-4" />
          </span>
          <div>
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-200">
              Quick import
            </h3>
            <p className="text-[11px] leading-relaxed text-slate-400">
              Paste an AliExpress, UGREEN, Anker, or Awin link. We fill the draft — you review
              before saving.
            </p>
          </div>
        </div>
        <span className="rounded-md border border-slate-700 bg-slate-950/60 px-2 py-0.5 text-[10px] font-semibold text-slate-400">
          New products
        </span>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Link2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <TextInput
            type="url"
            value={url}
            onChange={(event) => {
              setUrl(event.target.value);
              setConfirming(false);
              setError(null);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                void run();
              }
            }}
            placeholder="Paste Product URL or Awin Link…"
            aria-label="Product URL or Awin link"
            disabled={busy}
            className="pl-9"
            autoComplete="off"
            spellCheck={false}
          />
        </div>
        <Button
          type="button"
          variant="primary"
          onClick={() => void run()}
          loading={busy}
          disabled={!url.trim()}
          className="shrink-0"
        >
          {confirming && dirty ? 'Replace current values?' : '⚡ Fetch & Auto-Fill'}
        </Button>
      </div>

      {confirming && dirty && (
        <p className="mt-2 text-[11px] font-semibold text-amber-300">
          This form already has values. Click the button again to replace them with the imported
          data.
        </p>
      )}

      {error && (
        <div className="mt-3">
          <Banner tone="error" onDismiss={() => setError(null)}>
            {error}
          </Banner>
        </div>
      )}

      {summary && (
        <div className="mt-3 space-y-2">
          <Banner tone={warnings.length > 0 ? 'info' : 'success'}>{summary}</Banner>

          {warnings.length > 0 && (
            <ul className="space-y-1 rounded-xl border border-amber-400/25 bg-amber-400/[0.07] px-3 py-2 text-[11px] leading-relaxed text-amber-100/90">
              {warnings.map((warning) => (
                <li key={warning} className="flex gap-1.5">
                  <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                  <span>{warning}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Panel>
  );
}
