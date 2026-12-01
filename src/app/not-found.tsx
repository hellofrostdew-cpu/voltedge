import React from 'react';
import Link from 'next/link';
import { Cpu, ArrowLeft } from 'lucide-react';

export const runtime = 'edge';

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center justify-center px-4 py-24 text-center">
      <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-sky-400/30 bg-sky-500/10 text-sky-400 shadow-electric-glow">
        <Cpu className="h-8 w-8" />
      </div>
      <h1 className="text-3xl font-extrabold text-white">404 — Hardware Node Not Found</h1>
      <p className="mt-2 text-sm text-slate-400">
        The product or buying guide you requested may have been superseded by a newer 2026 hardware revision.
      </p>
      <Link
        href="/catalog"
        className="mt-6 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-sky-400 to-blue-600 px-6 py-3 text-xs font-extrabold text-slate-950 shadow-electric-glow hover:brightness-110 transition"
      >
        <ArrowLeft className="h-4 w-4" /> Return to Smart Tech Catalog
      </Link>
    </div>
  );
}
