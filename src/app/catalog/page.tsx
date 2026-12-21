import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import { getAllProducts } from '@/lib/data/products';
import { languageAlternates } from '@/lib/i18n/config';
import { CatalogClient } from '@/components/catalog/CatalogClient';
import { Badge } from '@/components/ui/Badge';
import { JsonLd } from '@/components/seo/JsonLd';
import { buildBreadcrumbSchema } from '@/lib/structured-data';
import { getSiteConfigSafe } from '@/lib/data/site-config';
import { buildPageOpenGraph } from '@/lib/seo';

export const runtime = 'edge';

export const metadata: Metadata = {
  title: 'Curated Tech Deals Catalog — GaN Chargers, Qi2 & Desk Gear',
  description:
    'Filter curated GaN chargers, Qi2 MagSafe stations, monitor light bars, and Thunderbolt 4 docks by listed specifications, with checked prices and check dates.',
  alternates: { canonical: '/catalog', languages: languageAlternates('/catalog') },
  openGraph: buildPageOpenGraph({
    title: 'Curated Tech Deals Catalog — GaN Chargers, Qi2 & Desk Gear',
    description:
      'Filter curated GaN chargers, Qi2 MagSafe stations, monitor light bars, and Thunderbolt 4 docks by listed specifications, with checked prices and check dates.',
    url: '/catalog',
  }),
};

export default async function CatalogPage() {
  const [products, config] = await Promise.all([getAllProducts(), getSiteConfigSafe()]);
  const copy = config.siteCopy.catalog;

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <JsonLd
        data={buildBreadcrumbSchema([
          { name: 'Home', path: '/' },
          { name: 'Catalog' },
        ])}
      />
      <div className="mb-8 space-y-2">
        <Badge variant="electric">⚡ {copy.badge}</Badge>
        <h1 className="text-3xl sm:text-4xl font-extrabold text-white">
          {copy.heading}
        </h1>
        <p className="text-sm text-slate-400 max-w-2xl">{copy.intro}</p>
      </div>

      <Suspense
        fallback={
          <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-12 text-center text-sm text-slate-400">
            Loading interactive hardware catalog...
          </div>
        }
      >
        <CatalogClient initialProducts={products} />
      </Suspense>
    </div>
  );
}
