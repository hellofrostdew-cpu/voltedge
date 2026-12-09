import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import { getAllProducts } from '@/lib/data/products';
import { languageAlternates } from '@/lib/i18n/config';
import { CatalogClient } from '@/components/catalog/CatalogClient';
import { Badge } from '@/components/ui/Badge';
import { JsonLd } from '@/components/seo/JsonLd';
import { buildBreadcrumbSchema } from '@/lib/structured-data';

export const runtime = 'edge';

export const metadata: Metadata = {
  title: 'Interactive Smart Tech Catalog — GaN Chargers, MagSafe & Desk Gear',
  description:
    'Filter and compare 160W GaN III chargers, Qi2 15W MagSafe stations, Ra98 monitor light bars, and 40Gbps Thunderbolt 4 hubs by technical specifications.',
  alternates: { canonical: '/catalog', languages: languageAlternates('/catalog') },
};

export default async function CatalogPage() {
  const products = await getAllProducts();

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <JsonLd
        data={buildBreadcrumbSchema([
          { name: 'Home', path: '/' },
          { name: 'Catalog' },
        ])}
      />
      <div className="mb-8 space-y-2">
        <Badge variant="electric">⚡ Interactive Hardware Database</Badge>
        <h1 className="text-3xl sm:text-4xl font-extrabold text-white">
          Smart Tech & Desk Essentials Catalog
        </h1>
        <p className="text-sm text-slate-400 max-w-2xl">
          Search by technical specification (e.g., <code className="text-sky-300">140W</code>,{' '}
          <code className="text-sky-300">Qi2</code>, <code className="text-sky-300">40Gbps</code>,{' '}
          <code className="text-sky-300">LDAC</code>) or filter by workspace category below.
        </p>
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
