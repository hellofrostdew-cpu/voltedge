import React from 'react';
import type { Metadata } from 'next';
import { getAllGuidesSafe } from '@/lib/guides';
import { getCategoriesSafe } from '@/lib/data/categories';
import { languageAlternates } from '@/lib/i18n/config';
import { GuideCard } from '@/components/guides/GuideCard';
import { Badge } from '@/components/ui/Badge';
import { JsonLd } from '@/components/seo/JsonLd';
import { buildBreadcrumbSchema } from '@/lib/structured-data';

export const runtime = 'edge';

export const metadata: Metadata = {
  title: 'Smart Tech & Desk Setup Buying Guides (2026)',
  description:
    'In-depth hardware buying guides covering 160W GaN III fast chargers, Qi2 15W MagSafe desk setups, and Ra98 asymmetric monitor light bars.',
  alternates: { canonical: '/guides', languages: languageAlternates('/guides') },
};

export default async function GuidesHubPage() {
  const guides = await getAllGuidesSafe();
  const categories = await getCategoriesSafe();

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 space-y-10">
      <JsonLd
        data={buildBreadcrumbSchema([
          { name: 'Home', path: '/' },
          { name: 'Buying Guides' },
        ])}
      />
      <div className="max-w-2xl space-y-3">
        <Badge variant="violet">📘 Engineering & Setup Blueprints</Badge>
        <h1 className="text-3xl sm:text-4xl font-extrabold text-white">
          Hardware Buying Guides & Benchmarks
        </h1>
        <p className="text-sm text-slate-400 leading-relaxed">
          No sponsored fluff. Read our technical breakdowns on USB-C PD 3.1 Extended Power Range, Qi2 magnetic charging thermals, and zero-glare workspace lighting.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
        {guides.map((guide) => (
          <GuideCard key={guide.slug} guide={guide} categories={categories} />
        ))}
      </div>
    </div>
  );
}
