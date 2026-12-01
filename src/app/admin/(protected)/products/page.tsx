import React from 'react';
import { ProductsManager } from '@/components/admin/ProductsManager';
import { readProducts } from '@/lib/store/products';
import { getSiteConfig } from '@/lib/store/site-config';

export const runtime = 'edge';

export const dynamic = 'force-dynamic';

interface ProductsPageProps {
  searchParams: Promise<{ id?: string; new?: string }>;
}

export default async function AdminProductsPage({ searchParams }: ProductsPageProps) {
  const { id, new: isNew } = await searchParams;
  const products = await readProducts();
  const { categories } = await getSiteConfig();

  return (
    <ProductsManager
      initialProducts={products}
      categories={categories}
      initialEditId={id}
      openNew={isNew === '1' || isNew === 'true'}
    />
  );
}
