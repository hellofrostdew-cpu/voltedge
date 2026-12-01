import React from 'react';
import { GuidesManager } from '@/components/admin/GuidesManager';
import { getAllGuides } from '@/lib/guides';
import { readProducts } from '@/lib/store/products';

export const runtime = 'edge';

export const dynamic = 'force-dynamic';

interface GuidesPageProps {
  searchParams: Promise<{ slug?: string }>;
}

export default async function AdminGuidesPage({ searchParams }: GuidesPageProps) {
  const { slug } = await searchParams;
  const guides = await getAllGuides();
  const products = (await readProducts()).map((product) => ({ slug: product.slug, name: product.name }));

  return <GuidesManager initialGuides={guides} products={products} initialSlug={slug} />;
}
