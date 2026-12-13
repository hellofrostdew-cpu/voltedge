import React from 'react';
import Link from 'next/link';
import {
  Zap,
  ArrowRight,
  ShieldCheck,
  Cpu,
  Gauge,
  Sparkles,
  BookOpen,
  Monitor,
  Headphones,
  Compass,
} from 'lucide-react';
import { getAllProducts, getFeaturedProducts } from '@/lib/data/products';
import { getSiteConfigSafe } from '@/lib/data/site-config';
import { getAllGuidesSafe } from '@/lib/guides';
import { ProductCard } from '@/components/catalog/ProductCard';
import { ProductDisclaimer } from '@/components/catalog/ProductDisclaimer';
import { GuideCard } from '@/components/guides/GuideCard';
import { Badge } from '@/components/ui/Badge';
import { HeroMedia } from '@/components/ui/HeroMedia';
import { HeroTiltGlass } from '@/components/home/HeroTiltGlass';
import type { HeroStatTone } from '@/types/site-config';

const STAT_TONE: Record<HeroStatTone, string> = {
  sky: 'text-sky-400',
  violet: 'text-purple-400',
  emerald: 'text-emerald-400',
};

const CATEGORY_ICONS: Record<string, typeof Zap> = {
  Zap,
  Monitor,
  Headphones,
  Compass,
};

export const runtime = 'edge';

export default async function HomePage() {
  const { hero, categories } = await getSiteConfigSafe();
  const featuredProducts = await getFeaturedProducts();
  const allProducts = await getAllProducts();
  const guides = await getAllGuidesSafe();

  const heroMediaType = hero.mediaType ?? 'gradient';
  const heroMediaUrl = hero.mediaUrl?.trim();
  const hasHeroMedia = heroMediaType !== 'gradient' && Boolean(heroMediaUrl);

  const categoryCounts = allProducts.reduce<Record<string, number>>((counts, product) => {
    counts[product.category] = (counts[product.category] ?? 0) + 1;
    return counts;
  }, {});

  return (
    <div className="space-y-20 pb-12">
      {/* Hero Section */}
      <section className="relative isolate overflow-hidden border-b border-slate-800/80 bg-glow-radial pt-12 pb-20 lg:py-24">
        {hasHeroMedia && (
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
            <HeroMedia
              type={heroMediaType}
              url={heroMediaUrl}
              poster={hero.posterUrl}
              className="h-full w-full object-cover opacity-85 lg:opacity-100"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-[#0B0F17]/60 via-[#0B0F17]/25 to-[#0B0F17]/60 lg:bg-none" />
          </div>
        )}

        <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="w-full lg:max-w-2xl">
            <HeroTiltGlass>
              <div className="space-y-6 text-left">
                <Badge variant="electric" className="px-3.5 py-1 text-xs">
                  <Sparkles className="h-3.5 w-3.5 mr-1" /> {hero.badge}
                </Badge>

                <h1 className="text-3xl sm:text-5xl xl:text-6xl font-extrabold tracking-tight text-white leading-[1.1] drop-shadow-[0_2px_24px_rgba(0,0,0,0.65)]">
                  {hero.headlinePrefix}{' '}
                  <span className="bg-gradient-to-r from-sky-400 via-cyan-300 to-purple-400 bg-clip-text text-transparent">
                    {hero.headlineHighlight}
                  </span>
                </h1>

                <p className="max-w-xl text-sm leading-relaxed text-slate-100 drop-shadow-[0_1px_10px_rgba(0,0,0,0.8)] sm:text-base">
                  {hero.subheadline}
                </p>

                <div className="relative z-20 flex flex-wrap items-center gap-3 pt-2">
                  <Link
                    href={hero.primaryCta.href}
                    className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-sky-400 to-blue-600 px-6 py-3.5 text-sm font-extrabold text-slate-950 shadow-electric-glow hover:brightness-110 transition"
                  >
                    {hero.primaryCta.label} <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    href={hero.secondaryCta.href}
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900/80 px-5 py-3.5 text-sm font-semibold text-slate-200 hover:border-purple-400/50 hover:text-white transition"
                  >
                    <BookOpen className="h-4 w-4 text-purple-400" /> {hero.secondaryCta.label}
                  </Link>
                </div>

                {/* Trust Metrics */}
                <div className="grid grid-cols-3 gap-3 border-t border-slate-800/80 pt-6 text-left">
                  {hero.stats.map((stat) => (
                    <div key={`${stat.label}-${stat.value}`}>
                      <p className={`text-lg sm:text-2xl font-extrabold ${STAT_TONE[stat.tone] ?? 'text-sky-400'}`}>
                        {stat.value === 'auto' ? `${allProducts.length}+` : stat.value}
                      </p>
                      <p className="text-xs text-slate-200 drop-shadow-[0_1px_8px_rgba(0,0,0,0.8)]">{stat.label}</p>
                    </div>
                  ))}
                </div>
              </div>
            </HeroTiltGlass>
          </div>
        </div>
      </section>

      {/* Category grid + disclosure + deals share tight internal spacing.
          The page-level `space-y-20` is intentionally bypassed here so the
          disclosure line sits directly under the category cards. */}
      <div>
        {/* Category Bento Grid */}
        <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-8 gap-4">
          <div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-white">
              Shop By Ecosystem Category
            </h2>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">
              Every product is selected based on thermal efficiency, build materials, and price-to-performance ratio.
            </p>
          </div>
          <Link
            href="/catalog"
            className="text-xs font-bold text-sky-400 hover:underline inline-flex items-center gap-1"
          >
            View Full Spec Catalog <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
          {categories.map((cat) => {
            const Icon = CATEGORY_ICONS[cat.iconName] ?? Zap;
            const count = categoryCounts[cat.id] ?? 0;

            return (
              <Link
                key={cat.id}
                href={`/catalog?category=${cat.id}`}
                title={cat.name}
                className="group relative flex flex-col rounded-xl border border-slate-800/70 bg-slate-900/30 p-4 backdrop-blur-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-sky-400/50 hover:bg-slate-800/40 hover:shadow-[0_0_25px_rgba(56,189,248,0.12)]"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-sky-500/20 bg-sky-500/10 p-2 text-sky-400">
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="max-w-[62%] truncate rounded-md border border-slate-700/70 bg-slate-800/40 px-2 py-0.5 text-[10px] font-semibold text-slate-300">
                    {cat.badgeText}
                  </span>
                </div>

                <h3 className="mt-3 text-sm font-bold text-white transition-colors group-hover:text-sky-400">
                  {cat.shortName}
                </h3>

                <div className="mt-3 flex items-center justify-between">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    {count} {count === 1 ? 'product' : 'products'}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-sky-400 transition-transform group-hover:translate-x-0.5" />
                </div>
              </Link>
            );
          })}
        </div>
      </section>

        {/* Affiliate disclosure — pre-purchase notice before price listings */}
        <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <ProductDisclaimer />
        </section>

        {/* Featured Flagship Deals */}
        <section className="mx-auto mt-4 max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-8 gap-4">
          <div>
            <Badge variant="emerald" className="mb-2">🔥 Live Price Drops</Badge>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-white">
              Flagship Tech Deals
            </h2>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">
              Our highest-rated GaN chargers, MagSafe stations, and Thunderbolt hubs with verified multi-store offers.
            </p>
          </div>
          <Link
            href="/catalog"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-xs font-bold text-slate-200 hover:border-sky-400"
          >
            Compare All {allProducts.length} Devices <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {featuredProducts.length > 0 ? (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {featuredProducts.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-10 text-center text-sm text-slate-400">
            No featured deals are published yet. Mark a product as “Featured” in the admin to show it here.
          </div>
        )}
        </section>
      </div>

      {/* Why VoltEdge Hardware Lab Banner */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="rounded-3xl border border-slate-800 bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950/60 p-8 sm:p-10">
          <div className="grid grid-cols-1 gap-8 md:grid-cols-3">
            <div className="flex items-start gap-4">
              <div className="rounded-xl bg-sky-500/15 p-3 text-sky-400 border border-sky-400/30">
                <Gauge className="h-6 w-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">Real Spec Transparency</h3>
                <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                  We filter out fake wattage claims. Every listed charger and dock specifies real sustained PD 3.1 profiles, CRI accuracy, and chipset models.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-4">
              <div className="rounded-xl bg-purple-500/15 p-3 text-purple-400 border border-purple-400/30">
                <Cpu className="h-6 w-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">Multi-Store Price Comparison</h3>
                <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                  Compare official brand store prices (UGREEN & Anker Direct) against AliExpress US Choice deals side-by-side on every product page.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-4">
              <div className="rounded-xl bg-emerald-500/15 p-3 text-emerald-400 border border-emerald-400/30">
                <ShieldCheck className="h-6 w-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">Awin Verified Protection</h3>
                <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                  All outbound merchant links route directly to verified brand storefronts or buyer-protected US warehouses.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Buying Guides Section */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-8 gap-4">
          <div>
            <Badge variant="violet" className="mb-2">📘 Deep-Dive Reviews</Badge>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-white">
              Engineering Buying Guides
            </h2>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">
              Learn the difference between GaN II and GaN III, Qi2 magnetic alignment, and asymmetric screenbar optics.
            </p>
          </div>
          <Link
            href="/guides"
            className="text-xs font-bold text-sky-400 hover:underline inline-flex items-center gap-1"
          >
            View All Buying Guides <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {guides.map((guide) => (
            <GuideCard key={guide.slug} guide={guide} categories={categories} />
          ))}
        </div>
      </section>
    </div>
  );
}
