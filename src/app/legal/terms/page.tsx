import React from 'react';
import type { Metadata } from 'next';
import { languageAlternates } from '@/lib/i18n/config';
import { buildPageOpenGraph } from '@/lib/seo';

export const runtime = 'edge';

export const metadata: Metadata = {
  title: 'Terms of Service',
  description: 'Terms of service and pricing disclaimer for VoltEdge.',
  alternates: {
    canonical: '/legal/terms',
    languages: languageAlternates('/legal/terms'),
  },
  openGraph: buildPageOpenGraph({
    title: 'Terms of Service',
    description: 'Terms of service and pricing disclaimer for VoltEdge.',
    url: '/legal/terms',
  }),
};

export default function TermsOfServicePage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6 lg:px-8">
      <div className="rounded-3xl border border-slate-800 bg-slate-900/60 p-8 sm:p-10 space-y-6">
        <h1 className="text-3xl font-extrabold text-white">Terms of Service</h1>
        <p className="text-xs text-slate-400">Effective Date: February 2026</p>

        <div className="space-y-4 text-sm text-slate-300 leading-relaxed">
          <p>
            By accessing VoltEdge, you agree to these Terms of Service. VoltEdge operates as an informational hardware curation publication, not a direct merchant of record.
          </p>
          <h2 className="text-lg font-bold text-white pt-2">Pricing &amp; Availability Information</h2>
          <p>
            We aim to keep listed USD prices and check dates accurate, but merchant prices, availability, and warranty terms on external websites can change without notice. Always verify the final price, availability, and warranty terms on the merchant checkout page before completing your order.
          </p>
        </div>
      </div>
    </div>
  );
}
