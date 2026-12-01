'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, Ticket } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Coupon code with one-click copy.
 *
 * Clipboard API with a legacy execCommand fallback, an aria-live region so
 * screen readers hear "Copied!", and a 1.8s reset.
 */
export function CouponBadge({
  code,
  callout,
  variant = 'compact',
  className,
}: {
  code: string;
  callout?: string;
  variant?: 'compact' | 'full';
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  const copy = async () => {
    const value = code.trim();
    if (!value) return;

    let succeeded = false;
    try {
      await navigator.clipboard.writeText(value);
      succeeded = true;
    } catch {
      // Insecure context / permission denied — fall back to a temp textarea.
      try {
        const area = document.createElement('textarea');
        area.value = value;
        area.setAttribute('readonly', '');
        area.style.position = 'fixed';
        area.style.opacity = '0';
        document.body.appendChild(area);
        area.select();
        succeeded = document.execCommand('copy');
        document.body.removeChild(area);
      } catch {
        succeeded = false;
      }
    }

    if (!succeeded) return;

    setCopied(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 1800);
  };

  if (variant === 'compact') {
    return (
      <div className={cn('flex items-center gap-2', className)}>
        <span className="inline-flex min-w-0 items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-400/10 px-2 py-1">
          <Ticket className="h-3 w-3 shrink-0 text-amber-300" />
          <span className="truncate font-mono text-[11px] font-bold tracking-wide text-amber-200">
            {code}
          </span>
        </span>
        <button
          type="button"
          onClick={copy}
          aria-label={`Copy promo code ${code}`}
          className={cn(
            'inline-flex shrink-0 items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold transition',
            copied
              ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300'
              : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-amber-400/50 hover:text-amber-200'
          )}
        >
          {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
          {copied ? 'Copied!' : 'Copy'}
        </button>
        <span aria-live="polite" className="sr-only">
          {copied ? `Promo code ${code} copied to clipboard` : ''}
        </span>
      </div>
    );
  }

  return (
    <div
      className={cn(
        'flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/40 bg-gradient-to-r from-amber-400/10 via-amber-400/5 to-transparent px-4 py-3',
        className
      )}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-amber-400/40 bg-amber-400/10 text-amber-300">
          <Ticket className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          {callout && (
            <p className="truncate text-[11px] font-semibold text-amber-200/90">{callout}</p>
          )}
          <p className="text-[11px] text-slate-400">
            Promo code:{' '}
            <span className="font-mono text-sm font-extrabold tracking-wide text-amber-200">{code}</span>
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={copy}
        aria-label={`Copy promo code ${code}`}
        className={cn(
          'inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-bold transition',
          copied
            ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300'
            : 'border-amber-400/50 bg-amber-400/15 text-amber-200 hover:bg-amber-400/25'
        )}
      >
        {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
        {copied ? 'Copied!' : 'Copy Code'}
      </button>
      <span aria-live="polite" className="sr-only">
        {copied ? `Promo code ${code} copied to clipboard` : ''}
      </span>
    </div>
  );
}
