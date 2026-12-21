import React from 'react';
import type { Metadata } from 'next';
import { getAllGuidesSafe } from '@/lib/guides';
import { getCategoriesSafe } from '@/lib/data/categories';
import { languageAlternates } from '@/lib/i18n/config';
import { GuideCard } from '@/components/guides/GuideCard';
import { Badge } from '@/components/ui/Badge';
import { JsonLd } from '@/components/seo/JsonLd';
import { buildBreadcrumbSchema } from '@/lib/structured-data';
import { getSiteConfigSafe } from '@/lib/data/site-config';
import { buildPageOpenGraph } from '@/lib/seo';

export const runtime = 'edge';

export const metadata: Metadata = {
  title: 'Buying Guides — Chargers, MagSafe, Docks & Desk Gear',
  description:
    'Compare specifications, compatibility requirements, and buying criteria for GaN chargers, Qi2 MagSafe docks, cables, monitors, and desk gear.',
  alternates: { canonical: '/guides', languages: languageAlternates('/guides') },
  openGraph: buildPageOpenGraph({
    title: 'Buying Guides — Chargers, MagSafe, Docks & Desk Gear',
    description:
      'Compare specifications, compatibility requirements, and buying criteria for GaN chargers, Qi2 MagSafe docks, cables, monitors, and desk gear.',
    url: '/guides',
  }),
};

export default async function GuidesHubPage() {
  const [guides, categories, config] = await Promise.all([
    getAllGuidesSafe(),
    getCategoriesSafe(),
    getSiteConfigSafe(),
  ]);
  const copy = config.siteCopy.guidesHub;

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 space-y-10">
      <JsonLd
        data={buildBreadcrumbSchema([
          { name: 'Home', path: '/' },
          { name: 'Buying Guides' },
        ])}
      />
      <div className="max-w-2xl space-y-3">
        <Badge variant="violet">{copy.badge}</Badge>
        <h1 className="text-3xl sm:text-4xl font-extrabold text-white">
          {copy.heading}
        </h1>
        <p className="text-sm text-slate-400 leading-relaxed">
          {copy.intro}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
        {guides.map((guide) => (
          <GuideCard key={guide.slug} guide={guide} categories={categories} siteCopy={config.siteCopy} />
        ))}
      </div>
    </div>
  );
}
