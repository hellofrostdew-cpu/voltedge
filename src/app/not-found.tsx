'use client';

import React from 'react';
import Link from 'next/link';
import { Cpu, ArrowLeft, ArrowRight } from 'lucide-react';
import { useSiteCopy } from '@/components/providers/SiteConfigProvider';

export const runtime = 'edge';

export default function NotFound() {
  const copy = useSiteCopy().notFound;

  return (
    <div className="mx-auto flex max-w-xl flex-col items-center justify-center px-4 py-24 text-center">
      <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-sky-400/30 bg-sky-500/10 text-sky-400 shadow-electric-glow">
        <Cpu className="h-8 w-8" />
      </div>
      <h1 className="text-3xl font-extrabold text-white">{copy.heading}</h1>
      <p className="mt-2 text-sm text-slate-400">{copy.paragraph}</p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <Link
          href="/"
          className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-5 py-3 text-xs font-bold text-slate-200 transition hover:border-sky-400/50 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" /> {copy.homeButtonLabel}
        </Link>
        <Link
          href="/catalog"
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-sky-400 to-blue-600 px-6 py-3 text-xs font-extrabold text-slate-950 shadow-electric-glow transition hover:brightness-110"
        >
          {copy.catalogButtonLabel} <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </div>
  );
}
