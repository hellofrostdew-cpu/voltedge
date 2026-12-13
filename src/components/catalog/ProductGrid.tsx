import React from 'react';
import { Product } from '@/types/product';
import { ProductCard } from './ProductCard';
import { ProductDisclaimer } from './ProductDisclaimer';
import { Cpu } from 'lucide-react';

interface ProductGridProps {
  products: Product[];
  onResetFilters?: () => void;
}

export function ProductGrid({ products, onResetFilters }: ProductGridProps) {
  if (products.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-12 text-center my-6">
        <Cpu className="mx-auto h-10 w-10 text-slate-500 mb-3" />
        <h3 className="text-lg font-bold text-white">No Matching Tech Found</h3>
        <p className="mt-1 text-xs text-slate-400 max-w-md mx-auto">
          We couldn&apos;t find any hardware matching your current search or specification filter. Try searching for &quot;140W&quot;, &quot;Qi2&quot;, or &quot;Thunderbolt&quot;.
        </p>
        {onResetFilters && (
          <button
            type="button"
            onClick={onResetFilters}
            className="mt-4 rounded-xl bg-sky-500/20 border border-sky-400/40 px-4 py-2 text-xs font-semibold text-sky-300 hover:bg-sky-500/30 transition"
          >
            Reset All Filters
          </button>
        )}
      </div>
    );
  }

  return (
    <>
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {products.map((product) => (
          <ProductCard key={product.id} product={product} />
        ))}
      </div>
      <ProductDisclaimer />
    </>
  );
}
