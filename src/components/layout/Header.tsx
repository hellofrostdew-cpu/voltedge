'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Zap, Search, Menu, X, BookOpen, Cpu } from 'lucide-react';
import { useCategories, useSiteCopy } from '@/components/providers/SiteConfigProvider';

export function Header() {
  const router = useRouter();
  const categories = useCategories();
  const copy = useSiteCopy();
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) {
      router.push('/catalog');
      return;
    }
    router.push(`/catalog?q=${encodeURIComponent(searchQuery.trim())}`);
    setMobileMenuOpen(false);
  };

  return (
    <header className="sticky top-0 z-50 border-b border-slate-800/80 bg-[#0B0F17]/85 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        {/* Brand Logo */}
        <Link href="/" className="flex items-center gap-2.5 group">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-sky-400 to-purple-500 text-slate-950 shadow-electric-glow transition-transform group-hover:scale-105">
            <Zap className="h-5 w-5 fill-slate-950" />
          </div>
          <div className="flex flex-col">
            <span className="text-xl font-extrabold tracking-tight text-white leading-none">
              Volt<span className="text-sky-400">Edge</span>
            </span>
            <span className="text-[10px] font-medium uppercase tracking-widest text-slate-400">
              {copy.brand.tagline}
            </span>
          </div>
        </Link>

        {/* Desktop Nav Links */}
        <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-slate-300">
          <Link href="/catalog" className="hover:text-sky-400 transition-colors flex items-center gap-1.5">
            <Cpu className="h-4 w-4 text-sky-400" /> {copy.header.allProductsLabel}
          </Link>
          {categories.map((cat) => (
            <Link
              key={cat.id}
              href={`/catalog?category=${cat.id}`}
              className="hover:text-sky-400 transition-colors"
            >
              {cat.shortName}
            </Link>
          ))}
          <Link
            href="/guides"
            className="inline-flex items-center gap-1.5 rounded-full border border-purple-500/30 bg-purple-500/10 px-3 py-1 text-xs font-semibold text-purple-300 hover:bg-purple-500/20 transition"
          >
            <BookOpen className="h-3.5 w-3.5" /> {copy.header.guidesLabel}
          </Link>
        </nav>

        {/* Live Search Form */}
        <form onSubmit={handleSearchSubmit} className="hidden md:flex flex-1 max-w-xs relative">
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={copy.header.searchPlaceholder}
            aria-label="Search tech specs and products"
            className="w-full rounded-full border border-slate-700/80 bg-slate-900/90 py-1.5 pl-9 pr-4 text-xs text-slate-100 placeholder-slate-400 focus:border-sky-400 focus:outline-none focus:ring-1 focus:ring-sky-400 transition"
          />
          <Search className="absolute left-3 top-2 h-4 w-4 text-slate-400" />
        </form>

        {/* Mobile Menu Button */}
        <button
          type="button"
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          aria-label="Toggle Menu"
          className="inline-flex items-center justify-center rounded-lg border border-slate-800 p-2 text-slate-300 hover:bg-slate-800 hover:text-white lg:hidden"
        >
          {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="border-t border-slate-800 bg-slate-950 px-4 pt-3 pb-6 lg:hidden space-y-4">
          <form onSubmit={handleSearchSubmit} className="relative">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={copy.header.mobileSearchPlaceholder}
              className="w-full rounded-xl border border-slate-700 bg-slate-900 py-2.5 pl-10 pr-4 text-sm text-white placeholder-slate-400 focus:border-sky-400 focus:outline-none"
            />
            <Search className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
          </form>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <Link
              href="/catalog"
              onClick={() => setMobileMenuOpen(false)}
              className="rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-2 text-xs font-semibold text-sky-400"
            >
              {copy.header.mobileCatalogLabel}
            </Link>
            <Link
              href="/guides"
              onClick={() => setMobileMenuOpen(false)}
              className="rounded-lg border border-purple-500/30 bg-purple-500/10 px-3 py-2 text-xs font-semibold text-purple-300"
            >
              {copy.header.mobileGuidesLabel}
            </Link>
            {categories.map((cat) => (
              <Link
                key={cat.id}
                href={`/catalog?category=${cat.id}`}
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg border border-slate-800/80 bg-slate-900/40 px-3 py-2 text-xs font-medium text-slate-300 hover:text-white"
              >
                {cat.shortName}
              </Link>
            ))}
          </div>
        </div>
      )}
    </header>
  );
}
