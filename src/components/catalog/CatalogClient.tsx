'use client';

import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useSearchParams } from 'next/navigation';
import { Search, SlidersHorizontal, Sparkles } from 'lucide-react';
import { Product } from '@/types/product';
import { getLowestInStockOffer } from '@/lib/pricing';
import { trackEvent } from '@/lib/analytics';
import { useCategories, useSiteCopy } from '@/components/providers/SiteConfigProvider';
import { ProductGrid } from './ProductGrid';

interface CatalogClientProps {
  initialProducts: Product[];
}

const QUICK_SPEC_TAGS = ['140W', 'Qi2 15W', '40Gbps', 'Ra98', 'LDAC', 'Peltier', 'CNC'];

export function CatalogClient({ initialProducts }: CatalogClientProps) {
  const categories = useCategories();
  const copy = useSiteCopy().catalog;
  const searchParams = useSearchParams();
  const urlCategory = searchParams.get('category') || 'all';
  const urlQuery = searchParams.get('q') || '';

  const [selectedCategory, setSelectedCategory] = useState<string>(urlCategory);
  const [searchQuery, setSearchQuery] = useState<string>(urlQuery);
  const [sortBy, setSortBy] = useState<'featured' | 'price-asc' | 'price-desc' | 'rating'>('featured');
  const lastSearchKey = useRef<string | null>(null);

  useEffect(() => {
    setSelectedCategory(urlCategory);
  }, [urlCategory]);

  useEffect(() => {
    setSearchQuery(urlQuery);
  }, [urlQuery]);

  const filteredProducts = useMemo(() => {
    const query = searchQuery.toLowerCase().trim();

    const matched = initialProducts.filter((product) => {
      const categoryMatch =
        selectedCategory === 'all' || product.category === selectedCategory;

      if (!query) return categoryMatch;

      const nameMatch = product.name.toLowerCase().includes(query);
      const brandMatch = (product.brand ?? '').toLowerCase().includes(query);
      const descMatch = product.shortDescription.toLowerCase().includes(query);
      const specMatch = product.specs.some(
        (s) =>
          s.value.toLowerCase().includes(query) ||
          s.label.toLowerCase().includes(query)
      );

      return categoryMatch && (nameMatch || brandMatch || descMatch || specMatch);
    });

    return [...matched].sort((a, b) => {
      if (sortBy === 'price-asc' || sortBy === 'price-desc') {
        const aOffer = getLowestInStockOffer(a);
        const bOffer = getLowestInStockOffer(b);
        if (!aOffer && !bOffer) return 0;
        if (!aOffer) return 1; // products without an in-stock offer sort last
        if (!bOffer) return -1;
        return sortBy === 'price-asc'
          ? aOffer.price - bOffer.price
          : bOffer.price - aOffer.price;
      }
      if (sortBy === 'rating') {
        return b.rating - a.rating;
      }
      return (b.featured ? 1 : 0) - (a.featured ? 1 : 0);
    });
  }, [initialProducts, selectedCategory, searchQuery, sortBy]);

  useEffect(() => {
    const query = searchQuery.trim();
    if (!query) return;

    const resultCount = filteredProducts.length;
    const key = `${query.toLowerCase()}|${selectedCategory}|${resultCount}`;
    if (lastSearchKey.current === key) return;

    const timer = window.setTimeout(() => {
      lastSearchKey.current = key;
      const locale = document.documentElement.lang || 'en';
      const sourcePage = window.location.pathname;

      trackEvent(
        'search_query',
        {
          querySanitized: query,
          resultCount,
          selectedCategory,
          sort: sortBy,
          sourcePage,
          locale,
        },
        { sourcePageType: 'catalog', sourcePlacement: 'catalog-search' }
      );

      if (resultCount === 0) {
        trackEvent(
          'search_no_results',
          { querySanitized: query, selectedCategory, sourcePage, locale },
          { sourcePageType: 'catalog', sourcePlacement: 'catalog-search' }
        );
      }
    }, 300);

    return () => window.clearTimeout(timer);
  }, [searchQuery, filteredProducts.length, selectedCategory, sortBy]);

  const handleReset = () => {
    setSelectedCategory('all');
    setSearchQuery('');
    setSortBy('featured');
  };

  return (
    <div className="space-y-8">
      {/* Control Bar: Search, Quick Spec Pills, Sort */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 backdrop-blur-lg space-y-5">
        <div className="flex flex-col md:flex-row gap-4 items-stretch md:items-center justify-between">
          {/* Instant Spec & Name Search */}
          <div className="relative flex-1">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={copy.searchPlaceholder}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 py-3 pl-11 pr-4 text-sm text-white placeholder-slate-400 focus:border-sky-400 focus:outline-none focus:ring-1 focus:ring-sky-400"
            />
            <Search className="absolute left-4 top-3.5 h-4 w-4 text-sky-400" />
          </div>

          {/* Sort Selector */}
          <div className="flex items-center gap-2.5">
            <SlidersHorizontal className="h-4 w-4 text-slate-400 hidden sm:inline" />
            <label htmlFor="sortSelect" className="text-xs font-semibold text-slate-400 whitespace-nowrap">
              {copy.sortLabel}
            </label>
            <select
              id="sortSelect"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              className="rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-xs font-semibold text-slate-200 focus:border-sky-400 focus:outline-none"
            >
              <option value="featured">{copy.sortFeatured}</option>
              <option value="rating">{copy.sortRating}</option>
              <option value="price-asc">{copy.sortPriceAsc}</option>
              <option value="price-desc">{copy.sortPriceDesc}</option>
            </select>
          </div>
        </div>

        {/* Category Filter Pills */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={`rounded-full px-4 py-2 text-xs font-bold transition-all ${
              selectedCategory === 'all'
                ? 'bg-sky-400 text-slate-950 shadow-electric-glow'
                : 'border border-slate-800 bg-slate-950/70 text-slate-300 hover:border-sky-400/40'
            }`}
          >
            {copy.allProductsLabel} ({initialProducts.length})
          </button>
          {categories.map((cat) => {
            const active = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`rounded-full px-4 py-2 text-xs font-bold transition-all ${
                  active
                    ? 'bg-sky-400 text-slate-950 shadow-electric-glow'
                    : 'border border-slate-800 bg-slate-950/70 text-slate-300 hover:border-sky-400/40'
                }`}
              >
                {cat.shortName}
              </button>
            );
          })}
        </div>

        {/* Quick Technical Spec Tag Filters */}
        <div className="flex flex-wrap items-center gap-2 border-t border-slate-800/80 pt-3">
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-purple-300">
            <Sparkles className="h-3 w-3" /> {copy.quickSpecLabel}
          </span>
          {QUICK_SPEC_TAGS.map((specTag) => {
            const isSelected = searchQuery.toLowerCase() === specTag.toLowerCase();
            return (
              <button
                key={specTag}
                type="button"
                onClick={() => setSearchQuery(isSelected ? '' : specTag)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition ${
                  isSelected
                    ? 'bg-purple-500 text-white'
                    : 'bg-slate-800/90 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {specTag}
              </button>
            );
          })}
        </div>
      </div>

      {/* Results Count */}
      <div className="flex items-center justify-between text-xs text-slate-400 px-1">
        <span>
          {copy.resultsPrefix} <strong className="text-white">{filteredProducts.length}</strong> {copy.resultsSuffix}
        </span>
        {(selectedCategory !== 'all' || searchQuery) && (
          <button
            type="button"
            onClick={handleReset}
            className="text-sky-400 hover:underline font-medium"
          >
            {copy.clearFiltersLabel}
          </button>
        )}
      </div>

      {/* Product Grid */}
      <ProductGrid products={filteredProducts} onResetFilters={handleReset} />
    </div>
  );
}
