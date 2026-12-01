import React from 'react';
import { cn } from '@/lib/utils';

/* Server-safe presentational primitives for admin Server Components. */

export function Panel({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'rounded-2xl border border-slate-800 bg-slate-900/60 backdrop-blur-md',
        className
      )}
    >
      {children}
    </div>
  );
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">{title}</h1>
        {description && <p className="mt-1 text-sm text-slate-400">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

const TONES = {
  sky: 'text-sky-400',
  violet: 'text-purple-400',
  emerald: 'text-emerald-400',
} as const;

export function StatCard({
  label,
  value,
  hint,
  tone = 'sky',
}: {
  label: string;
  value: React.ReactNode;
  hint?: string;
  tone?: keyof typeof TONES;
}) {
  return (
    <Panel className="p-5">
      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">{label}</p>
      <p className={cn('mt-2 text-2xl font-extrabold', TONES[tone])}>{value}</p>
      {hint && <p className="mt-1 text-[11px] text-slate-500">{hint}</p>}
    </Panel>
  );
}

export function Badge({
  children,
  tone = 'sky',
}: {
  children: React.ReactNode;
  tone?: 'sky' | 'violet' | 'emerald' | 'slate';
}) {
  const styles = {
    sky: 'border-sky-400/30 bg-sky-500/15 text-sky-300',
    violet: 'border-purple-400/30 bg-purple-500/15 text-purple-300',
    emerald: 'border-emerald-400/30 bg-emerald-500/15 text-emerald-300',
    slate: 'border-slate-700 bg-slate-800/70 text-slate-400',
  }[tone];

  return (
    <span className={cn('inline-flex rounded-md border px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide', styles)}>
      {children}
    </span>
  );
}
