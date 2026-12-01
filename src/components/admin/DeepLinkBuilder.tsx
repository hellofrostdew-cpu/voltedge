'use client';

import React, { useMemo, useState } from 'react';
import { Check, Copy, Link2, ShieldCheck, TriangleAlert } from 'lucide-react';
import { buildAwinLink } from '@/lib/affiliate';
import { Banner, Button, Field, PageHeader, Panel, Select, TextInput } from './ui';

const MERCHANTS = [
  { key: 'auto', label: 'Auto-detect from URL', mid: '' },
  { key: 'aliexpress', label: 'AliExpress US — 6378', mid: '6378' },
  { key: 'ugreen', label: 'UGREEN — 30112', mid: '30112' },
  { key: 'anker', label: 'Anker — 25419', mid: '25419' },
];

const HOST_MERCHANTS: { test: RegExp; mid: string }[] = [
  { test: /(^|\.)aliexpress\./i, mid: '6378' },
  { test: /(^|\.)ugreen\.com$/i, mid: '30112' },
  { test: /(^|\.)anker\.com$/i, mid: '25419' },
  { test: /(^|\.)soundcore\.com$/i, mid: '25419' },
];

function detectMerchant(rawUrl: string): string {
  try {
    const host = new URL(rawUrl).hostname;
    return HOST_MERCHANTS.find((entry) => entry.test.test(host))?.mid ?? '';
  } catch {
    return '';
  }
}

/** If an Awin link is pasted, recover its real destination instead of double-wrapping. */
function unwrapAwin(rawUrl: string): { url: string; unwrapped: boolean } {
  try {
    const parsed = new URL(rawUrl);
    if (/(^|\.)awin1\.com$/i.test(parsed.hostname)) {
      const destination = parsed.searchParams.get('ued');
      if (destination) {
        return { url: decodeURIComponent(destination), unwrapped: true };
      }
    }
  } catch {
    /* not a URL yet */
  }
  return { url: rawUrl, unwrapped: false };
}

export function DeepLinkBuilder({ publisherId }: { publisherId: string }) {
  const [rawUrl, setRawUrl] = useState('');
  const [merchantKey, setMerchantKey] = useState('auto');
  const [clickRef, setClickRef] = useState('voltedge');
  const [copied, setCopied] = useState(false);

  const { url: destination, unwrapped } = useMemo(() => unwrapAwin(rawUrl.trim()), [rawUrl]);

  const selectedMid =
    MERCHANTS.find((merchant) => merchant.key === merchantKey)?.mid ?? '';

  const mid = selectedMid || detectMerchant(destination);
  const isHttps = destination.startsWith('https://');
  const canBuild = destination.length > 0 && isHttps;

  const generated = canBuild
    ? buildAwinLink(destination, mid || undefined, clickRef || 'voltedge')
    : '';

  const copy = async () => {
    if (!generated) return;
    try {
      await navigator.clipboard.writeText(generated);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Affiliate deep-link builder"
        description={`Paste any merchant URL and get a compliant Awin tracking link for Publisher ID ${publisherId}.`}
      />

      <Panel className="p-5">
        <div className="space-y-4">
          <Field label="Raw product URL" hint="https:// only">
            <TextInput
              value={rawUrl}
              onChange={(event) => setRawUrl(event.target.value)}
              placeholder="https://www.ugreen.com/products/nexode-pro-160w"
              spellCheck={false}
            />
          </Field>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Merchant">
              <Select value={merchantKey} onChange={(event) => setMerchantKey(event.target.value)}>
                {MERCHANTS.map((merchant) => (
                  <option key={merchant.key} value={merchant.key}>
                    {merchant.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="clickRef" hint="sub-ID for reporting">
              <TextInput
                value={clickRef}
                onChange={(event) => setClickRef(event.target.value.replace(/[^a-zA-Z0-9_-]/g, ''))}
                placeholder="voltedge"
              />
            </Field>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
            <span className="rounded-md border border-slate-700 px-2 py-1">
              Publisher: <strong className="text-slate-300">{publisherId}</strong>
            </span>
            <span className="rounded-md border border-slate-700 px-2 py-1">
              Merchant (mid): <strong className="text-slate-300">{mid || 'not detected'}</strong>
            </span>
            {unwrapped && (
              <span className="rounded-md border border-amber-500/40 bg-amber-500/10 px-2 py-1 text-amber-200">
                Unwrapped an existing Awin link to avoid double tracking
              </span>
            )}
          </div>

          {rawUrl && !isHttps && (
            <Banner tone="error">
              <span className="inline-flex items-center gap-1.5">
                <TriangleAlert className="h-3.5 w-3.5" /> The destination must be a full https:// URL.
              </span>
            </Banner>
          )}

          {!mid && canBuild && (
            <Banner tone="info">
              No merchant ID detected. Pick one above, or the AliExpress default (6378) will be used.
            </Banner>
          )}

          <div>
            <p className="mb-1.5 text-xs font-bold uppercase tracking-wider text-slate-300">
              Generated tracking link
            </p>
            <div className="rounded-xl border border-slate-800 bg-slate-950 p-3">
              <p className="break-all font-mono text-[11px] leading-relaxed text-sky-300">
                {generated || 'Paste a valid https URL above to generate a link.'}
              </p>
            </div>
            <div className="mt-2 flex items-center gap-2">
              <Button type="button" variant="primary" onClick={copy} disabled={!generated}>
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Copy link'}
              </Button>
              {generated && (
                <a
                  href={generated}
                  target="_blank"
                  rel="nofollow sponsored noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 px-4 py-2 text-xs font-semibold text-slate-300 hover:border-sky-400/50 hover:text-white"
                >
                  <Link2 className="h-3.5 w-3.5" /> Test link
                </a>
              )}
            </div>
          </div>
        </div>
      </Panel>

      <Panel className="border-emerald-500/30 bg-emerald-500/5 p-5">
        <h2 className="mb-2 flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-emerald-300">
          <ShieldCheck className="h-4 w-4" /> Compliance notes
        </h2>
        <ul className="space-y-1.5 text-[11px] leading-relaxed text-emerald-200/80">
          <li>Links generated here always target awin1.com with your Publisher ID baked in.</li>
          <li>
            If you paste this URL into a product, the site wraps it again through the same function — the builder
            tells you when it has unwrapped an existing Awin link.
          </li>
          <li>
            Merchant IDs: AliExpress US <strong>6378</strong>, UGREEN <strong>30112</strong>, Anker{' '}
            <strong>25419</strong>.
          </li>
        </ul>
      </Panel>
    </div>
  );
}
